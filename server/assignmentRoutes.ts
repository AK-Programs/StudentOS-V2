import express from 'express';
import {
  generateAICompletionWithTelemetry,
  classifyTaskComplexity,
  isVisionCapableModel,
} from './aiClient';
import { resolveVerifiedOrionActor, SupabaseCfg, VerifiedOrionActor } from './orionService';
import { supabaseFetchWithAnonRetry } from './supabaseKeyManager';

async function readSupabaseErr(resp: Response, fallback: string): Promise<string> {
  const txt = await resp.text().catch(() => '');
  if (!txt) return fallback;
  try {
    const parsed = JSON.parse(txt);
    if (parsed?.message) return String(parsed.message);
    if (parsed?.error) return String(parsed.error);
  } catch {}
  return txt;
}

const STAFF_ROLES = new Set([
  'teacher',
  'faculty',
  'head_teacher',
  'coordinator',
  'hod',
  'admin',
  'super_admin',
]);

function normToken(v?: string | null): string {
  return String(v || '')
    .toLowerCase()
    .replace(/^(grade|class|sec|section)\s+/i, '')
    .trim();
}

function isStaffActor(actor: VerifiedOrionActor): boolean {
  return STAFF_ROLES.has(actor.role.toLowerCase().trim());
}

function sameSchool(a?: string | null, b?: string | null): boolean {
  const sa = String(a || '').trim();
  const sb = String(b || '').trim();
  if (!sa || !sb || sa === 'default_school' || sb === 'default_school') return true;
  return sa === sb;
}

export function canActorViewGroupProject(project: any, actor: VerifiedOrionActor): boolean {
  const role = actor.role.toLowerCase().trim();
  if (role === 'parent' || role === 'guardian') return false;
  if (!sameSchool(project?.school_id, actor.schoolId)) return false;

  const members: string[] = Array.isArray(project?.member_uids) ? project.member_uids.map(String) : [];
  if (project?.created_by === actor.userId || members.includes(actor.userId)) return true;
  if (isStaffActor(actor)) return true;

  const vis = String(project?.visibility || 'private').toLowerCase().trim();
  if (vis === 'private') return false;

  const actorGrade = normToken(actor.grade);
  const actorSection = normToken(actor.section);

  if (vis === 'public') {
    const pGrade = normToken(project?.grade);
    const pSection = normToken(project?.section);
    const gradeOk = !pGrade || pGrade === 'all' || pGrade === 'all grades' || !actorGrade || pGrade === actorGrade;
    const secOk = !pSection || pSection === 'all' || pSection === 'all sections' || !actorSection || pSection === actorSection;
    return gradeOk && secOk;
  }

  if (vis === 'targeted') {
    const targetUsers: string[] = Array.isArray(project?.target_user_uids) ? project.target_user_uids.map(String) : [];
    if (targetUsers.includes(actor.userId)) return true;

    const targetGrades: string[] = Array.isArray(project?.target_grades) ? project.target_grades.map((g: any) => normToken(g)) : [];
    const targetSections: string[] = Array.isArray(project?.target_sections) ? project.target_sections.map((s: any) => normToken(s)) : [];
    const gradeOk = targetGrades.length === 0 || (actorGrade && targetGrades.includes(actorGrade));
    const secOk = targetSections.length === 0 || (actorSection && targetSections.includes(actorSection));
    return (targetGrades.length > 0 || targetSections.length > 0) && gradeOk && secOk;
  }

  return false;
}

