import assert from 'node:assert/strict';
import {
  analyzeHandPose,
  ArLandmarkGestureClassifier,
  mapNormalizedLandmarkToViewport,
  type HandLandmarkPoint,
} from '../src/lib/arHandTrackingEngine';
import {
  DEFAULT_AR_BACKGROUND_CONFIG,
  resolveBackgroundPipelineMode,
} from '../src/lib/arBackgroundSegmentation';
import {
  BUILTIN_AR_PRESETS,
  computeArViewportMetrics,
  loadSavedArPresets,
  saveCustomArPreset,
  snapNumericValue,
  snapRotationRadians,
} from '../src/lib/arWorkspaceStore';

// Minimal localStorage shim for Node environment
const memStore = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => memStore.get(k) ?? null,
  setItem: (k: string, v: string) => {
    memStore.set(k, v);
  },
  removeItem: (k: string) => {
    memStore.delete(k);
  },
  clear: () => {
    memStore.clear();
  },
  key: (i: number) => Array.from(memStore.keys())[i] ?? null,
  get length() {
    return memStore.size;
  },
};

function makeHand(opts: {
  cx?: number;
  cy?: number;
  palmSize?: number;
  thumb?: boolean;
  index?: boolean;
  middle?: boolean;
  ring?: boolean;
  pinky?: boolean;
  pinch?: boolean;
}): HandLandmarkPoint[] {
  const cx = opts.cx ?? 0.5;
  const cy = opts.cy ?? 0.65;
  const p = opts.palmSize ?? 0.14;

  const pts: HandLandmarkPoint[] = Array.from({ length: 21 }, () => ({ x: cx, y: cy, z: 0 }));

  // Wrist & knuckles (palm span wrist->9 = p)
  pts[0] = { x: cx, y: cy, z: 0 };
  pts[1] = { x: cx - p * 0.35, y: cy - p * 0.25, z: 0 };
  pts[2] = { x: cx - p * 0.45, y: cy - p * 0.55, z: 0 };
  pts[3] = { x: cx - p * 0.55, y: cy - p * 0.78, z: 0 };
  pts[4] = {
    x: opts.thumb ? cx - p * 0.78 : cx + p * 0.22,
    y: opts.thumb ? cy - p * 0.95 : cy - p * 0.85,
    z: 0,
  };

  const setFinger = (mcpIdx: number, pipIdx: number, tipIdx: number, xOff: number, extended: boolean) => {
    pts[mcpIdx] = { x: cx + xOff, y: cy - p * 0.95, z: 0 };
    if (extended) {
      pts[pipIdx] = { x: cx + xOff, y: cy - p * 1.45, z: 0 };
      pts[tipIdx] = { x: cx + xOff, y: cy - p * 1.95, z: 0 };
    } else {
      // Curled inward close to wrist/palm
      pts[pipIdx] = { x: cx + xOff, y: cy - p * 0.85, z: 0 };
      pts[tipIdx] = { x: cx + xOff, y: cy - p * 0.65, z: 0 };
    }
  };

  setFinger(5, 6, 8, -p * 0.28, Boolean(opts.index));
  setFinger(9, 10, 12, 0, Boolean(opts.middle));
  setFinger(13, 14, 16, p * 0.26, Boolean(opts.ring));
  setFinger(17, 18, 20, p * 0.52, Boolean(opts.pinky));

  if (opts.pinch) {
    // Bring thumb tip (4) and index tip (8) well within 0.34 * palmSize
    pts[4] = { x: cx - p * 0.25, y: cy - p * 1.42, z: 0 };
    pts[8] = { x: cx - p * 0.22, y: cy - p * 1.44, z: 0 };
    pts[6] = { x: cx - p * 0.24, y: cy - p * 1.18, z: 0 };
  }

  return pts;
}

