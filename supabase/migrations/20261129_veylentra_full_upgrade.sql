-- ==============================================================================
-- VEYLENTRA — FULL AI INFRASTRUCTURE, ORION, MATERIAL HUB & ASSIGNMENT CENTER UPGRADE
-- Idempotent PostgreSQL / Supabase Migration
-- Safe to run multiple times without destroying existing production data.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ==============================================================================
-- 0. RLS HELPER FUNCTIONS (SECURITY DEFINER / STABLE)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.veylentra_current_uid()
RETURNS TEXT
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    NULLIF(auth.uid()::text, ''),
    NULLIF(current_setting('request.jwt.claim.sub', true), '')
  );
$$;

CREATE OR REPLACE FUNCTION public.veylentra_current_email()
RETURNS TEXT
LANGUAGE sql
STABLE
AS $$
  SELECT LOWER(COALESCE(
    NULLIF(current_setting('request.jwt.claim.email', true), ''),
    (SELECT LOWER(email) FROM public.user_profiles WHERE id = public.veylentra_current_uid() OR uid = public.veylentra_current_uid() LIMIT 1),
    ''
  ));
$$;

CREATE OR REPLACE FUNCTION public.veylentra_current_profile_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT LOWER(COALESCE(
    (
      SELECT role FROM public.user_profiles
      WHERE id = public.veylentra_current_uid()
         OR uid = public.veylentra_current_uid()
         OR (public.veylentra_current_email() <> '' AND LOWER(email) = public.veylentra_current_email())
      LIMIT 1
    ),
    'student'
  ));
$$;

CREATE OR REPLACE FUNCTION public.veylentra_is_staff()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.veylentra_current_profile_role() IN (
    'teacher', 'faculty', 'head_teacher', 'coordinator', 'hod', 'admin', 'super_admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.veylentra_current_school_id()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (
      SELECT COALESCE(NULLIF(school_id, ''), NULLIF(raw_data->>'school_id', ''), 'default_school')
      FROM public.user_profiles
      WHERE id = public.veylentra_current_uid()
         OR uid = public.veylentra_current_uid()
         OR (public.veylentra_current_email() <> '' AND LOWER(email) = public.veylentra_current_email())
      LIMIT 1
    ),
    'default_school'
  );
$$;

CREATE OR REPLACE FUNCTION public.veylentra_current_grade()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT LOWER(COALESCE(
    (
      SELECT grade FROM public.user_profiles
      WHERE id = public.veylentra_current_uid()
         OR uid = public.veylentra_current_uid()
      LIMIT 1
    ),
    ''
  ));
$$;

CREATE OR REPLACE FUNCTION public.veylentra_current_section()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT LOWER(COALESCE(
    (
      SELECT section FROM public.user_profiles
      WHERE id = public.veylentra_current_uid()
         OR uid = public.veylentra_current_uid()
      LIMIT 1
    ),
    ''
  ));
$$;

-- ==============================================================================
-- 1. USER PROFILES — Ensure school_id column & helpful indexes exist
-- ==============================================================================
ALTER TABLE public.user_profiles ADD COLUMN IF NOT EXISTS school_id TEXT DEFAULT 'default_school';
ALTER TABLE public.user_profiles ADD COLUMN IF NOT EXISTS pin TEXT;
CREATE INDEX IF NOT EXISTS idx_user_profiles_role ON public.user_profiles (LOWER(role));
CREATE INDEX IF NOT EXISTS idx_user_profiles_school_cohort ON public.user_profiles (school_id, LOWER(grade), LOWER(section));
CREATE INDEX IF NOT EXISTS idx_user_profiles_email_lower ON public.user_profiles (LOWER(email));

-- ==============================================================================
-- 2. HOMEWORK & ASSIGNMENT SUBMISSIONS — Align with Orion create_homework & Tracker
-- ==============================================================================
ALTER TABLE public.homework ADD COLUMN IF NOT EXISTS teacher_id TEXT;
ALTER TABLE public.homework ADD COLUMN IF NOT EXISTS max_score NUMERIC DEFAULT 100;
ALTER TABLE public.homework ADD COLUMN IF NOT EXISTS allow_late BOOLEAN DEFAULT true;
ALTER TABLE public.homework ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'published';
ALTER TABLE public.homework ADD COLUMN IF NOT EXISTS attachments JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.homework ADD COLUMN IF NOT EXISTS school_id TEXT DEFAULT 'default_school';
ALTER TABLE public.homework ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_homework_cohort ON public.homework (school_id, LOWER(class_grade), LOWER(class_section));
CREATE INDEX IF NOT EXISTS idx_homework_due_date ON public.homework (due_date);

