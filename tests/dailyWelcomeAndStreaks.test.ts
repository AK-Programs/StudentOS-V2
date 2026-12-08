/**
 * Tests for Daily Welcome, Real-Data Byte Briefing & Real Streaks
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  buildDailyByteBriefing,
  hasShownDailyWelcomeToday,
  markDailyWelcomeShownToday,
} from '../src/lib/dailyByteBriefing';
import {
  getLocalCalendarYmd,
  getStreakDisplayInfo,
  recordEngagementActivity,
  resolvePersistedStreakForUser,
  writeCachedStreakSnapshot,
} from '../src/lib/engagementService';
import {
  DEFAULT_POLICY_CONFIG,
  evaluateStreakTransition,
  recordEngagementActivityServer,
  recordVerifiedActivity,
  type ServerStreakRecord,
} from '../server/engagementEngine';

// Minimal in-memory localStorage mock for Node tests
const memStorage = new Map<string, string>();
(globalThis as any).window = Object.assign(globalThis, {
  dispatchEvent: () => true,
});
(globalThis as any).localStorage = {
  getItem: (k: string) => (memStorage.has(k) ? memStorage.get(k)! : null),
  setItem: (k: string, v: string) => {
    memStorage.set(k, String(v));
  },
  removeItem: (k: string) => {
    memStorage.delete(k);
  },
  clear: () => {
    memStorage.clear();
  },
};

async function runTests() {
  console.log('[Test] Running Daily Welcome, Real Byte Briefing & Streak tests...');

  // 1. Daily welcome triggers strictly once per user per calendar day
  memStorage.clear();
  const ymd = getLocalCalendarYmd();
  assert.equal(hasShownDailyWelcomeToday('stu-1', ymd), false);
  markDailyWelcomeShownToday('stu-1', ymd);
  assert.equal(hasShownDailyWelcomeToday('stu-1', ymd), true);
  assert.equal(hasShownDailyWelcomeToday('stu-2', ymd), false, 'Different user should still see welcome');

  // 2. Real Streak display: zero always shows reason, missed yesterday shows warning
  const freshInfo = getStreakDisplayInfo(null, { uid: 'fresh-u', streakDays: 0 });
  assert.equal(freshInfo.currentStreak, 0);
  assert.ok(freshInfo.reasonWhenZero && freshInfo.reasonWhenZero.length > 0, 'Zero streak must explain why');
  assert.equal(freshInfo.missedYesterday, false);

  const twoDaysAgoYmd = getLocalCalendarYmd(new Date(Date.now() - 2 * 86400000));
  const missedUserInfo = getStreakDisplayInfo(null, {
    uid: 'missed-u',
    streakDays: 5,
    streakState: 'recovery_available',
    frozenStreakCount: 5,
    lastActiveDate: twoDaysAgoYmd,
  });
  assert.equal(missedUserInfo.missedYesterday, true);
  assert.equal(missedUserInfo.warningText, 'Complete one task today or the streak ends.');

  // 3. Completing ANY real task today increases & saves streak (+1) and restores from missed-yesterday state
  const missedTeacherId = `missed-teacher-${Date.now()}`;
  const resMissed = await recordEngagementActivityServer(
    '',
    '',
    missedTeacherId,
    'teacher',
    'homework',
    1
  );
  assert.equal(resMissed.ok, true);
  assert.equal(resMissed.currentStreak, 1);

  // Verify local cache fallback also increments & persists without hardcoded 0
  writeCachedStreakSnapshot('cached-stu', {
    currentStreak: 4,
    longestStreak: 4,
    streakState: 'at_risk',
    lastActiveDate: getLocalCalendarYmd(new Date(Date.now() - 86400000)),
  });
  const persisted = resolvePersistedStreakForUser('cached-stu');
  assert.equal(persisted.streakDays, 4);

  // When server streak engine sees a missed yesterday (lastActiveDate 2 days ago) and user completes a real task today:
  const baseMissedRecord: ServerStreakRecord = {
    userId: 'recover-stu',
    role: 'student',
    currentStreak: 4,
    longestStreak: 4,
    streakState: 'active',
    frozenStreakCount: 0,
    frozenSnapshot: null,
    lastActiveDate: twoDaysAgoYmd,
    timezone: DEFAULT_POLICY_CONFIG.defaultTimezone,
    recoveryDeadline: null,
    recoveryLastUsedAt: null,
    recoveriesThisMonth: 0,
    recoveryMonthKey: null,
    recoveryCurrentProgress: 0,
    recoveryActivityDates: {},
    claimedMissions: {},
    processedEventIds: [],
    history: [],
    recentReturnContext: null,
    updatedAt: new Date().toISOString(),
  };
  const evalMissed = evaluateStreakTransition(baseMissedRecord, DEFAULT_POLICY_CONFIG);
  assert.equal(evalMissed.record.streakState, 'recovery_available');
  const recoveredToday = recordVerifiedActivity(evalMissed.record, DEFAULT_POLICY_CONFIG, {
    activityType: 'homework',
    count: 1,
  });
  assert.equal(recoveredToday.streakIncremented, true);
  assert.equal(recoveredToday.record.currentStreak, 5);
  assert.equal(recoveredToday.record.streakState, 'active');

  // Offline/API-unavailable completion must increment streak by +1 and persist in cache
  const origFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new Error('offline');
  }) as any;
  const actRes = await recordEngagementActivity(
    { uid: 'cached-stu', role: 'student', streakDays: 4 },
    'student',
    'homework',
    1
  );
  globalThis.fetch = origFetch;
  assert.equal(actRes.success, true);
  assert.equal(actRes.streak.currentStreak, 5);
  assert.equal(resolvePersistedStreakForUser('cached-stu').streakDays, 5);

  // 4. Student Byte Briefing: real homework, today's study, weak subject
  const studentBrief = await buildDailyByteBriefing({
    currentUser: {
      uid: 'stu-real',
      name: 'Aarav',
      email: 'aarav@school.edu',
      role: 'student',
      grade: 'Grade 10',
      section: 'Astra',
    },
    tasks: [
      { id: 't1', title: 'Revise Optics formulas', completed: false, subject: 'Physics' },
    ],
    homeworkList: [
      {
        id: 'hw1',
        classGrade: 'Grade 10',
        classSection: 'Astra',
        subject: 'Mathematics',
        title: 'Quadratic Equations Exercise 4.2',
        content: 'Solve Q1-Q10',
        dueDate: getLocalCalendarYmd(),
        givenBy: 'Prof. Vance',
        createdAt: new Date().toISOString(),
        completedList: [],
      },
    ],
    dueCardsCount: 8,
    realOverrides: {
      assignments: [],
      assessments: [
        {
          id: 'a1',
          title: 'Chemistry Midterm',
          subject: 'Chemistry',
          classGrade: 'Grade 10',
          classSection: 'Astra',
          date: getLocalCalendarYmd(),
          maxScore: 100,
          type: 'Exam',
        } as any,
      ],
      gradebookEntries: [
        {
          id: 'g1',
          assessmentId: 'a1',
          studentId: 'stu-real',
          studentName: 'Aarav',
          subject: 'Chemistry',
          score: 54,
          maxScore: 100,
          percentage: 54,
          letterGrade: 'D',
        },
      ],
      studySessions: [
        {
          id: 's1',
          userId: 'stu-real',
          date: getLocalCalendarYmd(),
          startTime: '17:00',
          endTime: '17:45',
          durationMinutes: 45,
          subject: 'Physics',
          chapterTitle: 'Ray Diagrams',
          sessionType: 'learn_chapter',
          status: 'pending',
          reminderEnabled: true,
        },
      ],
    },
  });
  const studentAllText = studentBrief.lines.map((l) => l.text).join(' | ');
  assert.match(studentAllText, /remaining homework or assignment/i);
  assert.match(studentAllText, /Today's study plan/i);
  assert.match(studentAllText, /Chemistry.*54%/i);
  assert.equal(studentBrief.isClear, false);

  // 5. Teacher Byte Briefing: today's classes, what to teach, where stopped last time
  const todayDayName = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][
    new Date().getDay()
  ];
  const teacherBrief = await buildDailyByteBriefing({
    currentUser: {
      uid: 'tea-1',
      name: 'Prof. Elara Vance',
      email: 'elara@school.edu',
      role: 'teacher',
      subjects: ['Physics'],
      grade: 'Grade 10',
    },
    homeworkList: [
      {
        id: 'hw-tea-1',
        classGrade: 'Grade 10',
        classSection: 'Astra',
        subject: 'Physics',
        title: 'Convex Lens Ray Diagrams Worksheet',
        content: 'Complete diagram 1-4',
        dueDate: getLocalCalendarYmd(),
        givenBy: 'Prof. Elara Vance',
        teacherId: 'tea-1',
        createdAt: new Date().toISOString(),
        completedList: [],
      },
    ],
    realOverrides: {
      timetables: [
        {
          id: 'tt-10',
          schoolId: 'default_school',
          academicYear: '2026-2027',
          grade: 'Grade 10',
          section: 'Astra',
          publishedBy: 'Admin',
          publishedAt: new Date().toISOString(),
          effectiveFrom: '2026-08-01',
          version: 1,
          schedule: [
            {
              day: todayDayName as any,
              periods: [
                {
                  periodNumber: 1,
                  name: 'Period 1',
                  startTime: '09:00',
                  endTime: '09:45',
                  subject: 'Physics',
                  teacherId: 'tea-1',
                  teacherName: 'Prof. Elara Vance',
                  room: 'Lab 2',
                },
              ],
            },
          ],
        },
      ],
      syllabuses: [
        {
          id: 'syl-phys',
          schoolId: 'default_school',
          academicYear: '2026-2027',
          grade: 'Grade 10',
          subject: 'Physics',
          publishedBy: 'HOD',
          publishedAt: new Date().toISOString(),
          version: 1,
          chapters: [
            {
              id: 'ch1',
              chapterNumber: 1,
              title: 'Light Reflection & Refraction',
              topics: ['Spherical Mirrors'],
              examRelevance: 'core',
              status: 'published',
              lastUpdated: new Date().toISOString(),
            },
          ],
        },
      ],
      vaultNotes: [],
    },
  });
  const teacherAllText = teacherBrief.lines.map((l) => l.text).join(' | ');
  assert.match(teacherAllText, /class scheduled today/i);
  assert.match(teacherAllText, /Light Reflection & Refraction/i);
  assert.match(teacherAllText, /Convex Lens Ray Diagrams Worksheet/i);

  // 6. Principal / Super Admin Byte Briefing: overdue + today's school tasks, and Clear Day fallback
  const adminBrief = await buildDailyByteBriefing({
    currentUser: {
      uid: 'adm-1',
      name: 'Principal Vance',
      email: 'admin@school.edu',
      role: 'admin',
    },
    tasks: [
      { id: 't-old', title: 'Sign Term Audit', completed: false, dueDate: twoDaysAgoYmd },
      { id: 't-today', title: 'Staff Briefing', completed: false, dueDate: getLocalCalendarYmd() },
    ],
    realOverrides: {
      pendingApprovals: [{ id: 'u-p1', name: 'New Teacher', role: 'teacher', created_at: twoDaysAgoYmd }],
      calendarEvents: [{ id: 'ev-1', title: 'Science Assembly', date: getLocalCalendarYmd() }],
    },
  });
  const adminText = adminBrief.lines.map((l) => l.text).join(' | ');
  assert.match(adminText, /Overdue items/i);
  assert.match(adminText, /Today's school agenda/i);

  const clearBrief = await buildDailyByteBriefing({
    currentUser: { uid: 'stu-clear', name: 'Clean Student', email: 'c@s.edu', role: 'student' },
    tasks: [],
    homeworkList: [],
    dueCardsCount: 0,
    realOverrides: {
      assignments: [],
      assessments: [],
      gradebookEntries: [],
      studySessions: [],
    },
  });
  assert.equal(clearBrief.isClear, true);
  assert.match(clearBrief.lines[0].text, /day is clear/i);

  // 7. Static guard: zero hardcoded `streakDays: 0` left in App.tsx or supabaseUsers.ts
  const appSrc = fs.readFileSync('src/App.tsx', 'utf8');
  const usersSrc = fs.readFileSync('src/lib/supabaseUsers.ts', 'utf8');
  assert.equal(/streakDays\s*:\s*0\b/.test(appSrc), false, 'App.tsx must not hardcode streakDays: 0');
  assert.equal(/streakDays\s*:\s*0\b/.test(usersSrc), false, 'supabaseUsers.ts must not hardcode streakDays: 0');

  console.log('[Test] ✅ All Daily Welcome, Byte Briefing & Streak tests passed.');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
