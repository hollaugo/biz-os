-- Tasks table for agent-generated work items
-- Stores tasks created by AI agents for human review and approval

-- Task status enum (use DO block since CREATE TYPE doesn't support IF NOT EXISTS)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'task_status') THEN
    CREATE TYPE public.task_status AS ENUM (
      'pending',
      'approved',
      'rejected',
      'completed',
      'failed'
    );
  END IF;
END
$$;

-- Task priority enum
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'task_priority') THEN
    CREATE TYPE public.task_priority AS ENUM (
      'low',
      'medium',
      'high',
      'urgent'
    );
  END IF;
END
$$;

-- Agent type enum (extensible for future agents)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'agent_type') THEN
    CREATE TYPE public.agent_type AS ENUM (
      'email_concierge'
    );
  END IF;
END
$$;

-- Tasks table
CREATE TABLE IF NOT EXISTS public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  agent_type public.agent_type NOT NULL,
  status public.task_status NOT NULL DEFAULT 'pending',
  priority public.task_priority NOT NULL DEFAULT 'medium',

  -- Human-readable fields
  title text NOT NULL,
  description text,

  -- Agent-specific metadata (JSON)
  -- For email_concierge: { email_id, from_email, from_name, subject, snippet, category, suggested_reply }
  metadata jsonb NOT NULL DEFAULT '{}',

  -- Execution tracking
  executed_at timestamptz,
  execution_result jsonb,

  -- Timestamps
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS tasks_user_id_idx ON public.tasks (user_id);
CREATE INDEX IF NOT EXISTS tasks_user_status_idx ON public.tasks (user_id, status);
CREATE INDEX IF NOT EXISTS tasks_created_at_idx ON public.tasks (created_at DESC);

-- Auto-update timestamp trigger (use DO block to handle if trigger already exists)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'set_tasks_updated_at'
  ) THEN
    CREATE TRIGGER set_tasks_updated_at
      BEFORE UPDATE ON public.tasks
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
END
$$;