CREATE TABLE IF NOT EXISTS public.assignment_submissions (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    assignment_id TEXT NOT NULL,
    student_id TEXT NOT NULL,
    student_name TEXT DEFAULT '',
    grade TEXT DEFAULT '',
    section TEXT DEFAULT '',
    school_id TEXT DEFAULT 'default_school',
    text_content TEXT DEFAULT '',
    attachments JSONB DEFAULT '[]'::jsonb,
    status TEXT NOT NULL DEFAULT 'submitted' CHECK (
        status IN ('pending', 'submitted', 'late', 'under_evaluation', 'evaluated', 'returned_for_revision')
    ),
    is_late BOOLEAN DEFAULT false,
    score NUMERIC,
    max_score NUMERIC DEFAULT 100,
    feedback TEXT DEFAULT '',
    evaluated_by TEXT,
    evaluated_at TIMESTAMPTZ,
    submitted_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(assignment_id, student_id)
);

ALTER TABLE public.assignment_submissions ADD COLUMN IF NOT EXISTS school_id TEXT DEFAULT 'default_school';
ALTER TABLE public.assignment_submissions ADD COLUMN IF NOT EXISTS grade TEXT DEFAULT '';
ALTER TABLE public.assignment_submissions ADD COLUMN IF NOT EXISTS section TEXT DEFAULT '';
ALTER TABLE public.assignment_submissions ADD COLUMN IF NOT EXISTS is_late BOOLEAN DEFAULT false;
ALTER TABLE public.assignment_submissions ADD COLUMN IF NOT EXISTS score NUMERIC;
ALTER TABLE public.assignment_submissions ADD COLUMN IF NOT EXISTS max_score NUMERIC DEFAULT 100;
ALTER TABLE public.assignment_submissions ADD COLUMN IF NOT EXISTS feedback TEXT DEFAULT '';
ALTER TABLE public.assignment_submissions ADD COLUMN IF NOT EXISTS evaluated_by TEXT;
ALTER TABLE public.assignment_submissions ADD COLUMN IF NOT EXISTS evaluated_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_assignment_submissions_assignment ON public.assignment_submissions (assignment_id);
CREATE INDEX IF NOT EXISTS idx_assignment_submissions_student ON public.assignment_submissions (student_id);
CREATE INDEX IF NOT EXISTS idx_assignment_submissions_status ON public.assignment_submissions (status);

-- ==============================================================================
-- 3. MATERIALS — Visibility, School Isolation & Page Extraction Cache
-- ==============================================================================
ALTER TABLE public.materials ADD COLUMN IF NOT EXISTS school_id TEXT DEFAULT 'default_school';
ALTER TABLE public.materials ADD COLUMN IF NOT EXISTS visibility TEXT DEFAULT 'public';
ALTER TABLE public.materials ADD COLUMN IF NOT EXISTS visible_to_grades JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.materials ADD COLUMN IF NOT EXISTS visible_to_sections JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.materials ADD COLUMN IF NOT EXISTS extracted_pages JSONB DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS idx_materials_cohort ON public.materials (school_id, LOWER(class_grade), LOWER(class_section));
CREATE INDEX IF NOT EXISTS idx_materials_type ON public.materials (LOWER(type));

-- ==============================================================================
-- 4. GROUP PROJECTS (Visibility: private / public / targeted + Real Membership)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.assignment_group_projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    subject TEXT NOT NULL DEFAULT 'General',
    grade TEXT NOT NULL DEFAULT 'Grade 10',
    section TEXT NOT NULL DEFAULT 'All Sections',
    school_id TEXT NOT NULL DEFAULT 'default_school',
    brief TEXT NOT NULL DEFAULT '',
    due_date TEXT,
    created_by TEXT NOT NULL,
    visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'public', 'targeted')),
    target_grades JSONB NOT NULL DEFAULT '[]'::jsonb,
    target_sections JSONB NOT NULL DEFAULT '[]'::jsonb,
    target_user_uids JSONB NOT NULL DEFAULT '[]'::jsonb,
    member_uids JSONB NOT NULL DEFAULT '[]'::jsonb,
    invite_code TEXT UNIQUE NOT NULL,
    milestones JSONB NOT NULL DEFAULT '[]'::jsonb,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'completed', 'archived')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.assignment_group_projects ADD COLUMN IF NOT EXISTS school_id TEXT NOT NULL DEFAULT 'default_school';
