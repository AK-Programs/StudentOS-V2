import assert from 'node:assert/strict';
import {
  authorizeLearningTwinAccess,
  buildLearningTwinProfile,
  type LearningEvidenceItem,
  type LearningGoalRecord,
} from '../server/learningTwinModule';
import { HOLOLAB_MODULES } from '../src/components/whiteboard/vytron/hololab/holoLabCatalog';
import { stopMediaStreamSafely } from '../src/lib/arCapabilityAndGestureEngine';
import {
  ArLandmarkGestureClassifier,
  analyzeHandPose,
  mapNormalizedLandmarkToViewport,
  type HandLandmarkPoint,
} from '../src/lib/arHandTrackingEngine';

/**
 * Generates a realistic 21-point MediaPipe hand landmark skeleton centered at (cx, cy).
 * Wrist (0) sits below palm center (9) so finger extension distances follow real anatomy.
 */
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
    // Curled inward toward palm / wrist
    const pip = { x: cx + offsetX * s, y: cy - s * 0.2, z: 0 };
    const dip = { x: cx + offsetX * s, y: cy + s * 0.12, z: 0 };
    const tip = { x: cx + offsetX * s, y: cy + s * 0.28, z: 0 };
    return [mcp, pip, dip, tip];
  };

  const idx = finger(-0.32, Boolean(options.index || options.pinch), 1.0);
  const mid = finger(-0.08, Boolean(options.middle), 1.08);
  const rng = finger(0.16, Boolean(options.ring), 1.0);
  const pnk = finger(0.38, Boolean(options.pinky), 0.85);

  let thumbCmc: HandLandmarkPoint = { x: cx - 0.36 * s, y: cy + 0.55 * s, z: 0 };
  let thumbMcp: HandLandmarkPoint = { x: cx - 0.52 * s, y: cy + 0.25 * s, z: 0 };
  let thumbIp: HandLandmarkPoint = { x: cx - 0.66 * s, y: cy + 0.02 * s, z: 0 };
  let thumbTip: HandLandmarkPoint = { x: cx - 0.82 * s, y: cy - 0.22 * s, z: 0 };

  if (options.pinch) {
    // Bring thumb tip (4) and index tip (8) tightly together (< 0.2 * palmSize)
    const meetX = cx - 0.28 * s;
    const meetY = cy - 0.75 * s;
    idx[3] = { x: meetX + 0.02 * s, y: meetY, z: 0 };
    thumbIp = { x: meetX - 0.14 * s, y: meetY + 0.25 * s, z: 0 };
    thumbTip = { x: meetX - 0.02 * s, y: meetY + 0.01 * s, z: 0 };
  } else if (!options.thumb) {
    // Tucked across palm
    thumbMcp = { x: cx - 0.28 * s, y: cy + 0.28 * s, z: 0 };
    thumbIp = { x: cx - 0.12 * s, y: cy + 0.18 * s, z: 0 };
    thumbTip = { x: cx + 0.02 * s, y: cy + 0.14 * s, z: 0 };
  }

  return [
    wrist, // 0
    thumbCmc, thumbMcp, thumbIp, thumbTip, // 1..4
    ...idx, // 5..8
    ...mid, // 9..12
    ...rng, // 13..16
    ...pnk, // 17..20
  ];
}