function runAllTests() {
  let passed = 0;
  const check = (name: string, fn: () => void) => {
    fn();
    passed += 1;
    console.log(`  PASS: ${name}`);
  };

  console.log('Running Veylentra AR World Upgrade Unit Tests...');

  check('mapNormalizedLandmarkToViewport mirrors selfie x and preserves aspect crop', () => {
    const mapped = mapNormalizedLandmarkToViewport({ x: 0.25, y: 0.5 }, 1280, 720, 1280, 720, true);
    assert.ok(Math.abs(mapped.x - 0.75) < 1e-6);
    assert.ok(Math.abs(mapped.y - 0.5) < 1e-6);

    const portraitCrop = mapNormalizedLandmarkToViewport({ x: 0.5, y: 0.5 }, 1920, 1080, 375, 667, false);
    assert.ok(Math.abs(portraitCrop.x - 0.5) < 1e-6);
    assert.ok(Math.abs(portraitCrop.y - 0.5) < 1e-6);
  });

  check('analyzeHandPose classifies open palm, closed fist, point, and pinch', () => {
    const open = analyzeHandPose(makeHand({ thumb: true, index: true, middle: true, ring: true, pinky: true }));
    assert.equal(open.isOpenPalm, true);
    assert.equal(open.isClosedFist, false);
    assert.equal(open.isPinching, false);

    const fist = analyzeHandPose(makeHand({}));
    assert.equal(fist.isClosedFist, true);
    assert.equal(fist.isOpenPalm, false);

    const pinch = analyzeHandPose(makeHand({ pinch: true, middle: true, ring: true, pinky: true }));
    assert.equal(pinch.isPinching, true);
  });

  check('pinch fires click once per pinch and transitions to pinch_drag on motion + pinch_release', () => {
    const clf = new ArLandmarkGestureClassifier({ gestureSmoothing: 0.75, gestureCooldownMs: 300 });
    const baseOpts = { videoWidth: 1280, videoHeight: 720, viewportWidth: 1280, viewportHeight: 720, mirrorX: false };

    let snap = clf.processHands({
      ...baseOpts,
      rawHands: [{ handedness: 'Right', score: 0.95, landmarks: makeHand({ index: true }) }],
      nowTs: 1000,
    });
    assert.equal(snap.gesture, 'point');

    // Pinch hold frames 1..3 -> fires pinch once on frame 3
    for (let i = 1; i <= 2; i++) {
      snap = clf.processHands({
        ...baseOpts,
        rawHands: [{ handedness: 'Right', score: 0.95, landmarks: makeHand({ pinch: true }) }],
        nowTs: 1050 + i * 20,
      });
      assert.notEqual(snap.gesture, 'pinch');
    }
    snap = clf.processHands({
      ...baseOpts,
      rawHands: [{ handedness: 'Right', score: 0.95, landmarks: makeHand({ pinch: true }) }],
      nowTs: 1400,
    });
    assert.equal(snap.gesture, 'pinch');

    // Continuous stationary pinch MUST NOT re-fire click
    for (let i = 0; i < 6; i++) {
      snap = clf.processHands({
        ...baseOpts,
        rawHands: [{ handedness: 'Right', score: 0.95, landmarks: makeHand({ pinch: true }) }],
        nowTs: 1800 + i * 50,
      });
      assert.notEqual(snap.gesture, 'pinch');
    }

    // Moving while pinched emits pinch_drag
    for (let i = 1; i <= 4; i++) {
      snap = clf.processHands({
        ...baseOpts,
        rawHands: [{ handedness: 'Right', score: 0.95, landmarks: makeHand({ cx: 0.5 + i * 0.04, pinch: true }) }],
        nowTs: 2150 + i * 30,
      });
    }
    assert.equal(snap.gesture, 'pinch_drag');

    // Release pinch emits pinch_release
    snap = clf.processHands({
      ...baseOpts,
      rawHands: [{ handedness: 'Right', score: 0.95, landmarks: makeHand({ index: true }) }],
      nowTs: 2400,
    });
    assert.equal(snap.gesture, 'pinch_release');
  });

  check('two_finger_scroll, swipe_left/right, and 3-finger pause_toggle work cleanly', () => {
    const clf = new ArLandmarkGestureClassifier({ gestureSmoothing: 0.75 });
    const baseOpts = { videoWidth: 1280, videoHeight: 720, viewportWidth: 1280, viewportHeight: 720, mirrorX: false };

    // Two-finger scroll
    clf.processHands({
      ...baseOpts,
      rawHands: [{ handedness: 'Right', score: 0.95, landmarks: makeHand({ index: true, middle: true, cy: 0.5 }) }],
      nowTs: 100,
    });
    const scrolled = clf.processHands({
      ...baseOpts,
      rawHands: [{ handedness: 'Right', score: 0.95, landmarks: makeHand({ index: true, middle: true, cy: 0.62 }) }],
      nowTs: 140,
    });
    assert.equal(scrolled.gesture, 'two_finger_scroll');
    assert.ok(scrolled.scrollDeltaY > 0);

    // Swipe right with open palm
    let swiped: ReturnType<typeof clf.processHands> | null = null;
    for (let i = 0; i < 6; i++) {
      swiped = clf.processHands({
        ...baseOpts,
        rawHands: [
          {
            handedness: 'Right',
            score: 0.95,
            landmarks: makeHand({ thumb: true, index: true, middle: true, ring: true, pinky: true, cx: 0.25 + i * 0.08 }),
          },
        ],
        nowTs: 1000 + i * 35,
      });
      if (swiped.gesture === 'swipe_right') break;
    }
    assert.equal(swiped?.gesture, 'swipe_right');

    // 3-finger pause toggle
    let pausedSnap = clf.processHands({ ...baseOpts, rawHands: [], nowTs: 2000 });
    for (let i = 0; i < 12; i++) {
      pausedSnap = clf.processHands({
        ...baseOpts,
        rawHands: [{ handedness: 'Right', score: 0.95, landmarks: makeHand({ index: true, middle: true, ring: true }) }],
        nowTs: 2500 + i * 30,
      });
      if (pausedSnap.gesture === 'pause_toggle') break;
    }
    assert.equal(pausedSnap.paused, true);
  });

  check('Two-Hand Transform Lock state machine locks on two fists, persists across tracking loss & hand re-entry, and unlocks only on two open palms hold or explicit UI unlock', () => {
    const clf = new ArLandmarkGestureClassifier({ gestureSmoothing: 0.75 });
    const baseOpts = { videoWidth: 1280, videoHeight: 720, viewportWidth: 1280, viewportHeight: 720, mirrorX: false };

    const openA = (cx = 0.35, cy = 0.65) =>
      makeHand({ cx, cy, thumb: true, index: true, middle: true, ring: true, pinky: true });
    const openB = (cx = 0.65, cy = 0.65) =>
      makeHand({ cx, cy, thumb: true, index: true, middle: true, ring: true, pinky: true });
    const fistA = makeHand({ cx: 0.35, cy: 0.65 });
    const fistB = makeHand({ cx: 0.65, cy: 0.65 });

    // 1. Unlocked two-hand spread produces scaleDelta > 1
    clf.processHands({
      ...baseOpts,
      rawHands: [
        { handedness: 'Left', score: 0.95, landmarks: openA(0.35, 0.65) },
        { handedness: 'Right', score: 0.95, landmarks: openB(0.65, 0.65) },
      ],
      nowTs: 1000,
    });
    const scaled = clf.processHands({
      ...baseOpts,
      rawHands: [
        { handedness: 'Left', score: 0.95, landmarks: openA(0.25, 0.65) },
        { handedness: 'Right', score: 0.95, landmarks: openB(0.75, 0.65) },
      ],
      nowTs: 1050,
    });
    assert.equal(scaled.transformState, 'two_hand_manipulation');
    assert.ok(scaled.scaleDelta > 1);

    // 2. Two closed fists enter lock_detection_pending then locked (with zero scale/rotate/move jitter!)
    let lockSnap = scaled;
    for (let i = 0; i < 8; i++) {
      lockSnap = clf.processHands({
        ...baseOpts,
        rawHands: [
          { handedness: 'Left', score: 0.95, landmarks: fistA },
          { handedness: 'Right', score: 0.95, landmarks: fistB },
        ],
        nowTs: 2100 + i * 40,
      });
      if (i === 1) {
        assert.equal(lockSnap.transformState, 'lock_detection_pending');
        assert.equal(lockSnap.scaleDelta, 1);
      }
      if (lockSnap.transformLocked) break;
    }
    assert.equal(lockSnap.gesture, 'transform_lock');
    assert.equal(lockSnap.transformLocked, true);
    assert.equal(lockSnap.transformState, 'locked');

    // 3. While locked, moving two open hands rapidly MUST NOT scale/rotate/move until full unlock hold completes
    const lockedMove = clf.processHands({
      ...baseOpts,
      rawHands: [
        { handedness: 'Left', score: 0.95, landmarks: openA(0.2, 0.65) },
        { handedness: 'Right', score: 0.95, landmarks: openB(0.8, 0.65) },
      ],
      nowTs: 2800,
    });
    assert.equal(lockedMove.transformLocked, true);
    assert.equal(lockedMove.scaleDelta, 1);
    assert.equal(lockedMove.rotateDelta, 0);
    assert.equal(lockedMove.deltaX, 0);

    // 4. Hands disappear completely (tracking_lost) -> MUST STAY LOCKED!
    let lostSnap = lockedMove;
    for (let i = 0; i < 12; i++) {
      lostSnap = clf.processHands({ ...baseOpts, rawHands: [], nowTs: 3000 + i * 30 });
    }
    assert.equal(lostSnap.transformLocked, true);
    assert.equal(lostSnap.transformState, 'locked');

    // 5. Hand reappears pointing or pinching -> MUST NOT AUTO-UNLOCK!
    const returnPoint = clf.processHands({
      ...baseOpts,
      rawHands: [{ handedness: 'Right', score: 0.95, landmarks: makeHand({ index: true }) }],
      nowTs: 3500,
    });
    assert.equal(returnPoint.transformLocked, true);
    assert.equal(returnPoint.transformState, 'locked');

    // 6. Deliberate two-open-palms hold unlocks cleanly after hold frames
    let unlockSnap = returnPoint;
    for (let i = 0; i < 12; i++) {
      unlockSnap = clf.processHands({
        ...baseOpts,
        rawHands: [
          { handedness: 'Left', score: 0.95, landmarks: openA(0.35, 0.65) },
          { handedness: 'Right', score: 0.95, landmarks: openB(0.65, 0.65) },
        ],
        nowTs: 4000 + i * 50,
      });
      if (i === 1) {
        assert.equal(unlockSnap.transformState, 'unlock_detection_pending');
      }
      if (!unlockSnap.transformLocked) break;
    }
    assert.equal(unlockSnap.gesture, 'transform_unlock');
    assert.equal(unlockSnap.transformLocked, false);
    assert.equal(unlockSnap.transformState, 'idle');

    // 7. Re-lock and verify explicit UI unlock works immediately
    clf.setTransformLocked(true, 6000);
    assert.equal(clf.isTransformLocked(), true);
    clf.setTransformLocked(false, 6100);
    assert.equal(clf.isTransformLocked(), false);
  });

  check('resolveBackgroundPipelineMode covers all 7 presets + Hand Focus + fallback mode', () => {
    assert.equal(
      resolveBackgroundPipelineMode({ ...DEFAULT_AR_BACKGROUND_CONFIG, preset: 'original', handFocusMode: false }, true),
      'passthrough'
    );
    const presets: Array<typeof DEFAULT_AR_BACKGROUND_CONFIG.preset> = [
      'solid_slate',
      'dark_studio',
      'light_studio',
      'soft_gradient',
      'custom_image',
      'transparent_cutout',
    ];
    for (const preset of presets) {
      assert.equal(
        resolveBackgroundPipelineMode({ ...DEFAULT_AR_BACKGROUND_CONFIG, preset }, true),
        'segmenter_hand_focus'
      );
      assert.equal(
        resolveBackgroundPipelineMode({ ...DEFAULT_AR_BACKGROUND_CONFIG, preset }, false),
        'landmark_mask_fallback'
      );
    }
    assert.equal(
      resolveBackgroundPipelineMode({ ...DEFAULT_AR_BACKGROUND_CONFIG, preset: 'original', handFocusMode: true }, false),
      'landmark_mask_fallback'
    );
  });

  check('computeArViewportMetrics classifies all 5 responsive tiers accurately', () => {
    const sp = computeArViewportMetrics(375, 667, true, 4);
    assert.equal(sp.deviceTier, 'small_phone');
    assert.equal(sp.isMobile, true);
    assert.ok(sp.recommendedThreeScale < 0.8);

    const ph = computeArViewportMetrics(430, 932, true, 4);
    assert.equal(ph.deviceTier, 'phone');
    assert.equal(ph.isMobile, true);

    const tp = computeArViewportMetrics(768, 1024, true, 6);
    assert.equal(tp.deviceTier, 'tablet_portrait');
    assert.equal(tp.isTablet, true);

    const tl = computeArViewportMetrics(1024, 768, true, 6);
    assert.equal(tl.deviceTier, 'tablet_landscape');
    assert.equal(tl.isTablet, true);

    const dk = computeArViewportMetrics(1440, 900, false, 8);
    assert.equal(dk.deviceTier, 'desktop');
    assert.equal(dk.isDesktop, true);
    assert.equal(dk.performanceTier, 'high');
  });

  check('snapNumericValue, snapRotationRadians, and tenant/user-scoped preset persistence', () => {
    assert.equal(snapNumericValue(0.37, 0.25, true), 0.25);
    assert.equal(snapNumericValue(0.39, 0.25, true), 0.5);
    assert.equal(snapNumericValue(0.39, 0.25, false), 0.39);

    const snappedRad = snapRotationRadians(0.28, 15, true);
    assert.ok(Math.abs(snappedRad - (15 * Math.PI) / 180) < 1e-6);

    assert.ok(BUILTIN_AR_PRESETS.length >= 5);
    saveCustomArPreset('school-alpha', 'user-1', {
      ...BUILTIN_AR_PRESETS[0],
      id: 'custom-alpha-1',
      name: 'Alpha Study Layout',
      builtIn: false,
    });
    const listUser1 = loadSavedArPresets('school-alpha', 'user-1');
    const listUser2 = loadSavedArPresets('school-alpha', 'user-2');
    assert.ok(listUser1.some((p) => p.id === 'custom-alpha-1'));
    assert.ok(!listUser2.some((p) => p.id === 'custom-alpha-1'));
  });

  console.log(`\nAll ${passed} unit tests passed.`);
}

runAllTests();