ALTER TABLE public.assignment_group_projects ADD COLUMN IF NOT EXISTS visibility TEXT NOT NULL DEFAULT 'private';
ALTER TABLE public.assignment_group_projects ADD COLUMN IF NOT EXISTS target_grades JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.assignment_group_projects ADD COLUMN IF NOT EXISTS target_sections JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.assignment_group_projects ADD COLUMN IF NOT EXISTS target_user_uids JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.assignment_group_projects ADD COLUMN IF NOT EXISTS member_uids JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.assignment_group_projects ADD COLUMN IF NOT EXISTS milestones JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.assignment_group_projects ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'assignment_group_projects_visibility_check'
  ) THEN
    ALTER TABLE public.assignment_group_projects
      ADD CONSTRAINT assignment_group_projects_visibility_check
      CHECK (visibility IN ('private', 'public', 'targeted'));
  END IF;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_group_projects_school_cohort ON public.assignment_group_projects (school_id, LOWER(grade), LOWER(section));
CREATE INDEX IF NOT EXISTS idx_group_projects_created_by ON public.assignment_group_projects (created_by);
CREATE INDEX IF NOT EXISTS idx_group_projects_visibility ON public.assignment_group_projects (visibility);

-- ==============================================================================
-- 5. ASSIGNMENT AI ARTIFACTS (Quality Analyzer + Assignment Builder Draft -> Publish)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.assignment_ai_artifacts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_uid TEXT NOT NULL,
    school_id TEXT NOT NULL DEFAULT 'default_school',
    feature TEXT NOT NULL,
    title TEXT NOT NULL,
    subject TEXT NOT NULL DEFAULT 'General',
    grade TEXT NOT NULL DEFAULT 'Grade 10',
    section TEXT NOT NULL DEFAULT 'All Sections',
    due_date TEXT,
    max_score NUMERIC DEFAULT 100,
    rubric TEXT DEFAULT '',
    instructions TEXT DEFAULT '',
    objectives JSONB NOT NULL DEFAULT '[]'::jsonb,
    questions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    source_pages_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    content TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
    published_homework_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.assignment_ai_artifacts ADD COLUMN IF NOT EXISTS school_id TEXT NOT NULL DEFAULT 'default_school';
ALTER TABLE public.assignment_ai_artifacts ADD COLUMN IF NOT EXISTS subject TEXT NOT NULL DEFAULT 'General';
ALTER TABLE public.assignment_ai_artifacts ADD COLUMN IF NOT EXISTS grade TEXT NOT NULL DEFAULT 'Grade 10';
ALTER TABLE public.assignment_ai_artifacts ADD COLUMN IF NOT EXISTS section TEXT NOT NULL DEFAULT 'All Sections';
ALTER TABLE public.assignment_ai_artifacts ADD COLUMN IF NOT EXISTS due_date TEXT;
ALTER TABLE public.assignment_ai_artifacts ADD COLUMN IF NOT EXISTS max_score NUMERIC DEFAULT 100;
ALTER TABLE public.assignment_ai_artifacts ADD COLUMN IF NOT EXISTS rubric TEXT DEFAULT '';
ALTER TABLE public.assignment_ai_artifacts ADD COLUMN IF NOT EXISTS instructions TEXT DEFAULT '';
ALTER TABLE public.assignment_ai_artifacts ADD COLUMN IF NOT EXISTS objectives JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.assignment_ai_artifacts ADD COLUMN IF NOT EXISTS questions_json JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.assignment_ai_artifacts ADD COLUMN IF NOT EXISTS source_pages_json JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.assignment_ai_artifacts ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'draft';
ALTER TABLE public.assignment_ai_artifacts ADD COLUMN IF NOT EXISTS published_homework_id TEXT;
ALTER TABLE public.assignment_ai_artifacts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_ai_artifacts_owner_status ON public.assignment_ai_artifacts (owner_uid, status);

