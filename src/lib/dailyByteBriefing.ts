/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Daily Welcome & Real-Data Byte Briefing Engine
 * - Persists once-per-day-per-user welcome state in localStorage (YYYY-MM-DD local date)
 * - Builds strictly real, role-specific daily briefings with zero fabricated tasks
 */

import {
  GradebookAssessment,
  GradebookEntry,
  Homework,
  Task,
  UserProfile,
  VaultNote,
} from '../types';
import {
  OfficialClassTimetable,
  OfficialSubjectSyllabus,
  StudySessionItem,
} from '../types/syllabusTimetable';
import {
  fetchAssignments,
  fetchAssessments,
  fetchGradebookEntries,
  isStudentMatchedToCohort,
} from './academicWorkflowService';
import {
  getLocalCalendarYmd,
  getStreakDisplayInfo,
  StreakDisplayInfo,
} from './engagementService';
import { supabase } from './supabase';
import { getVaultNotes } from './supabaseNotes';
import type { EngagementOverview } from '../types';

export interface DailyByteBriefingLine {
  id: string;
  text: string;
  detail?: string;
  badge?: string;
  actionTab?: string;
  actionLabel?: string;
  tone?: 'urgent' | 'warning' | 'info' | 'clear';
}

export interface DailyByteBriefingResult {
  lines: DailyByteBriefingLine[];
  isClear: boolean;
  role: string;
  hasUrgentStreakWarning: boolean;
}

export interface DailyByteRealOverrides {
  assignments?: Array<Homework & { mySubmission?: any }>;
  assessments?: GradebookAssessment[];
  gradebookEntries?: GradebookEntry[];
  studySessions?: StudySessionItem[];
  timetables?: OfficialClassTimetable[];
  syllabuses?: OfficialSubjectSyllabus[];
  vaultNotes?: VaultNote[];
  pendingApprovals?: Array<{ id: string; name?: string; role?: string; created_at?: string }>;
  calendarEvents?: Array<{ id: string; title: string; date?: string; event_date?: string; start_date?: string; type?: string }>;
}

const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

function getDailyWelcomeKey(userId: string, ymd: string): string {
  return `veylentra_daily_welcome_${(userId || 'guest').toLowerCase()}_${ymd}`;
}

export function hasShownDailyWelcomeToday(
  userId?: string,
  ymd: string = getLocalCalendarYmd()
): boolean {
  if (!userId || typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(getDailyWelcomeKey(userId, ymd)) === '1';
  } catch {
    return false;
  }
}

export function markDailyWelcomeShownToday(
  userId?: string,
  ymd: string = getLocalCalendarYmd()
): void {
  if (!userId || typeof window === 'undefined') return;
  try {
    localStorage.setItem(getDailyWelcomeKey(userId, ymd), '1');
  } catch {}
}

export function getGreetingForHour(hour: number = new Date().getHours()): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function formatRoleDisplayLabel(role?: string): string {
  const r = String(role || 'student').toLowerCase();
  if (r === 'admin') return 'Principal';
  if (r === 'super_admin') return 'Super Admin';
  if (r === 'teacher') return 'Teacher';
  if (r === 'coordinator') return 'Coordinator';
  if (r === 'hod') return 'Head of Department';
  if (r === 'parent') return 'Parent';
  return 'Student';
}

function parseYmdFromAnyDate(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const isoMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return getLocalCalendarYmd(parsed);
}

export function isDateOverdueLocal(
  rawDate?: string | null,
  todayYmd: string = getLocalCalendarYmd()
): boolean {
  if (!rawDate) return false;
  const lower = String(rawDate).toLowerCase().trim();
  if (lower.includes('overdue') || lower === 'yesterday') return true;
  if (lower === 'today' || lower === 'tomorrow' || lower.includes('next')) return false;
  const ymd = parseYmdFromAnyDate(rawDate);
  if (!ymd) return false;
  return ymd < todayYmd;
}

