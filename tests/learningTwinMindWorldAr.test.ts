import assert from 'node:assert/strict';
import {
  authorizeLearningTwinAccess,
  buildLearningTwinProfile,
  type LearningEvidenceItem,
  type LearningGoalRecord,
} from '../server/learningTwinModule';
import {
  MINDWORLD_EDGES,
  MINDWORLD_NODES,
  MINDWORLD_SUBJECTS,
  exportMindWorldToWhiteboardStructure,
  findConceptConnectionPath,
  importWhiteboardMindMapToMindWorld,
} from '../src/lib/mindWorldCatalog';
import { HOLOLAB_MODULES } from '../src/components/whiteboard/vytron/hololab/holoLabCatalog';
import { stopMediaStreamSafely } from '../src/lib/arCapabilityAndGestureEngine';

async function runTests() {
  console.log('Running Learning Twin, MindWorld, and AR World verification tests...');

  // 1. Learning Twin Authorization checks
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

  // 2. Learning Twin Aggregation: honest insufficient-data handling
  const emptyProfile = buildLearningTwinProfile({
    student: { id: 'student-empty', name: 'New Learner', grade: 'Grade 8', section: 'A', role: 'student' },
    viewerRole: 'student',
    isSelfView: true,
    evidence: [],
    goals: [],
  });
  assert.equal(emptyProfile.hasSufficientData, false, 'Empty profile must flag insufficient data');
  assert.ok(emptyProfile.insufficientDataNotice, 'Insufficient data notice must be present');
  assert.equal(emptyProfile.summary.overallAssessmentAveragePct, null, 'Must never fabricate a score when no assessments exist');
  assert.equal(emptyProfile.strengths.length, 0, 'Must never fabricate strengths without evidence');

  // 3. Learning Twin Aggregation: evidence-backed strengths, growth-oriented topics to improve, & explainable recommendations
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
  assert.ok(richProfile.strengths.some((s) => s.subject === 'Biology'), 'Biology topic with 90% avg must be classified as strength');
  assert.ok(richProfile.topicsToImprove.some((t) => t.subject === 'Mathematics'), 'Math topic with 58% avg must appear in Topics to Improve');
  assert.ok(richProfile.recommendations.length > 0, 'Recommendations must be generated');

  // Ensure strictly supportive language (zero stigmatizing words)
  const serializedImprovementText = JSON.stringify(richProfile.topicsToImprove).toLowerCase();
  for (const forbidden of ['weak student', 'poor student', 'failing', 'lazy', 'dumb', 'stupid']) {
    assert.equal(serializedImprovementText.includes(forbidden), false, `Forbidden negative label found: ${forbidden}`);
  }

  // 4. MindWorld Knowledge Universe & Verified Links
  assert.ok(MINDWORLD_SUBJECTS.length >= 6, 'MindWorld must span at least 6 curriculum subjects');
  assert.ok(MINDWORLD_NODES.length >= 20, 'MindWorld catalog must contain rich curriculum nodes');
  assert.ok(MINDWORLD_EDGES.length >= 20, 'MindWorld catalog must contain meaningful relationship edges');

  const holoIds = new Set(HOLOLAB_MODULES.map((m) => m.id));
  for (const node of MINDWORLD_NODES) {
    if (node.holoLabModuleId) {
      assert.ok(holoIds.has(node.holoLabModuleId), `MindWorld node ${node.id} references invalid HoloLab module ${node.holoLabModuleId}`);
    }
  }

  const algebraPath = findConceptConnectionPath('math-arithmetic', 'math-graphs', MINDWORLD_EDGES);
  assert.ok(algebraPath && algebraPath.nodeIds.length >= 3, 'Must resolve valid connection path from Arithmetic to Graphs');
  assert.equal(algebraPath.nodeIds[0], 'math-arithmetic');
  assert.equal(algebraPath.nodeIds[algebraPath.nodeIds.length - 1], 'math-graphs');

  // 5. Bidirectional Whiteboard MindMapStructure bridge
  const exported = exportMindWorldToWhiteboardStructure(MINDWORLD_NODES[0], MINDWORLD_NODES, MINDWORLD_EDGES);
  assert.ok(exported.title && exported.centralTopic && Array.isArray(exported.branches) && exported.branches.length > 0, 'Exported structure must match Whiteboard MindMapStructure');
  const fakeWhiteboardShapes = [
    {
      id: 'shape-root',
      type: 'rounded_rect',
      x: 100,
      y: 100,
      width: 180,
      height: 60,
      text: 'Photosynthesis',
      mindMapMeta: { mapId: 'mm1', role: 'node', nodeId: 'n0', parentId: null, level: 0, title: 'Photosynthesis' },
    },
    {
      id: 'shape-child',
      type: 'rounded_rect',
      x: 340,
      y: 140,
      width: 160,
      height: 50,
      text: 'Chlorophyll',
      mindMapMeta: { mapId: 'mm1', role: 'node', nodeId: 'n1', parentId: 'n0', level: 1, title: 'Chlorophyll' },
    },
  ] as any[];
  const imported = importWhiteboardMindMapToMindWorld(fakeWhiteboardShapes, 'Biology');
  assert.ok(imported && imported.nodes.length === 2 && imported.edges.length === 1, 'Imported whiteboard mind map must produce MindWorld nodes & edges');

  // 6. AR World safe MediaStream cleanup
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

  console.log('ALL Learning Twin, MindWorld, and AR World tests PASSED!');
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