-- ==============================================================================
-- 6. NOTEBOOK RECORDS (Notebook Intelligence OCR + Notebook Reports DB Truth)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.notebook_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id TEXT NOT NULL DEFAULT 'default_school',
    student_id TEXT NOT NULL,
    student_name TEXT NOT NULL DEFAULT '',
    subject TEXT NOT NULL DEFAULT 'General',
    grade TEXT NOT NULL DEFAULT 'Grade 10',
    section TEXT NOT NULL DEFAULT 'All Sections',
    topic TEXT DEFAULT '',
    pages_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    ocr_text TEXT DEFAULT '',
    ai_analysis_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    completion_pct INTEGER NOT NULL DEFAULT 0 CHECK (completion_pct >= 0 AND completion_pct <= 100),
    status TEXT NOT NULL DEFAULT 'incomplete' CHECK (status IN ('complete', 'incomplete', 'missing', 'needs_review')),
    recorded_by TEXT NOT NULL,
    recorded_by_name TEXT DEFAULT '',
    provider_used TEXT DEFAULT '',
    model_used TEXT DEFAULT '',
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notebook_records_school_cohort ON public.notebook_records (school_id, LOWER(grade), LOWER(section), LOWER(subject));
CREATE INDEX IF NOT EXISTS idx_notebook_records_student ON public.notebook_records (student_id);
CREATE INDEX IF NOT EXISTS idx_notebook_records_status ON public.notebook_records (status);

-- ==============================================================================
-- 7. ROW LEVEL SECURITY POLICIES (Visibility, Cohort & Role Isolation)
-- ==============================================================================

-- 7A. Group Projects RLS
ALTER TABLE public.assignment_group_projects ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.assignment_group_projects FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assignment_group_projects TO authenticated;

DROP POLICY IF EXISTS "group_projects_select" ON public.assignment_group_projects;
CREATE POLICY "group_projects_select" ON public.assignment_group_projects
FOR SELECT TO authenticated
USING (
  public.veylentra_current_profile_role() NOT IN ('parent', 'guardian')
  AND (
    created_by = public.veylentra_current_uid()
    OR member_uids ? public.veylentra_current_uid()
    OR (
      public.veylentra_is_staff()
      AND (school_id = public.veylentra_current_school_id() OR school_id = 'default_school')
    )
    OR (
      visibility = 'public'
      AND (school_id = public.veylentra_current_school_id() OR school_id = 'default_school')
      AND (
        LOWER(grade) IN ('all', 'all grades', public.veylentra_current_grade())
      )
      AND (
        LOWER(section) IN ('all', 'all sections', public.veylentra_current_section())
      )
    )
    OR (
      visibility = 'targeted'
      AND (school_id = public.veylentra_current_school_id() OR school_id = 'default_school')
      AND (
        target_user_uids ? public.veylentra_current_uid()
        OR (
          (jsonb_array_length(target_grades) = 0 OR EXISTS (
            SELECT 1 FROM jsonb_array_elements_text(target_grades) g WHERE LOWER(g) = public.veylentra_current_grade()
          ))
          AND (jsonb_array_length(target_sections) = 0 OR EXISTS (
            SELECT 1 FROM jsonb_array_elements_text(target_sections) s WHERE LOWER(s) = public.veylentra_current_section()
          ))
          AND (jsonb_array_length(target_grades) > 0 OR jsonb_array_length(target_sections) > 0)
        )
      )
    )
  )
);

DROP POLICY IF EXISTS "group_projects_insert" ON public.assignment_group_projects;
CREATE POLICY "group_projects_insert" ON public.assignment_group_projects
FOR INSERT TO authenticated
WITH CHECK (
  public.veylentra_current_profile_role() NOT IN ('parent', 'guardian')
  AND created_by = public.veylentra_current_uid()
);

DROP POLICY IF EXISTS "group_projects_update" ON public.assignment_group_projects;
CREATE POLICY "group_projects_update" ON public.assignment_group_projects
FOR UPDATE TO authenticated
USING (
  created_by = public.veylentra_current_uid()
  OR public.veylentra_is_staff()
)
WITH CHECK (
  created_by = public.veylentra_current_uid()
  OR public.veylentra_is_staff()
);