export function isDateTodayLocal(
  rawDate?: string | null,
  todayYmd: string = getLocalCalendarYmd()
): boolean {
  if (!rawDate) return false;
  const lower = String(rawDate).toLowerCase().trim();
  if (lower === 'today') return true;
  const ymd = parseYmdFromAnyDate(rawDate);
  return ymd === todayYmd;
}

function normalizeGradeStr(g?: string): string {
  return String(g || '').toLowerCase().replace(/grade|class|\s+/g, '');
}

async function readGlobalDataKey<T>(id: string): Promise<T | null> {
  try {
    const { data, error } = await supabase
      .from('global_data')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error || !data) return null;
    const raw = (data as any).data ?? (data as any).content;
    if (!raw) return null;
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return parsed as T;
  } catch {
    return null;
  }
}

async function readTeacherOrSchoolTimetables(gradeHint?: string): Promise<OfficialClassTimetable[]> {
  try {
    const { data, error } = await supabase
      .from('global_data')
      .select('*')
      .like('id', '__studentos_timetable_%');
    if (!error && Array.isArray(data) && data.length > 0) {
      const results: OfficialClassTimetable[] = [];
      for (const row of data) {
        const raw = (row as any).data ?? (row as any).content;
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (parsed && Array.isArray(parsed.schedule)) {
          results.push(parsed as OfficialClassTimetable);
        }
      }
      if (results.length > 0) return results;
    }
    if (gradeHint) {
      const single = await readGlobalDataKey<OfficialClassTimetable>(
        `__studentos_timetable_default_school_${gradeHint}__`
      );
      if (single && Array.isArray(single.schedule)) return [single];
    }
  } catch {}
  return [];
}

