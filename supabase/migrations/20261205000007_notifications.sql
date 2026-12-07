-- Prompt 12: Unified Notifications System

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL,
  severity text NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'success', 'warning', 'critical')),
  title text NOT NULL,
  body text,
  link text NULL CHECK (link IS NULL OR link ~ '^/[A-Za-z0-9]'),
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  dedupe_key text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz NULL,
  resolved_at timestamptz NULL,
  resolved_note text NULL
);

CREATE INDEX IF NOT EXISTS notifications_user_created_idx
  ON public.notifications (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS notifications_user_unread_idx
  ON public.notifications (user_id)
  WHERE read_at IS NULL;

CREATE INDEX IF NOT EXISTS notifications_dedupe_unresolved_idx
  ON public.notifications (dedupe_key)
  WHERE dedupe_key IS NOT NULL AND resolved_at IS NULL;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.notifications FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.notifications TO authenticated;
GRANT UPDATE (read_at) ON public.notifications TO authenticated;

DROP POLICY IF EXISTS notifications_select_own ON public.notifications;
CREATE POLICY notifications_select_own
  ON public.notifications
  FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS notifications_update_own_read ON public.notifications;
CREATE POLICY notifications_update_own_read
  ON public.notifications
  FOR UPDATE
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.create_notification(
  p_user_id uuid,
  p_type text,
  p_severity text,
  p_title text,
  p_body text DEFAULT NULL,
  p_link text DEFAULT NULL,
  p_data jsonb DEFAULT '{}'::jsonb,
  p_dedupe_key text DEFAULT NULL,
  p_dedupe_minutes int DEFAULT 10
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  -- Retention cleanup for this user
  DELETE FROM public.notifications
  WHERE user_id = p_user_id
    AND (
      (read_at IS NOT NULL AND created_at < now() - interval '14 days')
      OR created_at < now() - interval '60 days'
    );

  -- Dedupe: skip if same user_id + dedupe_key exists, unresolved, within window
  IF p_dedupe_key IS NOT NULL THEN
    IF EXISTS (
      SELECT 1
      FROM public.notifications
      WHERE user_id = p_user_id
        AND dedupe_key = p_dedupe_key
        AND resolved_at IS NULL
        AND created_at >= now() - make_interval(mins => GREATEST(1, COALESCE(p_dedupe_minutes, 10)))
    ) THEN
      RETURN NULL;
    END IF;
  END IF;

  INSERT INTO public.notifications (
    user_id, type, severity, title, body, link, data, dedupe_key
  )
  VALUES (
    p_user_id, p_type, COALESCE(p_severity, 'info'), p_title, p_body, p_link, COALESCE(p_data, '{}'::jsonb), p_dedupe_key
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_notification(uuid, text, text, text, text, text, jsonb, text, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_notification(uuid, text, text, text, text, text, jsonb, text, int) TO service_role;

CREATE OR REPLACE FUNCTION public.resolve_notifications(
  p_dedupe_key text,
  p_note text
)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count int;
BEGIN
  UPDATE public.notifications
  SET
    resolved_at = now(),
    resolved_note = p_note,
    read_at = COALESCE(read_at, now())
  WHERE dedupe_key = p_dedupe_key
    AND resolved_at IS NULL;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_notifications(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_notifications(text, text) TO service_role;