async function runTests() {
  console.log('Running Learning Twin (Study Hub) and MediaPipe AR World verification tests...');

  // =========================================================================
  // 1. Learning Twin Authorization checks
  // =========================================================================
  const dummySb = { url: '', key: '' };
  const selfOk = await authorizeLearningTwinAccess({
    actor: { id: 'student-a', name: 'A', role: 'student', schoolId: 'school-1', isVerifiedJwt: true },
    requestedStudentId: 'student-a',
    supabaseConfig: dummySb,
  });
  assert.equal(selfOk.allowed, true, 'Student should access own Learning Twin');
  assert.equal(selfOk.isSelf, true);

  const crossStudentDenied = await authorizeLearningTwinAccess({
    actor: { id: 'student-a', name: 'A', role: 'student', schoolId: 'school-1', isVerifiedJwt: true },
    requestedStudentId: 'student-b',
    supabaseConfig: dummySb,
  });
  assert.equal(crossStudentDenied.allowed, false, 'Student must NOT view another student Learning Twin');

  const adminDenied = await authorizeLearningTwinAccess({
    actor: { id: 'admin-1', name: 'Admin', role: 'admin', schoolId: 'school-1', isVerifiedJwt: true },
    requestedStudentId: 'student-b',
    supabaseConfig: dummySb,
  });
  assert.equal(adminDenied.allowed, false, 'Admin must NOT have unrestricted access to student Learning Twin');

  const nonSelfMutationDenied = await authorizeLearningTwinAccess({
    actor: { id: 'teacher-1', name: 'Teacher', role: 'teacher', schoolId: 'school-1', isVerifiedJwt: true },
    requestedStudentId: 'student-a',
    mutation: true,
    supabaseConfig: dummySb,
  });
  assert.equal(nonSelfMutationDenied.allowed, false, 'Non-self mutation on personal learning goals must be blocked');

  // =========================================================================
  // 2. Learning Twin Aggregation: Honest Empty State & Zero MindWorld Links
  // =========================================================================
  const emptyProfile = buildLearningTwinProfile({
    student: { id: 'student-empty', name: 'New Learner', grade: 'Grade 8', section: 'A', role: 'student' },
    viewerRole: 'student',
    isSelfView: true,
    evidence: [],
    goals: [],
  });
  assert.equal(emptyProfile.hasSufficientData, false, 'Empty profile must flag insufficient data');
  assert.ok(emptyProfile.insufficientDataNotice, 'Insufficient data notice must be present');
  assert.equal(emptyProfile.summary.overallAssessmentAveragePct, null, 'Must never fabricate score when no assessments exist');
  assert.equal(emptyProfile.strengths.length, 0, 'Must never fabricate strengths without evidence');

  const evidence: LearningEvidenceItem[] = [
    {
      id: 'ev-1',
      kind: 'assessment',
      subject: 'Biology',
      chapter: 'Cells',
      topic: 'Cell Structure & Organelles',
      title: 'Cell Organelles Quiz',
      scorePct: 92,
      completed: true,
      timestamp: '2026-12-09T10:00:00.000Z',
      sourceLabel: 'Gradebook',
    },
    {
      id: 'ev-2',
      kind: 'assessment',
      subject: 'Biology',
      chapter: 'Cells',
      topic: 'Cell Structure & Organelles',
      title: 'Cell Lab Assessment',
      scorePct: 88,
      completed: true,
      timestamp: '2026-12-10T10:00:00.000Z',
      sourceLabel: 'Gradebook',
    },
    {
      id: 'ev-3',
      kind: 'assessment',
      subject: 'Mathematics',
      chapter: 'Algebra',
      topic: 'Linear Equations',
      title: 'Equations Practice Test',
      scorePct: 58,
      completed: true,
      timestamp: '2026-12-10T12:00:00.000Z',
      sourceLabel: 'Gradebook',
    },
    {
      id: 'ev-4',
      kind: 'task',
      subject: 'Physics',
      chapter: 'Mechanics',
      topic: 'Forces & Motion',
      title: 'Review Newton Laws Worksheet',
      completed: false,
      timestamp: '2026-12-11T09:00:00.000Z',
      sourceLabel: 'Study Hub Tasks',
    },
  ];
  const goals: LearningGoalRecord[] = [
    {
      id: 'goal-1',
      userId: 'student-a',
      schoolId: 'school-1',
      title: 'Master Linear Equations',
      subject: 'Mathematics',
      targetType: 'mastery',
      targetCount: 5,
      currentCount: 2,
      progressPct: 40,
      status: 'active',
      createdAt: '2026-12-08T08:00:00.000Z',
      updatedAt: '2026-12-10T08:00:00.000Z',
    },
  ];

  const richProfile = buildLearningTwinProfile({
    student: { id: 'student-a', name: 'Aarav', grade: 'Grade 9', section: 'B', role: 'student' },
    viewerRole: 'student',
    isSelfView: true,
    evidence,
    goals,
  });
  assert.equal(richProfile.hasSufficientData, true);
  assert.equal(richProfile.summary.overallAssessmentAveragePct, 79, 'Expected rounded average of (92+88+58)/3 = 79');
  assert.ok(richProfile.strengths.some((s) => s.subject === 'Biology'), 'Biology topic with 90% avg must be a strength');
  assert.ok(richProfile.topicsToImprove.some((t) => t.subject === 'Mathematics'), 'Math topic with 58% avg must appear in Topics to Improve');
  assert.ok(richProfile.recommendations.length > 0, 'Recommendations must be generated');

  // Verify ZERO MindWorld references anywhere in generated Learning Twin output
  const serializedProfile = JSON.stringify(richProfile).toLowerCase();
  assert.equal(serializedProfile.includes('mindworld'), false, 'Learning Twin must contain ZERO MindWorld references');
  for (const forbidden of ['weak student', 'poor student', 'failing', 'lazy', 'dumb', 'stupid']) {
    assert.equal(serializedProfile.includes(forbidden), false, `Forbidden negative label found: ${forbidden}`);
  }

  // Verify all HoloLab module links in Learning Twin match real HOLOLAB_MODULES
  const validHoloIds = new Set(HOLOLAB_MODULES.map((m) => m.id));
  for (const rec of richProfile.recommendations) {
    if (rec.routeTarget.holoLabModuleId) {
      assert.ok(
        validHoloIds.has(rec.routeTarget.holoLabModuleId),
        `Recommendation references invalid HoloLab ID: ${rec.routeTarget.holoLabModuleId}`
      );
    }
  }

  // =========================================================================
  // 3. Coordinate Mapping & Pose Analysis
  // =========================================================================
  const mirrored = mapNormalizedLandmarkToViewport({ x: 0.2, y: 0.4 }, 1280, 720, 1280, 720, true);
  assert.ok(Math.abs(mirrored.x - 0.8) < 1e-6 && Math.abs(mirrored.y - 0.4) < 1e-6, 'Mirror mapping must flip X cleanly');
  const coverCropped = mapNormalizedLandmarkToViewport({ x: 0.5, y: 0.5 }, 1920, 1080, 800, 800, false);
  assert.ok(Math.abs(coverCropped.x - 0.5) < 1e-6 && Math.abs(coverCropped.y - 0.5) < 1e-6, 'Center must stay centered under object-cover');

  const openPose = analyzeHandPose(buildSyntheticHand({ thumb: true, index: true, middle: true, ring: true, pinky: true }));
  assert.equal(openPose.indexExtended, true);
  assert.equal(openPose.middleExtended, true);
  assert.equal(openPose.ringExtended, true);
  assert.equal(openPose.pinkyExtended, true);
  assert.equal(openPose.isPinching, false);

  const fistPose = analyzeHandPose(buildSyntheticHand({}));
  assert.equal(fistPose.indexExtended, false);
  assert.equal(fistPose.middleExtended, false);
  assert.equal(fistPose.ringExtended, false);
  assert.equal(fistPose.pinkyExtended, false);

  const pinchPose = analyzeHandPose(buildSyntheticHand({ pinch: true }));
  assert.equal(pinchPose.isPinching, true, 'Thumb + index touch must register as pinch');

  // =========================================================================
  // 4. All 10 Non-Overlapping MediaPipe Gestures via ArLandmarkGestureClassifier
  // =========================================================================
  const classifier = new ArLandmarkGestureClassifier({ sensitivity: 1.0 });
  let ts = 1000;
  const feed = (hands: Array<{ handedness: 'Left' | 'Right'; landmarks: HandLandmarkPoint[] }>, dt = 33) => {
    ts += dt;
    return classifier.processHands({
      rawHands: hands.map((h) => ({ ...h, score: 0.96 })),
      videoWidth: 1280,
      videoHeight: 720,
      viewportWidth: 1280,
      viewportHeight: 720,
      mirrorX: false,
      nowTs: ts,
    });
  };

  // (1) Point (index only)
  const pointHand = buildSyntheticHand({ index: true });
  let snap = feed([{ handedness: 'Right', landmarks: pointHand }]);
  assert.equal(snap.gesture, 'point', 'Index finger extended alone must classify as point');
  assert.equal(snap.trackingActive, true);

  // (2) Pinch (click with stability & no double-click while held) + (3) Pinch & Drag + Release
  const pinchStart = buildSyntheticHand({ cx: 0.48, cy: 0.5, pinch: true });
  let sawPinchClick = false;
  for (let i = 0; i < 8; i++) {
    snap = feed([{ handedness: 'Right', landmarks: pinchStart }]);
    if (snap.gesture === 'pinch') sawPinchClick = true;
  }
  assert.equal(sawPinchClick, true, 'Sustained pinch must trigger pinch click');

  // Move hand while pinching -> pinch_drag
  let sawPinchDrag = false;
  for (let i = 1; i <= 8; i++) {
    const moved = buildSyntheticHand({ cx: 0.4 + i * 0.03, cy: 0.5 + i * 0.015, pinch: true });
    snap = feed([{ handedness: 'Right', landmarks: moved }]);
    if (snap.gesture === 'pinch_drag') sawPinchDrag = true;
  }
  assert.equal(sawPinchDrag, true, 'Moving hand while pinching must classify as pinch_drag');

  // Release pinch -> pinch_release
  snap = feed([{ handedness: 'Right', landmarks: buildSyntheticHand({ cx: 0.64, cy: 0.62, thumb: true, index: true, middle: true, ring: true, pinky: true }) }]);
  assert.equal(snap.gesture, 'pinch_release', 'Opening hand after pinch_drag must emit pinch_release');

  // (4) Open Palm
  classifier.reset();
  const palmHand = buildSyntheticHand({ cx: 0.5, cy: 0.5, thumb: true, index: true, middle: true, ring: true, pinky: true });
  for (let i = 0; i < 3; i++) snap = feed([{ handedness: 'Right', landmarks: palmHand }]);
  assert.equal(snap.gesture, 'open_palm', 'All 5 fingers extended stationary must classify as open_palm');

  // (5) Closed Fist
  classifier.reset();
  const fistHand = buildSyntheticHand({ cx: 0.5, cy: 0.5 });
  for (let i = 0; i < 4; i++) snap = feed([{ handedness: 'Right', landmarks: fistHand }]);
  assert.equal(snap.gesture, 'closed_fist', 'All fingers curled must classify as closed_fist');

  // (6) Two-Finger Scroll (index + middle extended, vertical movement)
  classifier.reset();
  let sawScroll = false;
  let accumulatedScroll = 0;
  for (let i = 0; i < 6; i++) {
    const twoFinger = buildSyntheticHand({ cx: 0.5, cy: 0.35 + i * 0.04, index: true, middle: true });
    snap = feed([{ handedness: 'Right', landmarks: twoFinger }]);
    if (snap.gesture === 'two_finger_scroll') {
      sawScroll = true;
      accumulatedScroll += snap.scrollDeltaY;
    }
  }
  assert.equal(sawScroll, true, 'Index + middle moving vertically must classify as two_finger_scroll');
  assert.ok(Math.abs(accumulatedScroll) > 0.01, 'two_finger_scroll must produce non-zero scrollDeltaY');

  // (7) Swipe Right & Swipe Left (fast lateral open palm motion)
  classifier.reset();
  ts += 1000; // clear swipe cooldown
  let sawSwipeRight = false;
  for (let i = 0; i < 7; i++) {
    const h = buildSyntheticHand({ cx: 0.25 + i * 0.08, cy: 0.5, thumb: true, index: true, middle: true, ring: true, pinky: true });
    snap = feed([{ handedness: 'Right', landmarks: h }], 25);
    if (snap.gesture === 'swipe_right') sawSwipeRight = true;
  }
  assert.equal(sawSwipeRight, true, 'Fast open palm motion to the right must classify as swipe_right');

  classifier.reset();
  ts += 1000;
  let sawSwipeLeft = false;
  for (let i = 0; i < 7; i++) {
    const h = buildSyntheticHand({ cx: 0.78 - i * 0.08, cy: 0.5, thumb: true, index: true, middle: true, ring: true, pinky: true });
    snap = feed([{ handedness: 'Right', landmarks: h }], 25);
    if (snap.gesture === 'swipe_left') sawSwipeLeft = true;
  }
  assert.equal(sawSwipeLeft, true, 'Fast open palm motion to the left must classify as swipe_left');

  // (8) Two-Hand Scale (two hands spreading apart horizontally)
  classifier.reset();
  let sawScale = false;
  for (let i = 0; i < 6; i++) {
    const left = buildSyntheticHand({ cx: 0.42 - i * 0.035, cy: 0.5, thumb: true, index: true, middle: true, ring: true, pinky: true });
    const right = buildSyntheticHand({ cx: 0.58 + i * 0.035, cy: 0.5, thumb: true, index: true, middle: true, ring: true, pinky: true });
    snap = feed([
      { handedness: 'Left', landmarks: left },
      { handedness: 'Right', landmarks: right },
    ]);
    if (snap.gesture === 'two_hand_scale' && snap.scaleDelta > 1) sawScale = true;
  }
  assert.equal(sawScale, true, 'Two hands moving apart must classify as two_hand_scale with scaleDelta > 1');

  // (9) Two-Hand Rotate (two hands keeping fixed distance while rotating angle)
  classifier.reset();
  let sawRotate = false;
  const radius = 0.22;
  for (let i = 0; i < 8; i++) {
    const angle = i * 0.18;
    const left = buildSyntheticHand({
      cx: 0.5 - Math.cos(angle) * radius,
      cy: 0.5 - Math.sin(angle) * radius,
      thumb: true,
      index: true,
      middle: true,
      ring: true,
      pinky: true,
    });
    const right = buildSyntheticHand({
      cx: 0.5 + Math.cos(angle) * radius,
      cy: 0.5 + Math.sin(angle) * radius,
      thumb: true,
      index: true,
      middle: true,
      ring: true,
      pinky: true,
    });
    snap = feed([
      { handedness: 'Left', landmarks: left },
      { handedness: 'Right', landmarks: right },
    ]);
    if (snap.gesture === 'two_hand_rotate' && Math.abs(snap.rotateDelta) > 0.02) sawRotate = true;
  }
  assert.equal(sawRotate, true, 'Two hands rotating at constant distance must classify as two_hand_rotate');

  // (10) Pause Toggle (3-finger hold -> paused -> ignores point -> 3-finger hold resumes)
  classifier.reset();
  ts += 2000;
  const threeFinger = buildSyntheticHand({ cx: 0.5, cy: 0.5, index: true, middle: true, ring: true });
  let toggledPause = false;
  for (let i = 0; i < 14; i++) {
    snap = feed([{ handedness: 'Right', landmarks: threeFinger }]);
    if (snap.gesture === 'pause_toggle') toggledPause = true;
  }
  assert.equal(toggledPause, true, '3-finger hold must trigger pause_toggle');
  assert.equal(classifier.isPaused(), true, 'Classifier must enter paused state');

  // While paused, normal gestures like point must remain paused
  snap = feed([{ handedness: 'Right', landmarks: pointHand }]);
  assert.equal(snap.gesture, 'paused', 'While paused, other gestures must be ignored');

  // Hold 3 fingers again after cooldown to resume
  ts += 2000;
  for (let i = 0; i < 14; i++) {
    snap = feed([{ handedness: 'Right', landmarks: threeFinger }]);
  }
  assert.equal(classifier.isPaused(), false, 'Second 3-finger hold must resume gesture tracking');

  // Tracking loss & recovery
  snap = feed([]);
  assert.equal(snap.trackingActive, false, 'Empty hand list must report trackingActive=false');
  snap = feed([{ handedness: 'Right', landmarks: pointHand }]);
  assert.equal(snap.trackingActive, true, 'Returning hand must recover tracking immediately');

  // =========================================================================
  // 5. Safe MediaStream Cleanup
  // =========================================================================
  let stoppedTracks = 0;
  const fakeStream = {
    getTracks: () => [
      { stop: () => { stoppedTracks += 1; } },
      { stop: () => { stoppedTracks += 1; } },
    ],
  } as unknown as MediaStream;
  stopMediaStreamSafely(fakeStream);
  assert.equal(stoppedTracks, 2, 'stopMediaStreamSafely must stop every active media track');
  stopMediaStreamSafely(null);

  console.log('ALL Learning Twin (Study Hub) & MediaPipe 10-Gesture AR World tests PASSED!');
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