async function readRealStudySessions(userId: string): Promise<StudySessionItem[]> {
  if (!userId) return [];
  const remote = await readGlobalDataKey<StudySessionItem[]>(
    `__studentos_study_sessions_${userId}__`
  );
  if (Array.isArray(remote)) return remote;
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(`s_os_study_sessions_${userId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed as StudySessionItem[];
      }
    } catch {}
  }
  return [];
}

function getLocalTeachingLog(userId: string): Array<{
  className?: string;
  subject?: string;
  topic?: string;
  updatedAt?: string;
}> {
  if (!userId || typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`veylentra_teaching_log_${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function buildDailyByteBriefing(params: {
  currentUser: UserProfile;
  effectiveRole?: string;
  overview?: EngagementOverview | null;
  streakInfo?: StreakDisplayInfo;
  tasks?: Task[];
  homeworkList?: Homework[];
  assessments?: GradebookAssessment[];
  dueCardsCount?: number;
  now?: Date;
  realOverrides?: DailyByteRealOverrides;
}): Promise<DailyByteBriefingResult> {
  const {
    currentUser,
    effectiveRole,
    overview = null,
    tasks = [],
    homeworkList = [],
    assessments = [],
    dueCardsCount = 0,
    now = new Date(),
    realOverrides,
  } = params;

  const role = String(effectiveRole || currentUser?.role || 'student').toLowerCase();
  const uid = currentUser.uid || '';
  const emailLower = (currentUser.email || '').toLowerCase();
  const nameLower = (currentUser.name || '').toLowerCase();
  const todayYmd = getLocalCalendarYmd(now);
  const todayWeekday = WEEKDAY_NAMES[now.getDay()];

  const streakInfo = params.streakInfo || getStreakDisplayInfo(overview, currentUser);
  const lines: DailyByteBriefingLine[] = [];

  if (streakInfo.missedYesterday) {
    lines.push({
      id: 'streak-missed-yesterday',
      text: 'You missed yesterday — complete one task today or the streak ends.',
      detail:
        streakInfo.frozenStreakCount > 0
          ? `Your ${streakInfo.frozenStreakCount}-day streak is paused and waiting for 1 completed task today.`
          : streakInfo.currentStreak > 0
            ? `Your ${streakInfo.currentStreak}-day streak is at risk today.`
            : undefined,
      badge: 'Streak Alert',
      tone: 'warning',
    });
  }

  // =====================================================
  // STUDENT BRIEFING (Real Homework, Study & Weak Subject)
  // =====================================================
  if (role === 'student') {
    let remoteAssignments = realOverrides?.assignments;
    let gradebookEntries = realOverrides?.gradebookEntries;
    let studySessions = realOverrides?.studySessions;
    let resolvedAssessments = realOverrides?.assessments || assessments;

    if (!realOverrides) {
      const [assignRes, gbRes, assessRes, sessRes] = await Promise.all([
        fetchAssignments(currentUser).catch(() => ({ ok: false, data: [] })),
        fetchGradebookEntries(currentUser).catch(() => ({ ok: false, data: [] })),
        resolvedAssessments.length > 0
          ? Promise.resolve({ ok: true, data: resolvedAssessments })
          : fetchAssessments(currentUser).catch(() => ({ ok: false, data: [] })),
        readRealStudySessions(uid),
      ]);
      remoteAssignments = assignRes.ok && Array.isArray(assignRes.data) ? assignRes.data : [];
      gradebookEntries = gbRes.ok && Array.isArray(gbRes.data) ? gbRes.data : [];
      if (assessRes.ok && Array.isArray(assessRes.data)) {
        resolvedAssessments = assessRes.data;
      }
      studySessions = sessRes;
    }

    const hwMap = new Map<string, Homework & { mySubmission?: any }>();
    for (const hw of homeworkList) {
      if (hw?.id) hwMap.set(hw.id, hw);
    }
    for (const a of remoteAssignments || []) {
      if (a?.id) {
        const existing = hwMap.get(a.id);
        hwMap.set(a.id, existing ? { ...existing, ...a } : a);
      }
    }

    const pendingHomeworks = Array.from(hwMap.values()).filter((hw) => {
      if (hw.status === 'archived' || hw.status === 'draft') return false;
      const matchesCohort = isStudentMatchedToCohort(
        currentUser.grade,
        currentUser.section,
        hw.classGrade,
        hw.classSection
      );
      if (!matchesCohort) return false;
      const completed = Array.isArray(hw.completedList) &&
        hw.completedList.some((c) => {
          const lc = String(c).toLowerCase();
          return (uid && lc === uid.toLowerCase()) || (emailLower && lc === emailLower);
        });
      const subStatus = hw.mySubmission?.status;
      const submitted =
        subStatus === 'submitted' ||
        subStatus === 'late' ||
        subStatus === 'under_evaluation' ||
        subStatus === 'evaluated';
      return !completed && !submitted;
    });

    if (pendingHomeworks.length > 0) {
      const sortedHw = [...pendingHomeworks].sort((a, b) =>
        String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999'))
      );
      const previewList = sortedHw
        .slice(0, 3)
        .map((h) => `${h.subject}: ${h.title}${h.dueDate ? ` (due ${h.dueDate})` : ''}`)
        .join(' · ');
      lines.push({
        id: 'student-homework',
        text: `You have ${pendingHomeworks.length} remaining homework or assignment${pendingHomeworks.length === 1 ? '' : 's'} to finish.`,
        detail: previewList,
        badge: 'Homework & Assignments',
        actionTab: 'assignment_center',
        actionLabel: 'Open Assignments',
        tone: sortedHw.some((h) => isDateOverdueLocal(h.dueDate, todayYmd)) ? 'urgent' : 'info',
      });
    }

    // Today's study (open tasks + today's/active sessions + due flashcards)
    const openTasks = tasks.filter((t) => !t.completed);
    const todaysOrActiveSessions = (studySessions || []).filter((s) => {
      const isPending = s.status === 'pending' || s.status === 'in_progress' || s.status === 'starting_soon';
      if (!isPending) return false;
      return !s.date || s.date === todayYmd;
    });

    const studyParts: string[] = [];
    if (todaysOrActiveSessions.length > 0) {
      const firstSess = todaysOrActiveSessions[0];
      studyParts.push(
        `${todaysOrActiveSessions.length} study session${todaysOrActiveSessions.length === 1 ? '' : 's'} (${firstSess.subject}${firstSess.chapterTitle ? ` · ${firstSess.chapterTitle}` : ''})`
      );
    }
    if (openTasks.length > 0) {
      const topTask = openTasks[0];
      studyParts.push(`${openTasks.length} open task${openTasks.length === 1 ? '' : 's'} (top: "${topTask.title}")`);
    }
    if (dueCardsCount > 0) {
      studyParts.push(`${dueCardsCount} due flashcard${dueCardsCount === 1 ? '' : 's'}`);
    }

    if (studyParts.length > 0) {
      lines.push({
        id: 'student-today-study',
        text: `Today's study plan: ${studyParts.join(', ')}.`,
        detail:
          openTasks.length > 1
            ? `Next tasks: ${openTasks.slice(0, 2).map((t) => t.title).join(' · ')}`
            : undefined,
        badge: "Today's Study",
        actionTab: todaysOrActiveSessions.length > 0 || openTasks.length > 0 ? 'study_hub' : 'flashcards',
        actionLabel: 'Open Study Hub',
        tone: 'info',
      });
    }

    // Weak subject from real gradebook entries
    const myEntries = (gradebookEntries || []).filter((entry) => {
      const sId = String(entry.studentId || '').toLowerCase();
      const sName = String(entry.studentName || '').toLowerCase();
      if (!sId && !sName) return true;
      return (
        (uid && sId === uid.toLowerCase()) ||
        (emailLower && sId === emailLower) ||
        (nameLower && sName === nameLower)
      );
    });

    const subjectStats = new Map<string, { sumPct: number; count: number }>();
    for (const entry of myEntries) {
      const pct =
        typeof entry.percentage === 'number' && Number.isFinite(entry.percentage)
          ? entry.percentage
          : entry.maxScore > 0
            ? (Number(entry.score || 0) / entry.maxScore) * 100
            : NaN;
      if (!Number.isFinite(pct)) continue;
      const assess = resolvedAssessments.find((a) => a.id === entry.assessmentId);
      const subject = (entry.subject || assess?.subject || '').trim();
      if (!subject) continue;
      const prev = subjectStats.get(subject) || { sumPct: 0, count: 0 };
      subjectStats.set(subject, { sumPct: prev.sumPct + pct, count: prev.count + 1 });
    }

    let weakestSubject: { subject: string; avg: number; count: number } | null = null;
    for (const [subject, stat] of subjectStats.entries()) {
      const avg = Math.round(stat.sumPct / stat.count);
      if (!weakestSubject || avg < weakestSubject.avg) {
        weakestSubject = { subject, avg, count: stat.count };
      }
    }

    if (weakestSubject && weakestSubject.avg < 80) {
      lines.push({
        id: 'student-weak-subject',
        text: `Focus area: ${weakestSubject.subject} is currently your lowest subject at ${weakestSubject.avg}%.`,
        detail: `Based on ${weakestSubject.count} graded assessment${weakestSubject.count === 1 ? '' : 's'}. Spend 15 minutes reviewing ${weakestSubject.subject} today.`,
        badge: 'Weak Subject',
        actionTab: 'gradebook',
        actionLabel: 'Check Grades',
        tone: weakestSubject.avg < 60 ? 'urgent' : 'warning',
      });
    }
  }

  // =====================================================
  // TEACHER / COORDINATOR / HOD BRIEFING
  // =====================================================
  else if (role === 'teacher' || role === 'coordinator' || role === 'hod') {
    const timetables = realOverrides?.timetables || (await readTeacherOrSchoolTimetables(currentUser.grade));
    const syllabuses =
      realOverrides?.syllabuses ||
      (await readGlobalDataKey<OfficialSubjectSyllabus[]>('__studentos_syllabus_default_school__')) ||
      [];
    const vaultNotes = realOverrides?.vaultNotes || (uid ? await getVaultNotes(uid).catch(() => []) : []);

    const teacherSubjectsLower = new Set(
      [...(currentUser.subjects || []), currentUser.specialtySubject]
        .filter((s): s is string => Boolean(s && s.trim()))
        .map((s) => s.toLowerCase())
    );

    interface ClassTodayItem {
      grade: string;
      subject: string;
      time: string;
      room?: string;
    }
    const classesToday: ClassTodayItem[] = [];

    for (const tt of timetables) {
      const dayEntry = (tt.schedule || []).find(
        (d) => d.day.toLowerCase() === todayWeekday.toLowerCase()
      );
      if (!dayEntry) continue;
      for (const p of dayEntry.periods || []) {
        if (p.isBreak || !p.subject) continue;
        const pTeacherId = (p.teacherId || '').toLowerCase();
        const pTeacherName = (p.teacherName || '').toLowerCase();
        const pSubj = p.subject.toLowerCase();
        const matchesTeacher =
          (uid && pTeacherId === uid.toLowerCase()) ||
          (nameLower && pTeacherName && (pTeacherName.includes(nameLower) || nameLower.includes(pTeacherName))) ||
          teacherSubjectsLower.has(pSubj);
        if (matchesTeacher) {
          classesToday.push({
            grade: tt.section ? `${tt.grade} ${tt.section}` : tt.grade,
            subject: p.subject,
            time: `${p.startTime}–${p.endTime}`,
            room: p.room,
          });
        }
      }
    }

    // Fallback/supplement from personal schedule items stored on teacher profile for today's weekday
    const profileSchedules = (currentUser.raw_data?.schedules || []) as Array<{
      id?: string;
      day?: string;
      time?: string;
      subject?: string;
      room?: string;
    }>;
    for (const s of profileSchedules) {
      if (s.day && s.day.toLowerCase() === todayWeekday.toLowerCase() && s.subject) {
        const dup = classesToday.some(
          (c) => c.subject.toLowerCase() === s.subject!.toLowerCase() && c.time === (s.time || '')
        );
        if (!dup) {
          classesToday.push({
            grade: currentUser.grade || 'Assigned Class',
            subject: s.subject,
            time: s.time || 'Scheduled today',
            room: s.room,
          });
        }
      }
    }

    if (classesToday.length > 0) {
      const classSummary = classesToday
        .slice(0, 3)
        .map((c) => `${c.subject} (${c.grade}, ${c.time})`)
        .join(' · ');
      lines.push({
        id: 'teacher-classes-today',
        text: `You have ${classesToday.length} class${classesToday.length === 1 ? '' : 'es'} scheduled today (${todayWeekday}).`,
        detail: classSummary,
        badge: "Today's Classes",
        actionTab: 'timetable_viewer',
        actionLabel: 'View Timetable',
        tone: 'info',
      });
    }

    // What to teach + where stopped last time
    const relevantSyllabuses = syllabuses.filter((syl) => {
      if (teacherSubjectsLower.size === 0) return true;
      return teacherSubjectsLower.has(syl.subject.toLowerCase());
    });

    const teachTargets: string[] = [];
    for (const syl of relevantSyllabuses) {
      const publishedChapters = (syl.chapters || []).filter((c) => c.status === 'published');
      const targetChapter = publishedChapters[0];
      if (targetChapter) {
        teachTargets.push(`${syl.subject} (${syl.grade}): Ch.${targetChapter.chapterNumber} ${targetChapter.title}`);
      }
    }
    const openTeacherTasks = tasks.filter((t) => !t.completed);
    if (teachTargets.length > 0 || openTeacherTasks.length > 0) {
      const summary =
        teachTargets.length > 0
          ? teachTargets.slice(0, 2).join(' · ')
          : openTeacherTasks.slice(0, 2).map((t) => t.title).join(' · ');
      lines.push({
        id: 'teacher-what-to-teach',
        text:
          teachTargets.length > 0
            ? `Curriculum focus to teach today: ${summary}.`
            : `You have ${openTeacherTasks.length} teaching task${openTeacherTasks.length === 1 ? '' : 's'} queued today.`,
        detail:
          teachTargets.length > 0 && openTeacherTasks.length > 0
            ? `Pending prep: ${openTeacherTasks[0].title}`
            : undefined,
        badge: 'What To Teach',
        actionTab: 'study_hub',
        actionLabel: 'Open Curriculum',
        tone: 'info',
      });
    }

    // Where they stopped last time in that class
    const teachingLogs = getLocalTeachingLog(uid);
    const teacherHomeworks = homeworkList
      .filter((h) => {
        const gBy = (h.givenBy || '').toLowerCase();
        const tId = (h.teacherId || '').toLowerCase();
        return (uid && tId === uid.toLowerCase()) || (nameLower && gBy.includes(nameLower));
      })
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

    const lastUpdatedChapter = relevantSyllabuses
      .flatMap((syl) =>
        (syl.chapters || []).map((ch) => ({
          subject: syl.subject,
          grade: syl.grade,
          title: ch.title,
          lastUpdated: ch.lastUpdated,
        }))
      )
      .sort((a, b) => String(b.lastUpdated || '').localeCompare(String(a.lastUpdated || '')))[0];

    let stoppedWhereText: string | null = null;
    if (teachingLogs.length > 0) {
      const latest = teachingLogs[0];
      stoppedWhereText = `Last class checkpoint (${latest.subject || 'Class'}): "${latest.topic}"${latest.className ? ` in ${latest.className}` : ''}.`;
    } else if (teacherHomeworks.length > 0) {
      const latestHw = teacherHomeworks[0];
      stoppedWhereText = `Last topic assigned in ${latestHw.classGrade} ${latestHw.subject}: "${latestHw.title}".`;
    } else if (vaultNotes.length > 0) {
      const latestNote = vaultNotes[0];
      stoppedWhereText = `Latest lecture note (${latestNote.subject || 'General'}): "${latestNote.title}".`;
    } else if (lastUpdatedChapter) {
      stoppedWhereText = `Last updated syllabus chapter: ${lastUpdatedChapter.subject} (${lastUpdatedChapter.grade}) — "${lastUpdatedChapter.title}".`;
    }

    if (stoppedWhereText) {
      lines.push({
        id: 'teacher-last-stopped',
        text: stoppedWhereText,
        badge: 'Last Checkpoint',
        actionTab: 'materials',
        actionLabel: 'Open Notes',
        tone: 'info',
      });
    }
  }

  // =====================================================
  // PRINCIPAL (ADMIN) & SUPER ADMIN BRIEFING
  // =====================================================
  else if (role === 'admin' || role === 'super_admin') {
    let pendingApprovals = realOverrides?.pendingApprovals;
    let calendarEvents = realOverrides?.calendarEvents;

    if (!realOverrides) {
      const [approvalsRes, eventsRes] = await Promise.all([
        supabase
          .from('user_profiles')
          .select('id, name, full_name, role, account_status, created_at')
          .like('account_status', 'pending%')
          .limit(20)
          .then(async (r) => {
            if (!r.error && Array.isArray(r.data) && r.data.length > 0) return r.data;
            const fallback = await supabase
              .from('users')
              .select('id, name, full_name, role, account_status, created_at')
              .like('account_status', 'pending%')
              .limit(20);
            return fallback.data || [];
          })
          .catch(() => []),
        supabase
          .from('calendar_events')
          .select('id, title, date, event_date, start_date, type')
          .limit(30)
          .then((r) => r.data || [])
          .catch(() => []),
      ]);
      pendingApprovals = (approvalsRes as any[]).map((u) => ({
        id: u.id,
        name: u.name || u.full_name || 'Applicant',
        role: u.role,
        created_at: u.created_at,
      }));
      let resolvedEvents = (eventsRes as any[]) || [];
      if (resolvedEvents.length === 0 && typeof window !== 'undefined') {
        try {
          const localRaw = localStorage.getItem('s_os_calendar_events');
          if (localRaw) {
            const parsed = JSON.parse(localRaw);
            if (Array.isArray(parsed)) resolvedEvents = parsed;
          }
        } catch {}
      }
      calendarEvents = resolvedEvents;
    }

    const overdueTasks = tasks.filter((t) => !t.completed && isDateOverdueLocal(t.dueDate, todayYmd));
    const overdueHomeworks = homeworkList.filter(
      (h) =>
        h.status !== 'archived' &&
        isDateOverdueLocal(h.dueDate, todayYmd) &&
        (!h.completedList || h.completedList.length === 0)
    );
    const oldPendingApprovals = (pendingApprovals || []).filter((p) =>
      p.created_at ? isDateOverdueLocal(p.created_at, todayYmd) : false
    );

    const overdueCount = overdueTasks.length + oldPendingApprovals.length + overdueHomeworks.length;
    if (overdueCount > 0) {
      const parts: string[] = [];
      if (overdueTasks.length > 0) {
        parts.push(`${overdueTasks.length} overdue admin task${overdueTasks.length === 1 ? '' : 's'} ("${overdueTasks[0].title}")`);
      }
      if (oldPendingApprovals.length > 0) {
        parts.push(`${oldPendingApprovals.length} overdue account approval${oldPendingApprovals.length === 1 ? '' : 's'}`);
      }
      if (overdueHomeworks.length > 0) {
        parts.push(`${overdueHomeworks.length} past-due assignment${overdueHomeworks.length === 1 ? '' : 's'} with 0 completions`);
      }
      lines.push({
        id: 'admin-overdue',
        text: `Overdue items needing review: ${parts.join(' · ')}.`,
        badge: 'Overdue',
        actionTab: 'admin',
        actionLabel: 'Open Admin Center',
        tone: 'urgent',
      });
    }

    const openTasks = tasks.filter((t) => !t.completed && !isDateOverdueLocal(t.dueDate, todayYmd));
    const todaysEvents = (calendarEvents || []).filter((ev) => {
      const d = ev.date || ev.event_date || ev.start_date;
      return isDateTodayLocal(d, todayYmd);
    });
    const freshApprovals = (pendingApprovals || []).filter(
      (p) => !p.created_at || !isDateOverdueLocal(p.created_at, todayYmd)
    );

    if (openTasks.length > 0 || freshApprovals.length > 0 || todaysEvents.length > 0) {
      const todayParts: string[] = [];
      if (openTasks.length > 0) {
        todayParts.push(`${openTasks.length} school task${openTasks.length === 1 ? '' : 's'} (${openTasks[0].title})`);
      }
      if (freshApprovals.length > 0) {
        todayParts.push(`${freshApprovals.length} pending approval${freshApprovals.length === 1 ? '' : 's'}`);
      }
      if (todaysEvents.length > 0) {
        todayParts.push(`${todaysEvents.length} school calendar event${todaysEvents.length === 1 ? '' : 's'} (${todaysEvents[0].title})`);
      }
      lines.push({
        id: 'admin-today-tasks',
        text: `Today's school agenda: ${todayParts.join(' · ')}.`,
        badge: "Today's School Tasks",
        actionTab: 'admin',
        actionLabel: 'Manage Operations',
        tone: 'info',
      });
    }
  }

  // =====================================================
  // OTHER ROLES (e.g. parent) — fallback real tasks only
  // =====================================================
  else {
    const openTasks = tasks.filter((t) => !t.completed);
    if (openTasks.length > 0) {
      lines.push({
        id: 'other-open-tasks',
        text: `You have ${openTasks.length} pending reminder${openTasks.length === 1 ? '' : 's'} today: "${openTasks[0].title}".`,
        badge: 'Today',
        actionTab: 'dashboard',
        tone: 'info',
      });
    }
  }

  const nonWarningLines = lines.filter((l) => l.id !== 'streak-missed-yesterday');
  const isClear = nonWarningLines.length === 0;

  if (isClear) {
    lines.push({
      id: 'day-clear',
      text: 'Your day is clear — no overdue items or pending deadlines right now.',
      detail: 'Enjoy your day, or jump into a quick practice whenever you want.',
      badge: 'All Clear',
      tone: 'clear',
    });
  }

  return {
    lines,
    isClear,
    role,
    hasUrgentStreakWarning: streakInfo.missedYesterday,
  };
}
