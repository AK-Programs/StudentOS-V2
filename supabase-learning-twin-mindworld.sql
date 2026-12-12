-- Veylentra Learning Twin & MindWorld Persistence Schema
-- Run in Supabase SQL Editor. Enforces strict per-student ownership via RLS.

CREATE TABLE IF NOT EXISTS public.learning_twin_goals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  school_id TEXT DEFAULT 'default',
  title TEXT NOT NULL,
  subject TEXT NOT NULL DEFAULT 'General',
  chapter TEXT DEFAULT '',
  target_type TEXT NOT NULL DEFAULT 'mastery',
  target_count INTEGER NOT NULL DEFAULT 1,
  current_count INTEGER NOT NULL DEFAULT 0,
  progress_pct INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'paused')),
  due_date TEXT,
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_learning_twin_goals_user
  ON public.learning_twin_goals (user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.mindworld_user_state (
  user_id TEXT PRIMARY KEY,
  school_id TEXT DEFAULT 'default',
  favorites JSONB NOT NULL DEFAULT '[]'::jsonb,
  concept_notes JSONB NOT NULL DEFAULT '{}'::jsonb,
  saved_paths JSONB NOT NULL DEFAULT '[]'::jsonb,
  personal_maps JSONB NOT NULL DEFAULT '[]'::jsonb,
  custom_connections JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable Row Level Security
ALTER TABLE public.learning_twin_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mindworld_user_state ENABLE ROW LEVEL SECURITY;

-- Strict self-ownership policies (backend service role enforces verified role/guardian/school checks)
DROP POLICY IF EXISTS "Users manage own learning_twin_goals" ON public.learning_twin_goals;
CREATE POLICY "Users manage own learning_twin_goals"
  ON public.learning_twin_goals
  FOR ALL
  USING (auth.uid()::text = user_id)
  WITH CHECK (auth.uid()::text = user_id);

DROP POLICY IF EXISTS "Users manage own mindworld_user_state" ON public.mindworld_user_state;
CREATE POLICY "Users manage own mindworld_user_state"
  ON public.mindworld_user_state
  FOR ALL
  USING (auth.uid()::text = user_id)
  WITH CHECK (auth.uid()::text = user_id);
