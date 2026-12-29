-- Apply to a Supabase project through its SQL editor or migrations tool.
-- Existing Assignment 5 rows and their biographies are preserved.
BEGIN;

-- A new dashboard project may contain only the workshop's empty UUID draft.
-- Match Assignment 5's integer IDs only when no records need to be converted.
-- A populated UUID table requires a separate, explicit data migration instead.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
    AND table_name = 'users' AND column_name = 'id' AND data_type = 'uuid') THEN
    IF EXISTS (SELECT 1 FROM public.users) THEN
      RAISE EXCEPTION 'Existing UUID users require an explicit data migration; no records were changed' USING ERRCODE = '22023';
    END IF;
    ALTER TABLE public.users ALTER COLUMN id DROP DEFAULT;
    ALTER TABLE public.users ALTER COLUMN id TYPE INTEGER USING NULL::INTEGER;
    CREATE SEQUENCE IF NOT EXISTS public.users_id_seq OWNED BY public.users.id;
    ALTER TABLE public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);
    ALTER TABLE public.users ALTER COLUMN first_name TYPE VARCHAR(80);
    ALTER TABLE public.users ALTER COLUMN last_name TYPE VARCHAR(80);
    ALTER TABLE public.users ALTER COLUMN email TYPE VARCHAR(254);
    ALTER TABLE public.users ALTER COLUMN created_at SET NOT NULL;
    ALTER TABLE public.users ADD COLUMN IF NOT EXISTS bio VARCHAR(500) NOT NULL DEFAULT '';
    ALTER TABLE public.users ADD COLUMN IF NOT EXISTS major VARCHAR(120) NOT NULL DEFAULT '';
    ALTER TABLE public.users ADD COLUMN IF NOT EXISTS graduation_year INTEGER CHECK (graduation_year BETWEEN 1900 AND 2100);
    ALTER TABLE public.users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS public.users (
  id SERIAL PRIMARY KEY,
  first_name VARCHAR(80) NOT NULL CHECK (length(trim(first_name)) > 0),
  last_name VARCHAR(80) NOT NULL CHECK (length(trim(last_name)) > 0),
  email VARCHAR(254) NOT NULL UNIQUE CHECK (email = lower(email)),
  bio VARCHAR(500) NOT NULL DEFAULT '',
  major VARCHAR(120) NOT NULL DEFAULT '',
  graduation_year INTEGER CHECK (graduation_year BETWEEN 1900 AND 2100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE;

CREATE TABLE IF NOT EXISTS public.user_profiles (
  id INTEGER PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  date_of_birth DATE CHECK (date_of_birth >= DATE '1900-01-01' AND date_of_birth <= CURRENT_DATE),
  bio VARCHAR(500) NOT NULL DEFAULT '',
  interests TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(interests) <= 8),
  contact_email VARCHAR(254) NOT NULL DEFAULT ''
);
INSERT INTO public.user_profiles (id, bio)
SELECT id, bio FROM public.users ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.posts (
  id SERIAL PRIMARY KEY,
  author_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  body VARCHAR(1000) NOT NULL CHECK (length(trim(body)) BETWEEN 1 AND 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS posts_author_id_idx ON public.posts(author_id);

CREATE OR REPLACE FUNCTION public.is_admin() RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce((SELECT raw_app_meta_data->>'role' = 'admin' FROM auth.users WHERE id = auth.uid()), false);
$$;

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS directory_read ON public.users;
CREATE POLICY directory_read ON public.users FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS profiles_read ON public.user_profiles;
CREATE POLICY profiles_read ON public.user_profiles FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS posts_read ON public.posts;
CREATE POLICY posts_read ON public.posts FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS posts_create_own ON public.posts;
CREATE POLICY posts_create_own ON public.posts FOR INSERT TO authenticated
WITH CHECK (EXISTS (SELECT 1 FROM public.users WHERE users.id = posts.author_id AND users.auth_user_id = (SELECT auth.uid())));
DROP POLICY IF EXISTS posts_delete_own ON public.posts;
CREATE POLICY posts_delete_own ON public.posts FOR DELETE TO authenticated
USING (public.is_admin() OR EXISTS (SELECT 1 FROM public.users WHERE users.id = posts.author_id AND users.auth_user_id = (SELECT auth.uid())));

-- Restrict columns as well as rows: neither birth dates nor account email addresses
-- are available through direct directory queries, even with a browser publishable key.
REVOKE ALL ON public.users, public.user_profiles, public.posts FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT (id, auth_user_id, first_name, last_name, major, graduation_year, created_at, updated_at) ON public.users TO authenticated;
GRANT SELECT (id, bio, interests, contact_email) ON public.user_profiles TO authenticated;
GRANT SELECT ON public.posts TO authenticated;
GRANT INSERT (author_id, body), DELETE ON public.posts TO authenticated;
GRANT USAGE ON SEQUENCE public.posts_id_seq TO authenticated;

CREATE OR REPLACE FUNCTION public.get_my_profile() RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE result JSONB;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501'; END IF;
  SELECT to_jsonb(u) || jsonb_build_object('user_profiles', to_jsonb(p)) INTO result
  FROM public.users u LEFT JOIN public.user_profiles p ON p.id = u.id WHERE u.auth_user_id = auth.uid();
  RETURN result;
END;
$$;

-- Updating two tables through one RPC makes the write atomic. auth.uid() decides
-- ownership; the caller cannot supply an account ID or change their app role.
CREATE OR REPLACE FUNCTION public.save_my_profile(
  p_first_name TEXT, p_last_name TEXT, p_major TEXT, p_graduation_year INTEGER,
  p_bio TEXT, p_date_of_birth DATE, p_interests TEXT[], p_contact_email TEXT,
  p_user_id INTEGER DEFAULT NULL
) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE account_id UUID := auth.uid(); existing_id INTEGER; saved_id INTEGER; account_email TEXT;
BEGIN
  IF account_id IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501'; END IF;
  SELECT id INTO existing_id FROM public.users WHERE auth_user_id = account_id;
  IF p_user_id IS NULL AND existing_id IS NOT NULL THEN
    RAISE EXCEPTION 'Your account already has a profile' USING ERRCODE = '23505';
  END IF;
  IF p_user_id IS NOT NULL AND (existing_id IS NULL OR existing_id <> p_user_id) THEN
    RAISE EXCEPTION 'You can only edit your own profile' USING ERRCODE = '42501';
  END IF;
  IF p_first_name IS NULL OR p_last_name IS NULL OR length(trim(p_first_name)) NOT BETWEEN 1 AND 80
    OR length(trim(p_last_name)) NOT BETWEEN 1 AND 80 OR length(coalesce(p_major, '')) > 120
    OR length(coalesce(p_bio, '')) > 500 OR cardinality(coalesce(p_interests, '{}')) > 8 THEN
    RAISE EXCEPTION 'Invalid profile details' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(coalesce(p_interests, '{}')) AS item(value)
    WHERE value IS NULL OR length(trim(value)) NOT BETWEEN 1 AND 40) THEN
    RAISE EXCEPTION 'Invalid interests' USING ERRCODE = '22023';
  END IF;
  IF length(coalesce(p_contact_email, '')) > 254 OR
    (coalesce(p_contact_email, '') <> '' AND p_contact_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') THEN
    RAISE EXCEPTION 'Invalid contact email' USING ERRCODE = '22023';
  END IF;
  SELECT lower(email) INTO account_email FROM auth.users WHERE id = account_id;
  IF p_user_id IS NULL THEN
    INSERT INTO public.users (auth_user_id, first_name, last_name, email, major, graduation_year)
    VALUES (account_id, trim(p_first_name), trim(p_last_name), account_email, coalesce(p_major, ''), p_graduation_year)
    RETURNING id INTO saved_id;
  ELSE
    UPDATE public.users SET first_name = trim(p_first_name), last_name = trim(p_last_name),
      major = coalesce(p_major, ''), graduation_year = p_graduation_year, updated_at = NOW()
    WHERE id = p_user_id RETURNING id INTO saved_id;
  END IF;
  INSERT INTO public.user_profiles (id, date_of_birth, bio, interests, contact_email)
  VALUES (saved_id, p_date_of_birth, coalesce(p_bio, ''), coalesce(p_interests, '{}'), coalesce(p_contact_email, ''))
  ON CONFLICT (id) DO UPDATE SET date_of_birth = EXCLUDED.date_of_birth, bio = EXCLUDED.bio,
    interests = EXCLUDED.interests, contact_email = EXCLUDED.contact_email;
  RETURN public.get_my_profile();
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_profile(p_user_id INTEGER) RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE owner_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501'; END IF;
  SELECT auth_user_id INTO owner_id FROM public.users WHERE id = p_user_id;
  IF NOT FOUND THEN RETURN false; END IF;
  IF owner_id IS DISTINCT FROM auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'You can only delete your own profile' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.users WHERE id = p_user_id;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.is_admin(), public.get_my_profile(), public.delete_profile(INTEGER),
  public.save_my_profile(TEXT, TEXT, TEXT, INTEGER, TEXT, DATE, TEXT[], TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin(), public.get_my_profile(), public.delete_profile(INTEGER),
  public.save_my_profile(TEXT, TEXT, TEXT, INTEGER, TEXT, DATE, TEXT[], TEXT, INTEGER) TO authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
