-- Prompt 17b: Login step 1 username existence check (service_role only)

CREATE OR REPLACE FUNCTION public.username_exists(p_username text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE username = lower(trim(COALESCE(p_username, '')))
      AND is_active = true
  );
$$;

REVOKE ALL ON FUNCTION public.username_exists(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.username_exists(text) TO service_role;