async function fetchUserProfilesMap(cfg: SupabaseCfg, uids?: string[]): Promise<Map<string, any>> {
  const map = new Map<string, any>();
  const url = `${cfg.url}/rest/v1/user_profiles?select=id,uid,name,email,role,grade,section,school_id&limit=500`;
  const resp = await supabaseFetchWithAnonRetry(url, {
    headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` },
  }).catch(() => null);
  if (!resp || !resp.ok) return map;
  const rows: any[] = await resp.json().catch(() => []);
  if (!Array.isArray(rows)) return map;

  for (const r of rows) {
    const idKey = String(r.uid || r.id || '').trim();
    if (!idKey) continue;
    if (uids && !uids.includes(idKey) && !uids.includes(String(r.id || ''))) continue;
    const item = {
      uid: idKey,
      name: String(r.name || r.email || 'Campus Member'),
      email: String(r.email || ''),
      role: String(r.role || 'student').toLowerCase(),
      grade: String(r.grade || ''),
      section: String(r.section || ''),
      schoolId: String(r.school_id || 'default_school'),
    };
    map.set(idKey, item);
    if (r.id) map.set(String(r.id), item);
  }
  return map;
}

function hydrateGroupProjectMembers(project: any, profilesMap: Map<string, any>) {
  const memberUids: string[] = Array.from(
    new Set(
      (Array.isArray(project?.member_uids) ? project.member_uids : [])
        .map((x: any) => String(x || '').trim())
        .filter(Boolean)
    )
  );
  const members = memberUids.map((uid) => {
    const p = profilesMap.get(uid);
    return p || {
      uid,
      name: uid === project?.created_by ? 'Project Creator' : `Member (${uid.slice(0, 8)})`,
      email: '',
      role: 'student',
      grade: project?.grade || '',
      section: project?.section || '',
    };
  });
  return {
    ...project,
    member_uids: memberUids,
    members,
    creatorProfile: profilesMap.get(String(project?.created_by || '')) || null,
  };
}

export function registerAssignmentRoutes(
  app: express.Express,
  getSupabaseServerConfig: () => SupabaseCfg
): void {
  // =========================================================================
  // 4.1 GROUP PROJECTS (Visibility Modes, Member Picker, Real Membership)
  // =========================================================================

  // Eligible students / members directory scoped to actor's school & permissions
  app.get('/api/assignments/eligible-students', async (req, res) => {
    const cfg = getSupabaseServerConfig();
    const actorResult = await resolveVerifiedOrionActor(req, cfg);
    if ('error' in actorResult) return res.status(actorResult.status).json({ success: false, error: actorResult.error });
    const actor = actorResult.actor;
    if (actor.role === 'parent' || actor.role === 'guardian') {
      return res.status(403).json({ success: false, error: 'Parent accounts cannot browse school student rosters.' });
    }

    const search = String(req.query.q || '').toLowerCase().trim();
    const gradeFilter = normToken(String(req.query.grade || ''));
    const sectionFilter = normToken(String(req.query.section || ''));

    try {
      const profilesMap = await fetchUserProfilesMap(cfg);
      const unique = new Map<string, any>();
      profilesMap.forEach((p) => {
        if (!sameSchool(p.schoolId, actor.schoolId)) return;
        if (p.role === 'parent' || p.role === 'guardian') return;
        // Students can pick fellow students in same school (filtered by grade/section if supplied); staff see all students & faculty
        if (!isStaffActor(actor) && p.role !== 'student') return;
        if (gradeFilter && gradeFilter !== 'all' && normToken(p.grade) !== gradeFilter) return;
        if (sectionFilter && sectionFilter !== 'all' && normToken(p.section) !== sectionFilter) return;
        if (
          search &&
          !p.name.toLowerCase().includes(search) &&
          !p.email.toLowerCase().includes(search) &&
          !p.grade.toLowerCase().includes(search)
        ) {
          return;
        }
        unique.set(p.uid, p);
      });

      return res.json({
        success: true,
        students: Array.from(unique.values()).slice(0, 120),
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to load eligible students.' });
    }
  });

  app.get('/api/assignments/group-projects', async (req, res) => {
    const cfg = getSupabaseServerConfig();
    const actorResult = await resolveVerifiedOrionActor(req, cfg);
    if ('error' in actorResult) return res.status(actorResult.status).json({ success: false, error: actorResult.error });
    const actor = actorResult.actor;
    if (actor.role === 'parent' || actor.role === 'guardian') {
      return res.status(403).json({ success: false, error: 'Group Projects are not available to Parent/Guardian accounts.' });
    }

    try {
      const [projRes, profilesMap] = await Promise.all([
        supabaseFetchWithAnonRetry(`${cfg.url}/rest/v1/assignment_group_projects?select=*&order=created_at.desc&limit=150`, {
          headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` },
        }),
        fetchUserProfilesMap(cfg),
      ]);
      if (!projRes.ok) {
        const txt = await readSupabaseErr(projRes, 'Failed to load group projects.');
        return res.status(projRes.status).json({ success: false, error: txt });
      }
      const rows: any[] = await projRes.json().catch(() => []);
      const visible = (Array.isArray(rows) ? rows : [])
        .filter((p) => canActorViewGroupProject(p, actor))
        .map((p) => hydrateGroupProjectMembers(p, profilesMap));

      return res.json({ success: true, projects: visible });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to fetch group projects.' });
    }
  });

  app.post('/api/assignments/group-projects', async (req, res) => {
    const cfg = getSupabaseServerConfig();
    const actorResult = await resolveVerifiedOrionActor(req, cfg);
    if ('error' in actorResult) return res.status(actorResult.status).json({ success: false, error: actorResult.error });
    const actor = actorResult.actor;
    if (actor.role === 'parent' || actor.role === 'guardian') {
      return res.status(403).json({ success: false, error: 'Parent accounts cannot create group projects.' });
    }

    const {
      title = '',
      subject = 'General',
      grade = actor.grade || 'Grade 10',
      section = actor.section || 'All Sections',
      brief = '',
      dueDate = null,
      visibility = 'private',
      targetGrades = [],
      targetSections = [],
      targetUserUids = [],
      memberUids = [],
      milestones = [],
    } = req.body || {};

    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) return res.status(400).json({ success: false, error: 'Project title is required.' });

    const normVis = ['private', 'public', 'targeted'].includes(String(visibility).toLowerCase())
      ? String(visibility).toLowerCase()
      : 'private';

    const cleanMembers = Array.from(
      new Set([
        actor.userId,
        ...(Array.isArray(memberUids) ? memberUids.map((m) => String(m || '').trim()).filter(Boolean) : []),
      ])
    );

    const inviteCode = `VEY-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

    try {
      const payload = {
        title: cleanTitle,
        subject: String(subject || 'General').trim(),
        grade: String(grade || actor.grade || 'Grade 10').trim(),
        section: String(section || actor.section || 'All Sections').trim(),
        school_id: actor.schoolId || 'default_school',
        brief: String(brief || '').trim(),
        due_date: dueDate ? String(dueDate) : null,
        created_by: actor.userId,
        visibility: normVis,
        target_grades: Array.isArray(targetGrades) ? targetGrades : [],
        target_sections: Array.isArray(targetSections) ? targetSections : [],
        target_user_uids: Array.isArray(targetUserUids) ? targetUserUids : [],
        member_uids: cleanMembers,
        invite_code: inviteCode,
        milestones: Array.isArray(milestones) ? milestones : [],
        status: 'open',
      };

      const ins = await supabaseFetchWithAnonRetry(`${cfg.url}/rest/v1/assignment_group_projects`, {
        method: 'POST',
        headers: {
          apikey: cfg.key,
          Authorization: `Bearer ${cfg.key}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        },
        body: JSON.stringify(payload),
      });
      if (!ins.ok) {
        const errText = await readSupabaseErr(ins, 'Failed to create group project.');
        return res.status(ins.status).json({ success: false, error: errText });
      }
      const rows: any[] = await ins.json().catch(() => []);
      const created = Array.isArray(rows) && rows[0] ? rows[0] : payload;
      const profilesMap = await fetchUserProfilesMap(cfg, created.member_uids);
      return res.status(201).json({ success: true, project: hydrateGroupProjectMembers(created, profilesMap) });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Group project creation failed.' });
    }
  });

  app.post('/api/assignments/group-projects/join', async (req, res) => {
    const cfg = getSupabaseServerConfig();
    const actorResult = await resolveVerifiedOrionActor(req, cfg);
    if ('error' in actorResult) return res.status(actorResult.status).json({ success: false, error: actorResult.error });
    const actor = actorResult.actor;
    if (actor.role === 'parent' || actor.role === 'guardian') {
      return res.status(403).json({ success: false, error: 'Parent accounts cannot join group projects.' });
    }

    const code = String(req.body?.inviteCode || '').trim().toUpperCase();
    if (!code) return res.status(400).json({ success: false, error: 'Invite code is required.' });

    try {
      const lookup = await supabaseFetchWithAnonRetry(
        `${cfg.url}/rest/v1/assignment_group_projects?invite_code=eq.${encodeURIComponent(code)}&select=*&limit=1`,
        { headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` } }
      );
      if (!lookup.ok) {
        const errText = await readSupabaseErr(lookup, 'Failed to verify invite code.');
        return res.status(lookup.status).json({ success: false, error: errText });
      }
      const rows: any[] = await lookup.json().catch(() => []);
      const proj = Array.isArray(rows) ? rows[0] : null;
      if (!proj) return res.status(404).json({ success: false, error: 'Invalid project invite code.' });
      if (!sameSchool(proj.school_id, actor.schoolId)) {
        return res.status(403).json({ success: false, error: 'Cannot join a group project from another school.' });
      }

      const existingMembers: string[] = Array.isArray(proj.member_uids) ? proj.member_uids.map(String) : [];
      if (existingMembers.includes(actor.userId)) {
        const profilesMap = await fetchUserProfilesMap(cfg, existingMembers);
        return res.json({ success: true, alreadyMember: true, project: hydrateGroupProjectMembers(proj, profilesMap) });
      }

      const nextMembers = Array.from(new Set([...existingMembers, actor.userId]));
      const upd = await supabaseFetchWithAnonRetry(`${cfg.url}/rest/v1/assignment_group_projects?id=eq.${encodeURIComponent(proj.id)}`, {
        method: 'PATCH',
        headers: {
          apikey: cfg.key,
          Authorization: `Bearer ${cfg.key}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        },
        body: JSON.stringify({ member_uids: nextMembers, updated_at: new Date().toISOString() }),
      });
      if (!upd.ok) {
        const errText = await readSupabaseErr(upd, 'Could not update project membership.');
        return res.status(upd.status).json({ success: false, error: errText });
      }
      const updRows: any[] = await upd.json().catch(() => []);
      const updated = Array.isArray(updRows) && updRows[0] ? updRows[0] : { ...proj, member_uids: nextMembers };
      const profilesMap = await fetchUserProfilesMap(cfg, nextMembers);
      return res.json({ success: true, alreadyMember: false, project: hydrateGroupProjectMembers(updated, profilesMap) });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to join group project.' });
    }
  });

  app.post('/api/assignments/group-projects/:id/members', async (req, res) => {
    const cfg = getSupabaseServerConfig();
    const actorResult = await resolveVerifiedOrionActor(req, cfg);
    if ('error' in actorResult) return res.status(actorResult.status).json({ success: false, error: actorResult.error });
    const actor = actorResult.actor;
    const projectId = String(req.params.id || '').trim();
    const targetMemberUid = String(req.body?.memberUid || '').trim();
    if (!projectId || !targetMemberUid) {
      return res.status(400).json({ success: false, error: 'Project ID and memberUid are required.' });
    }

    try {
      const lookup = await supabaseFetchWithAnonRetry(`${cfg.url}/rest/v1/assignment_group_projects?id=eq.${encodeURIComponent(projectId)}&select=*&limit=1`, {
        headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` },
      });
      if (!lookup.ok) {
        const errText = await readSupabaseErr(lookup, 'Failed to look up group project.');
        return res.status(lookup.status).json({ success: false, error: errText });
      }
      const rows: any[] = await lookup.json().catch(() => []);
      const proj = Array.isArray(rows) ? rows[0] : null;
      if (!proj) return res.status(404).json({ success: false, error: 'Group project not found.' });

      if (proj.created_by !== actor.userId && !isStaffActor(actor)) {
        return res.status(403).json({ success: false, error: 'Only the project owner or authorized faculty/admin can add members.' });
      }
      if (!sameSchool(proj.school_id, actor.schoolId)) {
        return res.status(403).json({ success: false, error: 'Cross-school membership modification is forbidden.' });
      }

      const profilesMap = await fetchUserProfilesMap(cfg);
      const targetProf = profilesMap.get(targetMemberUid);
      if (targetProf && (targetProf.role === 'parent' || targetProf.role === 'guardian')) {
        return res.status(403).json({ success: false, error: 'Parent/Guardian accounts cannot be added to group projects.' });
      }
      if (targetProf && !sameSchool(targetProf.schoolId, proj.school_id)) {
        return res.status(403).json({ success: false, error: 'Cannot add a student from outside this school.' });
      }

      const currentMembers: string[] = Array.isArray(proj.member_uids) ? proj.member_uids.map(String) : [];
      if (currentMembers.includes(targetMemberUid)) {
        return res.json({ success: true, alreadyMember: true, project: hydrateGroupProjectMembers(proj, profilesMap) });
      }
      const nextMembers = [...currentMembers, targetMemberUid];

      const upd = await supabaseFetchWithAnonRetry(`${cfg.url}/rest/v1/assignment_group_projects?id=eq.${encodeURIComponent(projectId)}`, {
        method: 'PATCH',
        headers: {
          apikey: cfg.key,
          Authorization: `Bearer ${cfg.key}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        },
        body: JSON.stringify({ member_uids: nextMembers, updated_at: new Date().toISOString() }),
      });
      if (!upd.ok) {
        const errText = await readSupabaseErr(upd, 'Failed to add member to group project.');
        return res.status(upd.status).json({ success: false, error: errText });
      }
      const updRows: any[] = await upd.json().catch(() => []);
      const updated = Array.isArray(updRows) && updRows[0] ? updRows[0] : { ...proj, member_uids: nextMembers };
      return res.json({ success: true, project: hydrateGroupProjectMembers(updated, profilesMap) });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to add project member.' });
    }
  });

  app.delete('/api/assignments/group-projects/:id/members/:memberUid', async (req, res) => {
    const cfg = getSupabaseServerConfig();
    const actorResult = await resolveVerifiedOrionActor(req, cfg);
    if ('error' in actorResult) return res.status(actorResult.status).json({ success: false, error: actorResult.error });
    const actor = actorResult.actor;
    const projectId = String(req.params.id || '').trim();
    const targetMemberUid = String(req.params.memberUid || '').trim();

    try {
      const lookup = await supabaseFetchWithAnonRetry(`${cfg.url}/rest/v1/assignment_group_projects?id=eq.${encodeURIComponent(projectId)}&select=*&limit=1`, {
        headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` },
      });
      if (!lookup.ok) {
        const errText = await readSupabaseErr(lookup, 'Failed to look up group project.');
        return res.status(lookup.status).json({ success: false, error: errText });
      }
      const rows: any[] = await lookup.json().catch(() => []);
      const proj = Array.isArray(rows) ? rows[0] : null;
      if (!proj) return res.status(404).json({ success: false, error: 'Group project not found.' });

      if (proj.created_by !== actor.userId && targetMemberUid !== actor.userId && !isStaffActor(actor)) {
        return res.status(403).json({ success: false, error: 'Only the project owner, staff, or the member themselves can remove this member.' });
      }
      if (targetMemberUid === proj.created_by && !isStaffActor(actor)) {
        return res.status(400).json({ success: false, error: 'Project creator cannot remove themselves while project exists.' });
      }

      const nextMembers = (Array.isArray(proj.member_uids) ? proj.member_uids.map(String) : []).filter((u) => u !== targetMemberUid);
      const upd = await supabaseFetchWithAnonRetry(`${cfg.url}/rest/v1/assignment_group_projects?id=eq.${encodeURIComponent(projectId)}`, {
        method: 'PATCH',
        headers: {
          apikey: cfg.key,
          Authorization: `Bearer ${cfg.key}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        },
        body: JSON.stringify({ member_uids: nextMembers, updated_at: new Date().toISOString() }),
      });
      if (!upd.ok) {
        const errText = await readSupabaseErr(upd, 'Failed to remove project member.');
        return res.status(upd.status).json({ success: false, error: errText });
      }
      const updRows: any[] = await upd.json().catch(() => []);
      const updated = Array.isArray(updRows) && updRows[0] ? updRows[0] : { ...proj, member_uids: nextMembers };
      const profilesMap = await fetchUserProfilesMap(cfg, nextMembers);
      return res.json({ success: true, project: hydrateGroupProjectMembers(updated, profilesMap) });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to remove member.' });
    }
  });

  app.patch('/api/assignments/group-projects/:id', async (req, res) => {
    const cfg = getSupabaseServerConfig();
    const actorResult = await resolveVerifiedOrionActor(req, cfg);
    if ('error' in actorResult) return res.status(actorResult.status).json({ success: false, error: actorResult.error });
    const actor = actorResult.actor;
    const projectId = String(req.params.id || '').trim();

    try {
      const lookup = await supabaseFetchWithAnonRetry(`${cfg.url}/rest/v1/assignment_group_projects?id=eq.${encodeURIComponent(projectId)}&select=*&limit=1`, {
        headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` },
      });
      if (!lookup.ok) {
        const errText = await readSupabaseErr(lookup, 'Failed to look up group project.');
        return res.status(lookup.status).json({ success: false, error: errText });
      }
      const rows: any[] = await lookup.json().catch(() => []);
      const proj = Array.isArray(rows) ? rows[0] : null;
      if (!proj) return res.status(404).json({ success: false, error: 'Group project not found.' });
      if (proj.created_by !== actor.userId && !isStaffActor(actor)) {
        return res.status(403).json({ success: false, error: 'Only project creator or faculty/admin can update visibility or settings.' });
      }

      const patch: Record<string, any> = { updated_at: new Date().toISOString() };
      if (typeof req.body?.visibility === 'string' && ['private', 'public', 'targeted'].includes(req.body.visibility.toLowerCase())) {
        patch.visibility = req.body.visibility.toLowerCase();
      }
      if (Array.isArray(req.body?.targetGrades)) patch.target_grades = req.body.targetGrades;
      if (Array.isArray(req.body?.targetSections)) patch.target_sections = req.body.targetSections;
      if (Array.isArray(req.body?.targetUserUids)) patch.target_user_uids = req.body.targetUserUids;
      if (Array.isArray(req.body?.milestones)) patch.milestones = req.body.milestones;
      if (typeof req.body?.status === 'string') patch.status = req.body.status;

      const upd = await supabaseFetchWithAnonRetry(`${cfg.url}/rest/v1/assignment_group_projects?id=eq.${encodeURIComponent(projectId)}`, {
        method: 'PATCH',
        headers: {
          apikey: cfg.key,
          Authorization: `Bearer ${cfg.key}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        },
        body: JSON.stringify(patch),
      });
      if (!upd.ok) {
        const errText = await readSupabaseErr(upd, 'Failed to update project.');
        return res.status(upd.status).json({ success: false, error: errText });
      }
      const updRows: any[] = await upd.json().catch(() => []);
      const updated = Array.isArray(updRows) && updRows[0] ? updRows[0] : { ...proj, ...patch };
      const profilesMap = await fetchUserProfilesMap(cfg, updated.member_uids);
      return res.json({ success: true, project: hydrateGroupProjectMembers(updated, profilesMap) });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to update project.' });
    }
  });

  // =========================================================================
  // 4.2 & 4.3 NOTEBOOK INTELLIGENCE + REAL DB NOTEBOOK REPORTS
  // =========================================================================

  app.post('/api/assignments/analyze-notebook', async (req, res) => {
    const cfg = getSupabaseServerConfig();
    const actorResult = await resolveVerifiedOrionActor(req, cfg);
    if ('error' in actorResult) return res.status(actorResult.status).json({ success: false, error: actorResult.error });
    const actor = actorResult.actor;
    if (actor.role === 'parent' || actor.role === 'guardian') {
      return res.status(403).json({ success: false, error: 'Notebook Intelligence is not available to Parent/Guardian accounts.' });
    }

    const {
      pages = [],
      subject = 'General',
      topic = '',
      modelOverride,
    } = req.body || {};

    if (!Array.isArray(pages) || pages.length === 0) {
      return res.status(400).json({ success: false, error: 'Please upload or enter at least one notebook page.' });
    }

    const transcriptText = pages
      .map((p: any, idx: number) => `[Page ${Number(p?.pageNumber) || idx + 1}]\n${String(p?.text || '').trim()}`)
      .filter((t) => t.replace(/\[Page \d+\]\n/, '').trim().length > 0)
      .join('\n\n');

    if (!transcriptText) {
      return res.status(422).json({
        success: false,
        error: 'Notebook transcript is empty. Run Vision OCR on uploaded notebook pages or enter text before analyzing.',
      });
    }

    const systemInstruction = `You are Veylentra Notebook Intelligence. Analyze handwritten or digitized student notebook pages accurately without inventing missing work.
Return strictly valid JSON:
{
  "summary": "concise factual assessment of what the notebook covers",
  "conceptsCovered": ["concept 1", "concept 2"],
  "gapsOrErrors": ["missing derivation / formula / unreadable section with [Page N] reference"],
  "suggestedCompletionPct": 85,
  "recommendedStatus": "complete|incomplete|needs_review",
  "feedback": "constructive feedback for the student and teacher"
}`;

    try {
      const completion = await generateAICompletionWithTelemetry({
        systemInstruction,
        prompt: `Subject: ${subject}\nTopic: ${topic || 'Notebook Check'}\n\nNotebook Pages:\n${transcriptText.slice(0, 28000)}`,
        jsonMode: true,
        taskType: 'general',
        modelOverride: typeof modelOverride === 'string' && modelOverride.trim() ? modelOverride.trim() : undefined,
        maxTokens: 8192,
        temperature: 0.25,
        userRole: actor.role,
        endpointName: 'NotebookIntelligenceAnalyze',
      });

      const raw = (completion.text || '').replace(/^```json\s*/i, '').replace(/```$/g, '').trim();
      let parsed: any = null;
      try {
        parsed = JSON.parse(raw);
      } catch {
        const match = raw.match(/\{[\s\S]*\}/);
        if (match) {
          try {
            parsed = JSON.parse(match[0]);
          } catch {
            parsed = null;
          }
        }
      }

      const analysis = parsed || {
        summary: raw,
        conceptsCovered: [],
        gapsOrErrors: [],
        suggestedCompletionPct: 75,
        recommendedStatus: 'needs_review',
        feedback: raw,
      };

      return res.json({
        success: true,
        analysis,
        providerUsed: completion.telemetry.providerUsed,
        modelUsed: completion.telemetry.modelUsed,
      });
    } catch (err: any) {
      return res.status(502).json({ success: false, error: err?.message || 'Notebook analysis failed.' });
    }
  });

  app.get('/api/assignments/notebook-records', async (req, res) => {
    const cfg = getSupabaseServerConfig();
    const actorResult = await resolveVerifiedOrionActor(req, cfg);
    if ('error' in actorResult) return res.status(actorResult.status).json({ success: false, error: actorResult.error });
    const actor = actorResult.actor;
    if (actor.role === 'parent' || actor.role === 'guardian') {
      return res.status(403).json({ success: false, error: 'Notebook records are not accessible here for Parent accounts.' });
    }

    try {
      const resp = await supabaseFetchWithAnonRetry(`${cfg.url}/rest/v1/notebook_records?select=*&order=recorded_at.desc&limit=300`, {
        headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` },
      });
      if (!resp.ok) {
        const errText = await readSupabaseErr(resp, 'Failed to load notebook records.');
        return res.status(resp.status).json({ success: false, error: errText });
      }
      const rows: any[] = await resp.json().catch(() => []);
      const filtered = (Array.isArray(rows) ? rows : []).filter((r) => {
        if (!sameSchool(r.school_id, actor.schoolId)) return false;
        if (isStaffActor(actor)) return true;
        return r.student_id === actor.userId || r.recorded_by === actor.userId;
      });
      return res.json({ success: true, records: filtered });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to fetch notebook records.' });
    }
  });

  app.post('/api/assignments/notebook-records', async (req, res) => {
    const cfg = getSupabaseServerConfig();
    const actorResult = await resolveVerifiedOrionActor(req, cfg);
    if ('error' in actorResult) return res.status(actorResult.status).json({ success: false, error: actorResult.error });
    const actor = actorResult.actor;
    if (actor.role === 'parent' || actor.role === 'guardian') {
      return res.status(403).json({ success: false, error: 'Parent accounts cannot save notebook records.' });
    }

    const {
      studentId = actor.userId,
      studentName = actor.name,
      subject = 'General',
      grade = actor.grade || 'Grade 10',
      section = actor.section || 'Astra',
      topic = '',
      pages = [],
      ocrText = '',
      aiAnalysis = {},
      completionPct = 0,
      status = 'needs_review',
      providerUsed = '',
      modelUsed = '',
    } = req.body || {};

    const effectiveStudentId = isStaffActor(actor) ? String(studentId || actor.userId) : actor.userId;
    const effectiveStudentName = isStaffActor(actor) ? String(studentName || actor.name) : actor.name;
    const clampedPct = Math.min(100, Math.max(0, Math.round(Number(completionPct) || 0)));
    const validStatus = ['complete', 'incomplete', 'missing', 'needs_review'].includes(String(status))
      ? String(status)
      : (clampedPct >= 85 ? 'complete' : clampedPct > 0 ? 'incomplete' : 'missing');

    try {
      const payload = {
        school_id: actor.schoolId || 'default_school',
        student_id: effectiveStudentId,
        student_name: effectiveStudentName,
        subject: String(subject || 'General').trim(),
        grade: String(grade || actor.grade || 'Grade 10').trim(),
        section: String(section || actor.section || 'All Sections').trim(),
        topic: String(topic || '').trim(),
        pages_json: Array.isArray(pages) ? pages.map((p: any) => ({ pageNumber: p.pageNumber, text: p.text })) : [],
        ocr_text: String(ocrText || '').slice(0, 60000),
        ai_analysis_json: aiAnalysis && typeof aiAnalysis === 'object' ? aiAnalysis : {},
        completion_pct: clampedPct,
        status: validStatus,
        recorded_by: actor.userId,
        recorded_by_name: actor.name,
        provider_used: String(providerUsed || ''),
        model_used: String(modelUsed || ''),
        recorded_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      const ins = await supabaseFetchWithAnonRetry(`${cfg.url}/rest/v1/notebook_records`, {
        method: 'POST',
        headers: {
          apikey: cfg.key,
          Authorization: `Bearer ${cfg.key}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        },
        body: JSON.stringify(payload),
      });
      if (!ins.ok) {
        const txt = await readSupabaseErr(ins, 'Failed to save notebook record.');
        return res.status(ins.status).json({ success: false, error: txt });
      }
      const rows: any[] = await ins.json().catch(() => []);
      return res.status(201).json({ success: true, record: Array.isArray(rows) && rows[0] ? rows[0] : payload });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to save notebook record.' });
    }
  });

  app.get('/api/assignments/notebook-reports', async (req, res) => {
    const cfg = getSupabaseServerConfig();
    const actorResult = await resolveVerifiedOrionActor(req, cfg);
    if ('error' in actorResult) return res.status(actorResult.status).json({ success: false, error: actorResult.error });
    const actor = actorResult.actor;
    if (actor.role === 'parent' || actor.role === 'guardian') {
      return res.status(403).json({ success: false, error: 'Notebook reports are not available to Parent accounts.' });
    }

    const subjectFilter = String(req.query.subject || '').toLowerCase().trim();
    const gradeFilter = normToken(String(req.query.grade || ''));
    const sectionFilter = normToken(String(req.query.section || ''));
    const statusFilter = String(req.query.status || '').toLowerCase().trim();

    try {
      const resp = await supabaseFetchWithAnonRetry(`${cfg.url}/rest/v1/notebook_records?select=*&order=recorded_at.desc&limit=500`, {
        headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` },
      });
      if (!resp.ok) {
        const errText = await readSupabaseErr(resp, 'Failed to aggregate notebook reports.');
        return res.status(resp.status).json({ success: false, error: errText });
      }
      const raw: any[] = await resp.json().catch(() => []);
      const rows = (Array.isArray(raw) ? raw : []).filter((r) => {
        if (!sameSchool(r.school_id, actor.schoolId)) return false;
        if (!isStaffActor(actor) && r.student_id !== actor.userId && r.recorded_by !== actor.userId) return false;
        if (subjectFilter && subjectFilter !== 'all' && String(r.subject || '').toLowerCase() !== subjectFilter) return false;
        if (gradeFilter && gradeFilter !== 'all' && normToken(r.grade) !== gradeFilter) return false;
        if (sectionFilter && sectionFilter !== 'all' && normToken(r.section) !== sectionFilter) return false;
        if (statusFilter && statusFilter !== 'all' && String(r.status || '').toLowerCase() !== statusFilter) return false;
        return true;
      });

      const totalRecords = rows.length;
      const completeCount = rows.filter((r) => r.status === 'complete').length;
      const incompleteCount = rows.filter((r) => r.status === 'incomplete').length;
      const missingCount = rows.filter((r) => r.status === 'missing').length;
      const needsReviewCount = rows.filter((r) => r.status === 'needs_review').length;
      const avgCompletionPct = totalRecords > 0
        ? Math.round(rows.reduce((acc, r) => acc + (Number(r.completion_pct) || 0), 0) / totalRecords)
        : 0;

      const bySubjectMap = new Map<string, { subject: string; total: number; complete: number; sumPct: number }>();
      for (const r of rows) {
        const subj = String(r.subject || 'General');
        const cur = bySubjectMap.get(subj) || { subject: subj, total: 0, complete: 0, sumPct: 0 };
        cur.total += 1;
        if (r.status === 'complete') cur.complete += 1;
        cur.sumPct += Number(r.completion_pct) || 0;
        bySubjectMap.set(subj, cur);
      }

      const subjectBreakdown = Array.from(bySubjectMap.values()).map((s) => ({
        subject: s.subject,
        total: s.total,
        complete: s.complete,
        avgCompletionPct: s.total > 0 ? Math.round(s.sumPct / s.total) : 0,
      }));

      return res.json({
        success: true,
        summary: {
          totalRecords,
          completeCount,
          incompleteCount,
          missingCount,
          needsReviewCount,
          avgCompletionPct,
        },
        subjectBreakdown,
        statusDistribution: [
          { name: 'Complete', value: completeCount },
          { name: 'Incomplete', value: incompleteCount },
          { name: 'Needs Review', value: needsReviewCount },
          { name: 'Missing', value: missingCount },
        ],
        records: rows,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to compute notebook reports.' });
    }
  });

  // =========================================================================
  // 4.4 SUBMISSION TRACKER (Real DB Homework + Assignment Submissions)
  // =========================================================================

  app.get('/api/assignments/submission-tracker', async (req, res) => {
    const cfg = getSupabaseServerConfig();
    const actorResult = await resolveVerifiedOrionActor(req, cfg);
    if ('error' in actorResult) return res.status(actorResult.status).json({ success: false, error: actorResult.error });
    const actor = actorResult.actor;
    if (actor.role === 'parent' || actor.role === 'guardian') {
      return res.status(403).json({ success: false, error: 'Submission tracker is not available to Parent accounts.' });
    }

    const subjectFilter = String(req.query.subject || '').toLowerCase().trim();
    const gradeFilter = normToken(String(req.query.grade || ''));
    const sectionFilter = normToken(String(req.query.section || ''));

    try {
      const [hwRes, subRes, profilesMap] = await Promise.all([
        supabaseFetchWithAnonRetry(`${cfg.url}/rest/v1/homework?select=id,title,subject,class_grade,class_section,due_date,given_by,teacher_id,status,max_score,school_id,completed_list,created_at&order=created_at.desc&limit=200`, {
          headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` },
        }),
        supabaseFetchWithAnonRetry(`${cfg.url}/rest/v1/assignment_submissions?select=*&order=submitted_at.desc&limit=500`, {
          headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` },
        }),
        fetchUserProfilesMap(cfg),
      ]);

      if (!hwRes.ok) {
        const errText = await readSupabaseErr(hwRes, 'Failed to load homework assignments.');
        return res.status(hwRes.status).json({ success: false, error: errText });
      }

      const hwRowsRaw: any[] = hwRes.ok ? await hwRes.json().catch(() => []) : [];
      const subRowsRaw: any[] = subRes.ok ? await subRes.json().catch(() => []) : [];

      const studentProfiles = Array.from(new Map(
        Array.from(profilesMap.values())
          .filter((p) => p.role === 'student' && sameSchool(p.schoolId, actor.schoolId))
          .map((p) => [p.uid, p])
      ).values());

      const homework = (Array.isArray(hwRowsRaw) ? hwRowsRaw : []).filter((hw) => {
        if (!sameSchool(hw.school_id, actor.schoolId)) return false;
        if (subjectFilter && subjectFilter !== 'all' && String(hw.subject || '').toLowerCase() !== subjectFilter) return false;
        if (gradeFilter && gradeFilter !== 'all' && normToken(hw.class_grade) !== gradeFilter) return false;
        if (sectionFilter && sectionFilter !== 'all' && normToken(hw.class_section) !== sectionFilter) return false;
        if (!isStaffActor(actor)) {
          const hg = normToken(hw.class_grade);
          const hs = normToken(hw.class_section);
          const ag = normToken(actor.grade);
          const as = normToken(actor.section);
          return (!ag || !hg || hg === 'all' || hg === ag) && (!as || !hs || hs === 'all' || hs === as);
        }
        return true;
      });

      const subByHwAndStudent = new Map<string, any>();
      const visibleSubmissions: any[] = [];
      for (const s of Array.isArray(subRowsRaw) ? subRowsRaw : []) {
        if (!isStaffActor(actor) && s.student_id !== actor.userId) continue;
        subByHwAndStudent.set(`${s.assignment_id}::${s.student_id}`, s);
        visibleSubmissions.push(s);
      }

      const nowMs = Date.now();
      let totalAssignedPairs = 0;
      let submittedCount = 0;
      let pendingCount = 0;
      let lateCount = 0;
      let evaluatedCount = 0;
      let notEvaluatedCount = 0;

      const perAssignmentRows: any[] = [];
      const trendByDate = new Map<string, { date: string; submitted: number; pending: number; late: number; evaluated: number }>();

      for (const hw of homework) {
        const hg = normToken(hw.class_grade);
        const hs = normToken(hw.class_section);
        const cohortStudents = isStaffActor(actor)
          ? studentProfiles.filter((st) => {
              const sg = normToken(st.grade);
              const ss = normToken(st.section);
              return (!hg || hg === 'all' || !sg || sg === hg) && (!hs || hs === 'all' || !ss || ss === hs);
            })
          : studentProfiles.filter((st) => st.uid === actor.userId);

        const targetStudents = cohortStudents.length > 0
          ? cohortStudents
          : [{ uid: actor.userId, name: actor.name, grade: actor.grade || '', section: actor.section || '' }];

        const completedIds = Array.isArray(hw.completed_list) ? hw.completed_list.map(String) : [];
        let hwSubmitted = 0;
        let hwPending = 0;
        let hwLate = 0;
        let hwEvaluated = 0;

        for (const st of targetStudents) {
          totalAssignedPairs += 1;
          const sub = subByHwAndStudent.get(`${hw.id}::${st.uid}`);
          const isCompleted = completedIds.includes(st.uid);

          if (sub) {
            const stStatus = String(sub.status || 'submitted').toLowerCase();
            if (stStatus === 'evaluated') {
              evaluatedCount += 1;
              submittedCount += 1;
              hwEvaluated += 1;
              hwSubmitted += 1;
              if (sub.is_late) {
                lateCount += 1;
                hwLate += 1;
              }
            } else if (stStatus === 'late' || sub.is_late) {
              lateCount += 1;
              submittedCount += 1;
              notEvaluatedCount += 1;
              hwLate += 1;
              hwSubmitted += 1;
            } else if (stStatus === 'submitted' || stStatus === 'under_evaluation') {
              submittedCount += 1;
              notEvaluatedCount += 1;
              hwSubmitted += 1;
            } else {
              pendingCount += 1;
              hwPending += 1;
            }
          } else if (isCompleted) {
            submittedCount += 1;
            notEvaluatedCount += 1;
            hwSubmitted += 1;
          } else {
            const dueMs = hw.due_date ? Date.parse(hw.due_date) : NaN;
            if (!Number.isNaN(dueMs) && dueMs < nowMs) {
              lateCount += 1;
              hwLate += 1;
            }
            pendingCount += 1;
            hwPending += 1;
          }
        }

        const dateKey = String(hw.due_date || hw.created_at || 'Unspecified').slice(0, 10);
        const curTrend = trendByDate.get(dateKey) || { date: dateKey, submitted: 0, pending: 0, late: 0, evaluated: 0 };
        curTrend.submitted += hwSubmitted;
        curTrend.pending += hwPending;
        curTrend.late += hwLate;
        curTrend.evaluated += hwEvaluated;
        trendByDate.set(dateKey, curTrend);

        perAssignmentRows.push({
          assignmentId: hw.id,
          title: hw.title,
          subject: hw.subject || 'General',
          grade: hw.class_grade || 'All Grades',
          section: hw.class_section || 'All Sections',
          dueDate: hw.due_date || 'Flexible',
          assignedStudents: targetStudents.length,
          submitted: hwSubmitted,
          pending: hwPending,
          late: hwLate,
          evaluated: hwEvaluated,
          notEvaluated: Math.max(0, hwSubmitted - hwEvaluated),
        });
      }

      const trends = Array.from(trendByDate.values()).sort((a, b) => a.date.localeCompare(b.date));

      return res.json({
        success: true,
        summary: {
          totalAssignments: homework.length,
          totalAssignedPairs,
          submitted: submittedCount,
          pending: pendingCount,
          late: lateCount,
          evaluated: evaluatedCount,
          notEvaluated: notEvaluatedCount,
        },
        trends,
        assignments: perAssignmentRows,
        recentSubmissions: visibleSubmissions.slice(0, 50),
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to compute submission tracker metrics.' });
    }
  });

  // =========================================================================
  // 4.5 & 4.6 QUALITY ANALYZER + ASSIGNMENT BUILDER (Draft -> Explicit Publish)
  // =========================================================================

  app.post('/api/assignments/analyze-quality', async (req, res) => {
    const cfg = getSupabaseServerConfig();
    const actorResult = await resolveVerifiedOrionActor(req, cfg);
    if ('error' in actorResult) return res.status(actorResult.status).json({ success: false, error: actorResult.error });
    const actor = actorResult.actor;
    if (!isStaffActor(actor)) {
      return res.status(403).json({ success: false, error: 'Assignment Quality Analyzer requires Teacher, Coordinator, or Admin access.' });
    }

    const {
      title = 'Draft Assignment',
      subject = 'General',
      grade = actor.grade || 'Grade 10',
      pages = [],
      text = '',
      modelOverride,
    } = req.body || {};

    const combinedText = Array.isArray(pages) && pages.length > 0
      ? pages.map((p: any, idx: number) => `[Page ${Number(p?.pageNumber) || idx + 1}]\n${String(p?.text || '').trim()}`).join('\n\n')
      : String(text || '').trim();

    if (!combinedText.trim()) {
      return res.status(400).json({ success: false, error: 'Provide assignment text or extracted PDF/image pages to analyze.' });
    }

    const systemInstruction = `You are Veylentra Assignment Quality Analyzer.
Audit the assignment draft rigorously across every dimension and link findings to exact [Page N] references when pages are given.
Output strictly valid JSON:
{
  "overallScore": 82,
  "dimensions": {
    "clarity": { "score": 85, "notes": "string" },
    "syllabusAlignment": { "score": 80, "notes": "string" },
    "difficultyAndMarksBalance": { "score": 78, "notes": "string" },
    "formattingAndStructure": { "score": 88, "notes": "string" }
  },
  "duplicateQuestions": [{ "pageNumber": 1, "description": "string" }],
  "ambiguousPhrasing": [{ "pageNumber": 1, "quote": "string", "suggestion": "string" }],
  "missingInstructions": ["string"],
  "recommendations": ["string"]
}`;

    try {
      const completion = await generateAICompletionWithTelemetry({
        systemInstruction,
        prompt: `Title: ${title}\nSubject: ${subject}\nTarget Grade: ${grade}\n\nAssignment Content:\n${combinedText.slice(0, 28000)}`,
        jsonMode: true,
        taskType: 'general',
        modelOverride: typeof modelOverride === 'string' && modelOverride.trim() ? modelOverride.trim() : undefined,
        maxTokens: 8192,
        temperature: 0.2,
        userRole: actor.role,
        endpointName: 'AssignmentQualityAnalyzer',
      });

      const raw = (completion.text || '').replace(/^```json\s*/i, '').replace(/```$/g, '').trim();
      let report: any = null;
      try {
        report = JSON.parse(raw);
      } catch {
        const match = raw.match(/\{[\s\S]*\}/);
        if (match) {
          try {
            report = JSON.parse(match[0]);
          } catch {
            report = null;
          }
        }
      }

      return res.json({
        success: true,
        report: report || { overallScore: 75, summaryText: raw, recommendations: [] },
        rawText: completion.text,
        providerUsed: completion.telemetry.providerUsed,
        modelUsed: completion.telemetry.modelUsed,
      });
    } catch (err: any) {
      return res.status(502).json({ success: false, error: err?.message || 'Quality analysis failed.' });
    }
  });

  app.get('/api/assignments/artifacts', async (req, res) => {
    const cfg = getSupabaseServerConfig();
    const actorResult = await resolveVerifiedOrionActor(req, cfg);
    if ('error' in actorResult) return res.status(actorResult.status).json({ success: false, error: actorResult.error });
    const actor = actorResult.actor;
    if (actor.role === 'parent' || actor.role === 'guardian') {
      return res.status(403).json({ success: false, error: 'Artifacts are not available to Parent accounts.' });
    }

    try {
      const resp = await supabaseFetchWithAnonRetry(`${cfg.url}/rest/v1/assignment_ai_artifacts?select=*&order=updated_at.desc&limit=100`, {
        headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` },
      });
      if (!resp.ok) {
        const errText = await readSupabaseErr(resp, 'Failed to load assignment drafts.');
        return res.status(resp.status).json({ success: false, error: errText });
      }
      const rows: any[] = await resp.json().catch(() => []);
      const filtered = (Array.isArray(rows) ? rows : []).filter((a) => {
        if (!sameSchool(a.school_id, actor.schoolId)) return false;
        if (a.owner_uid === actor.userId) return true;
        return isStaffActor(actor);
      });
      return res.json({ success: true, artifacts: filtered });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to load assignment artifacts.' });
    }
  });

  app.post('/api/assignments/artifacts', async (req, res) => {
    const cfg = getSupabaseServerConfig();
    const actorResult = await resolveVerifiedOrionActor(req, cfg);
    if ('error' in actorResult) return res.status(actorResult.status).json({ success: false, error: actorResult.error });
    const actor = actorResult.actor;
    if (!isStaffActor(actor)) {
      return res.status(403).json({ success: false, error: 'Only authorized staff can save assignment drafts.' });
    }

    const {
      feature = 'assignment_builder',
      title = '',
      subject = 'General',
      grade = actor.grade || 'Grade 10',
      section = actor.section || 'All Sections',
      dueDate = null,
      maxScore = 100,
      rubric = '',
      instructions = '',
      objectives = [],
      questions = [],
      sourcePages = [],
      content = '',
    } = req.body || {};

    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) return res.status(400).json({ success: false, error: 'Assignment draft title is required.' });

    // Assignment Builder drafts ALWAYS persist with status = 'draft' until explicit publish action
    try {
      const payload = {
        owner_uid: actor.userId,
        school_id: actor.schoolId || 'default_school',
        feature: String(feature || 'assignment_builder'),
        title: cleanTitle,
        subject: String(subject || 'General').trim(),
        grade: String(grade || 'Grade 10').trim(),
        section: String(section || 'All Sections').trim(),
        due_date: dueDate ? String(dueDate) : null,
        max_score: Number(maxScore) || 100,
        rubric: String(rubric || ''),
        instructions: String(instructions || ''),
        objectives: Array.isArray(objectives) ? objectives : [],
        questions_json: Array.isArray(questions) ? questions : [],
        source_pages_json: Array.isArray(sourcePages)
          ? sourcePages.map((p: any) => ({ pageNumber: p.pageNumber, text: String(p.text || '').slice(0, 6000) }))
          : [],
        content: String(content || ''),
        status: 'draft',
        updated_at: new Date().toISOString(),
      };

      const ins = await supabaseFetchWithAnonRetry(`${cfg.url}/rest/v1/assignment_ai_artifacts`, {
        method: 'POST',
        headers: {
          apikey: cfg.key,
          Authorization: `Bearer ${cfg.key}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        },
        body: JSON.stringify(payload),
      });
      if (!ins.ok) {
        const txt = await readSupabaseErr(ins, 'Failed to save assignment draft.');
        return res.status(ins.status).json({ success: false, error: txt });
      }
      const rows: any[] = await ins.json().catch(() => []);
      return res.status(201).json({ success: true, artifact: Array.isArray(rows) && rows[0] ? rows[0] : payload });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to save draft.' });
    }
  });

  app.post('/api/assignments/artifacts/:id/publish', async (req, res) => {
    const cfg = getSupabaseServerConfig();
    const actorResult = await resolveVerifiedOrionActor(req, cfg);
    if ('error' in actorResult) return res.status(actorResult.status).json({ success: false, error: actorResult.error });
    const actor = actorResult.actor;
    if (!isStaffActor(actor)) {
      return res.status(403).json({ success: false, error: 'Only Teacher, Coordinator, HOD, or Admin can publish assignments to students.' });
    }

    const artifactId = String(req.params.id || '').trim();
    if (!artifactId) return res.status(400).json({ success: false, error: 'Artifact ID is required.' });

    try {
      const lookup = await supabaseFetchWithAnonRetry(`${cfg.url}/rest/v1/assignment_ai_artifacts?id=eq.${encodeURIComponent(artifactId)}&select=*&limit=1`, {
        headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` },
      });
      if (!lookup.ok) {
        const txt = await readSupabaseErr(lookup, 'Failed to look up draft artifact.');
        return res.status(lookup.status).json({ success: false, error: txt });
      }
      const rows: any[] = await lookup.json().catch(() => []);
      const artifact = Array.isArray(rows) ? rows[0] : null;
      if (!artifact) return res.status(404).json({ success: false, error: 'Draft artifact not found.' });
      if (!sameSchool(artifact.school_id, actor.schoolId)) {
        return res.status(403).json({ success: false, error: 'Cross-school publish denied.' });
      }
      if (artifact.status === 'published' && artifact.published_homework_id) {
        return res.json({ success: true, alreadyPublished: true, homeworkId: artifact.published_homework_id, artifact });
      }

      const hwId = `hw_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const questionsBlock = Array.isArray(artifact.questions_json) && artifact.questions_json.length > 0
        ? artifact.questions_json
            .map((q: any, i: number) => `${i + 1}. ${q.prompt || q.question || q} (${q.marks || 5} marks)`)
            .join('\n')
        : '';
      const combinedBody = [
        artifact.instructions ? `Instructions:\n${artifact.instructions}` : '',
        Array.isArray(artifact.objectives) && artifact.objectives.length > 0
          ? `Learning Objectives:\n- ${artifact.objectives.join('\n- ')}`
          : '',
        questionsBlock ? `Questions:\n${questionsBlock}` : '',
        artifact.rubric ? `Rubric:\n${artifact.rubric}` : '',
        !questionsBlock && artifact.content ? artifact.content : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const hwPayload = {
        id: hwId,
        title: String(req.body?.title || artifact.title || 'Assignment').trim(),
        content: combinedBody || String(artifact.content || artifact.title),
        subject: String(req.body?.subject || artifact.subject || 'General'),
        class_grade: String(req.body?.grade || artifact.grade || 'Grade 10'),
        class_section: String(req.body?.section || artifact.section || 'All Sections'),
        due_date: String(req.body?.dueDate || artifact.due_date || new Date(Date.now() + 86400000 * 4).toISOString().split('T')[0]),
        given_by: actor.name,
        teacher_id: actor.userId,
        status: 'published',
        max_score: Number(req.body?.maxScore || artifact.max_score) || 100,
        allow_late: true,
        school_id: actor.schoolId || 'default_school',
        completed_list: [],
        created_at: new Date().toISOString(),
      };

      const hwIns = await supabaseFetchWithAnonRetry(`${cfg.url}/rest/v1/homework`, {
        method: 'POST',
        headers: {
          apikey: cfg.key,
          Authorization: `Bearer ${cfg.key}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        },
        body: JSON.stringify(hwPayload),
      });
      if (!hwIns.ok) {
        const txt = await readSupabaseErr(hwIns, 'Failed to publish assignment to homework table.');
        return res.status(hwIns.status).json({ success: false, error: txt });
      }

      const artUpd = await supabaseFetchWithAnonRetry(`${cfg.url}/rest/v1/assignment_ai_artifacts?id=eq.${encodeURIComponent(artifactId)}`, {
        method: 'PATCH',
        headers: {
          apikey: cfg.key,
          Authorization: `Bearer ${cfg.key}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        },
        body: JSON.stringify({
          status: 'published',
          published_homework_id: hwId,
          updated_at: new Date().toISOString(),
        }),
      });
      const artRows: any[] = artUpd.ok ? await artUpd.json().catch(() => []) : [];
      const hwRows: any[] = await hwIns.json().catch(() => []);

      return res.json({
        success: true,
        homeworkId: hwId,
        homework: Array.isArray(hwRows) && hwRows[0] ? hwRows[0] : hwPayload,
        artifact: Array.isArray(artRows) && artRows[0] ? artRows[0] : { ...artifact, status: 'published', published_homework_id: hwId },
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Publish failed.' });
    }
  });
}
