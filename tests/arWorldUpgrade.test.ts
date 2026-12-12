import assert from 'node:assert/strict';
import {
  ArLandmarkGestureClassifier,
  analyzeHandPose,
  type HandLandmarkPoint,
} from '../src/lib/arHandTrackingEngine';
import { resolveSegmentationMode } from '../src/lib/arBackgroundSegmentation';
import {
  computeArViewportMetrics,
  getBuiltInArPresets,
  loadSavedArPresets,
  snapNumericValue,
  snapRotationRadians,
} from '../src/lib/arWorkspaceStore';

function buildSyntheticHand(options: {
  cx?: number;
  cy?: number;
  scale?: number;
  thumb?: boolean;
  index?: boolean;
  middle?: boolean;
  ring?: boolean;
  pinky?: boolean;
  pinch?: boolean;
}): HandLandmarkPoint[] {
  const cx = options.cx ?? 0.5;
  const cy = options.cy ?? 0.5;
  const s = options.scale ?? 0.14;
  const wrist = { x: cx, y: cy + s * 0.9, z: 0 };

  const finger = (
    offsetX: number,
    extended: boolean,
    lengthScale = 1.0
  ): [HandLandmarkPoint, HandLandmarkPoint, HandLandmarkPoint, HandLandmarkPoint] => {
    const mcp = { x: cx + offsetX * s, y: cy, z: 0 };
    if (extended) {
      const pip = { x: cx + offsetX * s, y: cy - s * 0.55 * lengthScale, z: 0 };
      const dip = { x: cx + offsetX * s, y: cy - s * 0.92 * lengthScale, z: 0 };
      const tip = { x: cx + offsetX * s, y: cy - s * 1.25 * lengthScale, z: 0 };
      return [mcp, pip, dip, tip];
    }
    const pip = { x: cx + offsetX * s, y: cy - s * 0.2, z: 0 };
    const dip = { x: cx + offsetX * s, y: cy + s * 0.12, z: 0 };
    const tip = { x: cx + offsetX * s, y: cy + s * 0.28, z: 0 };
    return [mcp, pip, dip, tip];
  };

  const idx = finger(-0.32, Boolean(options.index || options.pinch), 1.0);
  const mid = finger(-0.08, Boolean(options.middle), 1.08);
  const rng = finger(0.16, Boolean(options.ring), 1.0);
  const pnk = finger(0.38, Boolean(options.pinky), 0.85);

  const thumbCmc: HandLandmarkPoint = { x: cx - 0.36 * s, y: cy + 0.55 * s, z: 0 };
  let thumbMcp: HandLandmarkPoint = { x: cx - 0.52 * s, y: cy + 0.25 * s, z: 0 };
  let thumbIp: HandLandmarkPoint = { x: cx - 0.66 * s, y: cy + 0.02 * s, z: 0 };
  let thumbTip: HandLandmarkPoint = { x: cx - 0.82 * s, y: cy - 0.22 * s, z: 0 };

  if (options.pinch) {
    const meetX = cx - 0.28 * s;
    const meetY = cy - 0.75 * s;
    idx[3] = { x: meetX + 0.02 * s, y: meetY, z: 0 };
    thumbIp = { x: meetX - 0.14 * s, y: meetY + 0.25 * s, z: 0 };
    thumbTip = { x: meetX - 0.02 * s, y: meetY + 0.01 * s, z: 0 };
  } else if (!options.thumb) {
    thumbMcp = { x: cx - 0.28 * s, y: cy + 0.28 * s, z: 0 };
    thumbIp = { x: cx - 0.12 * s, y: cy + 0.18 * s, z: 0 };
    thumbTip = { x: cx + 0.02 * s, y: cy + 0.14 * s, z: 0 };
  }

  return [
    wrist,
    thumbCmc,
    thumbMcp,
    thumbIp,
    thumbTip,
    ...idx,
    ...mid,
    ...rng,
    ...pnk,
  ];
}