DROP POLICY IF EXISTS "group_projects_delete" ON public.assignment_group_projects;
CREATE POLICY "group_projects_delete" ON public.assignment_group_projects
FOR DELETE TO authenticated
USING (
  created_by = public.veylentra_current_uid()
  OR public.veylentra_current_profile_role() IN ('admin', 'super_admin')
);

-- 7B. Assignment AI Artifacts RLS (Faculty/Admin only)
ALTER TABLE public.assignment_ai_artifacts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.assignment_ai_artifacts FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assignment_ai_artifacts TO authenticated;

DROP POLICY IF EXISTS "assignment_ai_artifacts_staff_all" ON public.assignment_ai_artifacts;
CREATE POLICY "assignment_ai_artifacts_staff_all" ON public.assignment_ai_artifacts
FOR ALL TO authenticated
USING (
  public.veylentra_is_staff()
  AND (
    owner_uid = public.veylentra_current_uid()
    OR public.veylentra_current_profile_role() IN ('coordinator', 'hod', 'admin', 'super_admin')
  )
)
WITH CHECK (
  public.veylentra_is_staff()
  AND owner_uid = public.veylentra_current_uid()
);

-- 7C. Notebook Records RLS (Staff manage class records; Students view their own)
ALTER TABLE public.notebook_records ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.notebook_records FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notebook_records TO authenticated;

DROP POLICY IF EXISTS "notebook_records_select" ON public.notebook_records;
CREATE POLICY "notebook_records_select" ON public.notebook_records
FOR SELECT TO authenticated
USING (
  student_id = public.veylentra_current_uid()
  OR recorded_by = public.veylentra_current_uid()
  OR public.veylentra_is_staff()
);

DROP POLICY IF EXISTS "notebook_records_staff_write" ON public.notebook_records;
CREATE POLICY "notebook_records_staff_write" ON public.notebook_records
FOR INSERT TO authenticated
WITH CHECK (
  public.veylentra_is_staff()
  AND recorded_by = public.veylentra_current_uid()
);

DROP POLICY IF EXISTS "notebook_records_staff_update" ON public.notebook_records;
CREATE POLICY "notebook_records_staff_update" ON public.notebook_records
FOR UPDATE TO authenticated
USING (public.veylentra_is_staff())
WITH CHECK (public.veylentra_is_staff());

DROP POLICY IF EXISTS "notebook_records_staff_delete" ON public.notebook_records;
CREATE POLICY "notebook_records_staff_delete" ON public.notebook_records
FOR DELETE TO authenticated
USING (
  recorded_by = public.veylentra_current_uid()
  OR public.veylentra_current_profile_role() IN ('admin', 'super_admin')
);

-- ==============================================================================
-- 8. SECURE RPCs FOR GROUP PROJECT MEMBERSHIP & INVITE FLOWS
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.join_assignment_group_project(p_invite_code TEXT)
RETURNS SETOF public.assignment_group_projects
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid TEXT := public.veylentra_current_uid();
  v_role TEXT := public.veylentra_current_profile_role();
  v_grade TEXT := public.veylentra_current_grade();
  v_section TEXT := public.veylentra_current_section();
  v_school TEXT := public.veylentra_current_school_id();
  v_code TEXT := UPPER(TRIM(COALESCE(p_invite_code, '')));
  v_proj public.assignment_group_projects%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR v_uid = '' THEN
    RAISE EXCEPTION 'Sign in with your school account to join a project.';
  END IF;
  IF v_role IN ('parent', 'guardian') THEN
    RAISE EXCEPTION 'Parent/Guardian accounts cannot join classroom group projects.';
  END IF;

  SELECT * INTO v_proj
  FROM public.assignment_group_projects
  WHERE invite_code = v_code
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No group project matched that invite code.';
  END IF;

  IF v_proj.school_id <> 'default_school' AND v_school <> 'default_school' AND v_proj.school_id <> v_school THEN
    RAISE EXCEPTION 'Project belongs to a different school.';
  END IF;

  IF v_proj.member_uids ? v_uid THEN
    RETURN NEXT v_proj;
    RETURN;
  END IF;

  IF v_proj.visibility = 'private' AND NOT public.veylentra_is_staff() THEN
    IF NOT (v_proj.target_user_uids ? v_uid OR v_proj.created_by = v_uid) THEN
      RAISE EXCEPTION 'This project is private. Ask the creator or faculty to add you.';
    END IF;
  ELSIF v_proj.visibility = 'targeted' AND NOT public.veylentra_is_staff() THEN
    IF NOT (
      v_proj.target_user_uids ? v_uid
      OR (
        (jsonb_array_length(v_proj.target_grades) = 0 OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(v_proj.target_grades) g WHERE LOWER(g) = v_grade))
        AND (jsonb_array_length(v_proj.target_sections) = 0 OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(v_proj.target_sections) s WHERE LOWER(s) = v_section))
      )
    ) THEN
      RAISE EXCEPTION 'You are not in the target audience for this project.';
    END IF;
  ELSIF v_proj.visibility = 'public' AND NOT public.veylentra_is_staff() THEN
    IF LOWER(v_proj.grade) NOT IN ('all', 'all grades', v_grade)
       OR LOWER(v_proj.section) NOT IN ('all', 'all sections', v_section) THEN
      RAISE EXCEPTION 'Project is restricted to % (%).', v_proj.grade, v_proj.section;
    END IF;
  END IF;

  UPDATE public.assignment_group_projects
  SET member_uids = (
        SELECT COALESCE(jsonb_agg(DISTINCT val), '[]'::jsonb)
        FROM jsonb_array_elements_text(COALESCE(member_uids, '[]'::jsonb) || jsonb_build_array(v_uid)) AS t(val)
      ),
      updated_at = NOW()
  WHERE id = v_proj.id
  RETURNING * INTO v_proj;

  RETURN NEXT v_proj;
  RETURN;
