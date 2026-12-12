-- Veylentra Learning Twin Persistence Schema
-- Run in Supabase SQL Editor. Strict self-ownership RLS enforced.

CREATE TABLE IF NOT EXISTS public.learning_twin_goals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  school_id TEXT NOT NULL DEFAULT 'default_school',
  title TEXT NOT NULL,
  subject TEXT NOT NULL DEFAULT 'General Studies',
  chapter TEXT,
  target_type TEXT NOT NULL DEFAULT 'mastery',
  target_count INTEGER NOT NULL DEFAULT 5,
  current_count INTEGER NOT NULL DEFAULT 0,
  progress_pct INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  due_date TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_learning_twin_goals_user ON public.learning_twin_goals (user_id, updated_at DESC);

ALTER TABLE public.learning_twin_goals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own learning_twin_goals" ON public.learning_twin_goals;
CREATE POLICY "Users manage own learning_twin_goals"
  ON public.learning_twin_goals
  FOR ALL
  USING (auth.uid()::text = user_id)
  WITH CHECK (auth.uid()::text = user_id);