function runUpgradeTests() {
  console.log('Running Veylentra AR World Upgrade verification tests...');

  // 1. Two-Hand Transform Lock State Machine
  const classifier = new ArLandmarkGestureClassifier();
  const fistLeft = buildSyntheticHand({ cx: 0.3, cy: 0.5 });
  const fistRight = buildSyntheticHand({ cx: 0.7, cy: 0.5 });
  const openLeft = buildSyntheticHand({ cx: 0.3, cy: 0.5, thumb: true, index: true, middle: true, ring: true, pinky: true });
  const openRight = buildSyntheticHand({ cx: 0.7, cy: 0.5, thumb: true, index: true, middle: true, ring: true, pinky: true });

  let ts = 1000;
  let lastSnap = classifier.processHands({
    rawHands: [
      { handedness: 'Left', score: 0.95, landmarks: fistLeft },
      { handedness: 'Right', score: 0.95, landmarks: fistRight },
    ],
    videoWidth: 1280,
    videoHeight: 720,
    viewportWidth: 1280,
    viewportHeight: 720,
    mirrorX: true,
    nowTs: ts,
  });
  assert.equal(lastSnap.transformState, 'lock_pending', 'Both fists should enter lock_pending state');
  assert.equal(lastSnap.transformLocked, false, 'Lock should not engage on frame 1');

  for (let i = 0; i < 15; i++) {
    ts += 33;
    lastSnap = classifier.processHands({
      rawHands: [
        { handedness: 'Left', score: 0.95, landmarks: fistLeft },
        { handedness: 'Right', score: 0.95, landmarks: fistRight },
      ],
      videoWidth: 1280,
      videoHeight: 720,
      viewportWidth: 1280,
      viewportHeight: 720,
      mirrorX: true,
      nowTs: ts,
    });
  }
  assert.equal(lastSnap.transformLocked, true, 'Holding both fists must engage persistent transform lock');
  assert.equal(lastSnap.transformState, 'locked');

  // Remove hands completely -> lock MUST persist!
  ts += 50;
  const lostSnap = classifier.processHands({
    rawHands: [],
    videoWidth: 1280,
    videoHeight: 720,
    viewportWidth: 1280,
    viewportHeight: 720,
    mirrorX: true,
    nowTs: ts,
  });
  assert.equal(lostSnap.transformLocked, true, 'Transform lock must persist when hands leave camera frame');

  // Re-introduce pinch drag hand -> lock MUST remain engaged until explicit unlock!
  ts += 50;
  const pinchHand = buildSyntheticHand({ cx: 0.55, cy: 0.45, pinch: true });
  const returnSnap = classifier.processHands({
    rawHands: [{ handedness: 'Right', score: 0.92, landmarks: pinchHand }],
    videoWidth: 1280,
    videoHeight: 720,
    viewportWidth: 1280,
    viewportHeight: 720,
    mirrorX: true,
    nowTs: ts,
  });
  assert.equal(returnSnap.transformLocked, true, 'Transform lock must persist after hands return');

  // Deliberate unlock gesture after debounce cooldown: hold both open palms cleanly
  ts += 450;
  for (let i = 0; i < 12; i++) {
    ts += 33;
    lastSnap = classifier.processHands({
      rawHands: [
        { handedness: 'Left', score: 0.95, landmarks: openLeft },
        { handedness: 'Right', score: 0.95, landmarks: openRight },
      ],
      videoWidth: 1280,
      videoHeight: 720,
      viewportWidth: 1280,
      viewportHeight: 720,
      mirrorX: true,
      nowTs: ts,
    });
  }
  assert.equal(lastSnap.transformLocked, false, 'Two open palms held must unlock transform lock');

  // UI explicit lock/unlock API
  classifier.lockTransform();
  assert.equal(classifier.isTransformLocked(), true);
  assert.equal(classifier.getTransformStatus().transformLocked, true);
  assert.equal(classifier.getTransformState(), 'locked');
  classifier.unlockTransform();
  assert.equal(classifier.isTransformLocked(), false);
  assert.equal(classifier.getTransformStatus().transformLocked, false);
  assert.equal(classifier.getTransformState(), 'idle');

  // 2. Calibration threshold test
  const borderlinePinch = buildSyntheticHand({ cx: 0.5, cy: 0.5, pinch: true });
  // Move thumb tip slightly away so pinchRatio is ~0.30 (palmSize is 0.9 * s = 0.126; pinchDist = 0.038)
  borderlinePinch[4] = { x: borderlinePinch[8].x - 0.038, y: borderlinePinch[8].y, z: 0 };
  const strictPose = analyzeHandPose(borderlinePinch, 1.0, 0.24);
  const relaxedPose = analyzeHandPose(borderlinePinch, 1.0, 0.40);
  assert.equal(strictPose.isPinching, false, 'Strict 0.24 threshold should reject ~0.30 pinch ratio');
  assert.equal(relaxedPose.isPinching, true, 'Relaxed 0.40 threshold should accept ~0.30 pinch ratio');

  // 3. Background Segmentation mode resolution
  assert.equal(
    resolveSegmentationMode({
      background: 'original',
      handFocusMode: false,
      quality: 'balanced',
      segmenterReady: true,
      isLowPerfDevice: false,
    }),
    'passthrough'
  );
  assert.equal(
    resolveSegmentationMode({
      background: 'dark_studio',
      handFocusMode: true,
      quality: 'balanced',
      segmenterReady: true,
      isLowPerfDevice: false,
    }),
    'ml_hand_focus'
  );
  assert.equal(
    resolveSegmentationMode({
      background: 'dark_studio',
      handFocusMode: true,
      quality: 'performance',
      segmenterReady: true,
      isLowPerfDevice: false,
    }),
    'landmark_hull_fallback'
  );
  assert.equal(
    resolveSegmentationMode({
      background: 'soft_gradient',
      handFocusMode: true,
      quality: 'quality',
      segmenterReady: false,
      isLowPerfDevice: false,
    }),
    'landmark_hull_fallback'
  );

  // 4. Responsive AR Layout across 5 viewport categories
  const smallPhone = computeArViewportMetrics({ width: 360, height: 740, isSoftwareWebGL: false });
  assert.equal(smallPhone.tier, 'small_phone');
  assert.equal(smallPhone.dprCap, 1.0);
  assert.ok(smallPhone.maxBottomDockHeightPx <= Math.ceil(740 * 0.145), 'Mobile bottom dock must stay compact');

  const phone = computeArViewportMetrics({ width: 412, height: 915 });
  assert.equal(phone.tier, 'phone');
  assert.equal(phone.isPhone, true);

  const tabletPortrait = computeArViewportMetrics({
    width: 768,
    height: 1024,
    hardwareConcurrency: 8,
    deviceMemory: 8,
  });
  assert.equal(tabletPortrait.tier, 'tablet_portrait');
  assert.equal(tabletPortrait.isTablet, true);
  assert.equal(tabletPortrait.dprCap, 1.5);

  const tabletLandscape = computeArViewportMetrics({ width: 920, height: 600 });
  assert.equal(tabletLandscape.tier, 'tablet_landscape');

  const desktop = computeArViewportMetrics({ width: 1440, height: 900, hardwareConcurrency: 8, deviceMemory: 8 });
  assert.equal(desktop.tier, 'desktop');
  assert.equal(desktop.isDesktop, true);
  assert.equal(desktop.dprCap, 2.0);

  // 5. Snap utilities
  assert.equal(snapNumericValue(0.37, 0.25, true), 0.25);
  assert.equal(snapNumericValue(0.37, 0.25, false), 0.37);
  const snappedRot = snapRotationRadians((14 * Math.PI) / 180, 15, true);
  assert.ok(Math.abs(snappedRot - (15 * Math.PI) / 180) < 1e-6);

  // 6. Presets sanity
  const presets = getBuiltInArPresets();
  assert.ok(presets.length >= 5);
  assert.equal(loadSavedArPresets('user1', 'school1').length, presets.length);

  console.log('All Veylentra AR World Upgrade checks PASSED.');
}

runUpgradeTests();