END;
$$;

CREATE OR REPLACE FUNCTION public.add_assignment_project_member(p_project_id UUID, p_member_uid TEXT)
RETURNS SETOF public.assignment_group_projects
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid TEXT := public.veylentra_current_uid();
  v_proj public.assignment_group_projects%ROWTYPE;
BEGIN
  SELECT * INTO v_proj FROM public.assignment_group_projects WHERE id = p_project_id LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Project not found.';
  END IF;
  IF v_proj.created_by <> v_uid AND NOT public.veylentra_is_staff() THEN
    RAISE EXCEPTION 'Only the project creator or authorized staff can add members.';
  END IF;

  UPDATE public.assignment_group_projects
  SET member_uids = (
        SELECT COALESCE(jsonb_agg(DISTINCT val), '[]'::jsonb)
        FROM jsonb_array_elements_text(COALESCE(member_uids, '[]'::jsonb) || jsonb_build_array(p_member_uid)) AS t(val)
      ),
      updated_at = NOW()
  WHERE id = p_project_id
  RETURNING * INTO v_proj;

  RETURN NEXT v_proj;
  RETURN;
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_assignment_project_member(p_project_id UUID, p_member_uid TEXT)
RETURNS SETOF public.assignment_group_projects
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid TEXT := public.veylentra_current_uid();
  v_proj public.assignment_group_projects%ROWTYPE;
BEGIN
  SELECT * INTO v_proj FROM public.assignment_group_projects WHERE id = p_project_id LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Project not found.';
  END IF;
  IF p_member_uid = v_proj.created_by THEN
    RAISE EXCEPTION 'The project creator cannot be removed.';
  END IF;
  IF v_proj.created_by <> v_uid AND v_uid <> p_member_uid AND NOT public.veylentra_is_staff() THEN
    RAISE EXCEPTION 'Only the project creator, authorized staff, or the member themselves can remove a member.';
  END IF;

  UPDATE public.assignment_group_projects
  SET member_uids = (
        SELECT COALESCE(jsonb_agg(val), '[]'::jsonb)
        FROM jsonb_array_elements_text(COALESCE(member_uids, '[]'::jsonb)) AS t(val)
        WHERE val <> p_member_uid
      ),
      updated_at = NOW()
  WHERE id = p_project_id
  RETURNING * INTO v_proj;

  RETURN NEXT v_proj;
  RETURN;
END;
$$;

-- ==============================================================================
-- 9. REALTIME PUBLICATION UPDATES (Safe Duplicate-Ignoring)
-- ==============================================================================
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'assignment_group_projects',
    'assignment_ai_artifacts',
    'notebook_records',
    'assignment_submissions'
  ]
  LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I;', t);
    EXCEPTION WHEN duplicate_object THEN
      NULL;
    WHEN undefined_object THEN
      NULL;
    END;
  END LOOP;
END $$;
