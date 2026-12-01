-- =============================================================================
-- Veylentra Whiteboard Complete Upgrade - Additive Supabase SQL Integration
-- Covers:
--   1. Cloud Whiteboard conflict-free revision tracking (whiteboard_documents)
--   2. Veylentra Simulation Laboratory requests (simulation_requests)
--   3. Persistent AI Diagram-to-3D & Custom 3D Models (whiteboard_3d_scenes)
--   4. Whiteboard 3D / SVG Asset Requests alignment (whiteboard_asset_requests)
-- Safe & idempotent: can be executed repeatedly in Supabase SQL Editor.
-- =============================================================================

-- 1. Upgrade whiteboard_documents with integer revision & editor session tracking
ALTER TABLE IF EXISTS public.whiteboard_documents
  ADD COLUMN IF NOT EXISTS revision INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS last_editor_session TEXT,
  ADD COLUMN IF NOT EXISTS updated_by_user_id TEXT;

CREATE INDEX IF NOT EXISTS idx_wb_docs_owner_updated
  ON public.whiteboard_documents (owner_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_wb_docs_school_updated
  ON public.whiteboard_documents (school_id, updated_at DESC);

-- Ensure atomic increment helper for monotonic revision safety if invoked via RPC
CREATE OR REPLACE FUNCTION public.bump_whiteboard_revision()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.revision IS NULL OR NEW.revision <= COALESCE(OLD.revision, 0) THEN
    NEW.revision := COALESCE(OLD.revision, 0) + 1;
  END IF;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_whiteboard_docs_revision ON public.whiteboard_documents;
CREATE TRIGGER trg_whiteboard_docs_revision
  BEFORE UPDATE ON public.whiteboard_documents
  FOR EACH ROW
  EXECUTE FUNCTION public.bump_whiteboard_revision();

-- 2. Veylentra Simulation Laboratory Request Queue
CREATE TABLE IF NOT EXISTS public.simulation_requests (
  id TEXT PRIMARY KEY,
  subject_area TEXT NOT NULL CHECK (subject_area IN ('physics', 'biology', 'chemistry', 'mathematics', 'other')),
  topic TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  academic_level TEXT NOT NULL DEFAULT 'High School',
  target_parameters JSONB NOT NULL DEFAULT '[]'::jsonb,
  requester_id TEXT NOT NULL,
  requester_name TEXT NOT NULL DEFAULT 'User',
  requester_role TEXT NOT NULL DEFAULT 'student',
  school_id TEXT NOT NULL DEFAULT 'school_default',
  school_name TEXT DEFAULT 'StudentOS Academy',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'under_review', 'in_development', 'released', 'rejected')),
  admin_notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sim_req_subject_status
  ON public.simulation_requests (subject_area, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sim_req_school
  ON public.simulation_requests (school_id, requester_id, created_at DESC);

ALTER TABLE public.simulation_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Simulation requests readable by school or owner" ON public.simulation_requests;
CREATE POLICY "Simulation requests readable by school or owner"
  ON public.simulation_requests FOR SELECT
  USING (
    auth.uid()::text = requester_id
    OR school_id = 'school_default'
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id::text = auth.uid()::text
        AND (p.role IN ('super_admin', 'admin', 'teacher') OR p.school_id = simulation_requests.school_id)
    )
  );

DROP POLICY IF EXISTS "Authenticated users can create simulation requests" ON public.simulation_requests;
CREATE POLICY "Authenticated users can create simulation requests"
  ON public.simulation_requests FOR INSERT
  WITH CHECK (auth.role() = 'authenticated' OR auth.role() = 'anon');

DROP POLICY IF EXISTS "Admins or owners can update simulation requests" ON public.simulation_requests;
CREATE POLICY "Admins or owners can update simulation requests"
  ON public.simulation_requests FOR UPDATE
  USING (
    auth.uid()::text = requester_id
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id::text = auth.uid()::text AND p.role IN ('super_admin', 'admin')
    )
  );

-- 3. Persistent Interactive 3D Educational Scenes & AI Diagram-to-3D Objects
CREATE TABLE IF NOT EXISTS public.whiteboard_3d_scenes (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subject TEXT NOT NULL DEFAULT 'Science',
  scene_type TEXT NOT NULL DEFAULT 'science_model',
  source_query TEXT DEFAULT '',
  whiteboard_doc_id TEXT REFERENCES public.whiteboard_documents(id) ON DELETE SET NULL,
  owner_id TEXT NOT NULL,
  school_id TEXT NOT NULL DEFAULT 'school_default',
  scene_data JSONB NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wb_3d_scenes_doc
  ON public.whiteboard_3d_scenes (whiteboard_doc_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_wb_3d_scenes_owner
  ON public.whiteboard_3d_scenes (owner_id, updated_at DESC);

ALTER TABLE public.whiteboard_3d_scenes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "3D scenes readable by owner, school members, or admins" ON public.whiteboard_3d_scenes;
CREATE POLICY "3D scenes readable by owner, school members, or admins"
  ON public.whiteboard_3d_scenes FOR SELECT
  USING (
    auth.uid()::text = owner_id
    OR school_id = 'school_default'
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id::text = auth.uid()::text
        AND (p.role IN ('super_admin', 'admin') OR p.school_id = whiteboard_3d_scenes.school_id)
    )
  );

DROP POLICY IF EXISTS "Users can upsert own 3D scenes" ON public.whiteboard_3d_scenes;
CREATE POLICY "Users can upsert own 3D scenes"
  ON public.whiteboard_3d_scenes FOR ALL
  USING (auth.uid()::text = owner_id OR auth.role() = 'anon')
  WITH CHECK (auth.uid()::text = owner_id OR auth.role() = 'anon');

-- 4. Ensure whiteboard_asset_requests supports completed_model_data & request_type cleanly
CREATE TABLE IF NOT EXISTS public.whiteboard_asset_requests (
  id TEXT PRIMARY KEY,
  request_type TEXT NOT NULL DEFAULT '3d',
  topic TEXT NOT NULL,
  subject TEXT NOT NULL DEFAULT 'General',
  description TEXT DEFAULT '',
  purpose TEXT DEFAULT '',
  grade TEXT DEFAULT '',
  urgency TEXT NOT NULL DEFAULT 'normal',
  requester_id TEXT NOT NULL,
  requester_name TEXT DEFAULT 'User',
  requester_role TEXT DEFAULT 'student',
  school_id TEXT NOT NULL DEFAULT 'school_default',
  school_name TEXT DEFAULT 'StudentOS Academy',
  status TEXT NOT NULL DEFAULT 'Requested',
  notes TEXT DEFAULT '',
  completed_model_data JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE IF EXISTS public.whiteboard_asset_requests
  ADD COLUMN IF NOT EXISTS completed_model_data JSONB,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
