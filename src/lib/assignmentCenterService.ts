import { supabase } from './supabase';

export type GroupProject = {
  id: string; title: string; subject: string; grade: string; section: string;
  brief: string; due_date: string | null; created_by: string; member_uids: string[];
  invite_code: string; milestones: Array<{ id: string; title: string; done: boolean }>;
  status: 'open' | 'in_progress' | 'completed' | 'archived'; created_at: string;
};
export type CreateGroupProjectInput = Pick<GroupProject, 'title' | 'subject' | 'grade' | 'section' | 'brief'> & { due_date?: string | null };

async function requireUid() {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user?.id) throw new Error('Sign in with your school account to continue.');
  return data.user.id;
}

export async function listGroupProjects(): Promise<GroupProject[]> {
  await requireUid();
  const { data, error } = await supabase.from('assignment_group_projects').select('*').order('created_at', { ascending: false }).limit(100);
  if (error) throw new Error(error.message);
  return (data || []) as GroupProject[];
}

export async function createGroupProject(input: CreateGroupProjectInput): Promise<GroupProject> {
  const uid = await requireUid();
  const cleanTitle = input.title.trim();
  if (!cleanTitle || !input.subject.trim() || !input.grade.trim() || !input.section.trim()) throw new Error('Title, subject, grade and section are required.');
  const inviteAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const inviteCode = Array.from(crypto.getRandomValues(new Uint8Array(8))).map((n) => inviteAlphabet[n % inviteAlphabet.length]).join('');
  const { data, error } = await supabase.from('assignment_group_projects').insert({
    title: cleanTitle, subject: input.subject.trim(), grade: input.grade.trim(), section: input.section.trim(),
    brief: input.brief.trim(), due_date: input.due_date || null, created_by: uid, member_uids: [uid],
    invite_code: inviteCode, milestones: [], status: 'open'
  }).select('*').single();
  if (error) throw new Error(error.message);
  return data as GroupProject;
}

export async function joinGroupProject(inviteCode: string): Promise<GroupProject> {
  await requireUid();
  const code = inviteCode.trim().toUpperCase();
  if (!/^[A-HJ-NP-Z2-9]{8}$/.test(code)) throw new Error('Enter the 8-character project invite code.');
  const { data, error } = await supabase.rpc('join_assignment_group_project', { p_invite_code: code });
  if (error) throw new Error(error.message);
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error('Project was not found or is not available to your class.');
  return row as GroupProject;
}

export async function updateGroupProject(id: string, changes: Partial<Pick<GroupProject, 'status' | 'milestones' | 'brief' | 'due_date'>>) {
  await requireUid();
  const { data, error } = await supabase.from('assignment_group_projects').update({ ...changes, updated_at: new Date().toISOString() }).eq('id', id).select('*').single();
  if (error) throw new Error(error.message);
  return data as GroupProject;
}

export async function saveAssignmentArtifact(input: { feature: string; title: string; content: string }) {
  const uid = await requireUid();
  const { data, error } = await supabase.from('assignment_ai_artifacts').insert({ owner_uid: uid, feature: input.feature, title: input.title.slice(0, 160), content: input.content }).select('id').single();
  if (error) throw new Error(error.message);
  return data;
}
