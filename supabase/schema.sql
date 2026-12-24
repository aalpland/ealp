-- ============================================================
-- Alp Özgür Cumhuriyeti (e-Alp) — Supabase PostgreSQL Şeması
-- Hayali veri içermez; tüm bilgiler panelden girilir.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.country_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  country_name TEXT NOT NULL DEFAULT 'Alp Özgür Cumhuriyeti',
  government_type TEXT NOT NULL DEFAULT 'Özgür Cumhuriyet',
  capital TEXT NOT NULL DEFAULT '',
  currency_name TEXT NOT NULL DEFAULT '',
  currency_code TEXT NOT NULL DEFAULT '',
  motto TEXT NOT NULL DEFAULT '',
  announcement TEXT NOT NULL DEFAULT '',
  tax_rate NUMERIC(5,2) NOT NULL DEFAULT 0,
  citizenship_fee NUMERIC(12,2) NOT NULL DEFAULT 0,
  id_validity_years INTEGER NOT NULL DEFAULT 10,
  budget NUMERIC(16,2) NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.country_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.regions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  center TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  role_title TEXT NOT NULL DEFAULT 'Yetkili',
  is_super_admin BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.citizens (
  ackn CHAR(11) PRIMARY KEY CHECK (ackn ~ '^[0-9]{11}$'),
  full_name TEXT NOT NULL,
  birth_date DATE NOT NULL,
  birth_place TEXT NOT NULL DEFAULT '',
  region TEXT NOT NULL,
  serial TEXT NOT NULL UNIQUE,
  issue_date DATE NOT NULL,
  expiry_date DATE NOT NULL,
  profession TEXT NOT NULL DEFAULT 'Vatandaş',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.citizenship_apps (
  ref TEXT PRIMARY KEY,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  full_name TEXT NOT NULL,
  birth_date DATE NOT NULL,
  birth_place TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL,
  profession TEXT NOT NULL DEFAULT '',
  region TEXT NOT NULL,
  type TEXT NOT NULL,
  statement TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  decision_note TEXT NOT NULL DEFAULT '',
  assigned_ackn CHAR(11) REFERENCES public.citizens(ackn) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.renewal_requests (
  ref TEXT PRIMARY KEY,
  ackn CHAR(11) NOT NULL,
  full_name TEXT NOT NULL,
  region TEXT NOT NULL,
  reason TEXT NOT NULL,
  delivery TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  decision_note TEXT NOT NULL DEFAULT '',
  new_serial TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.decrees (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  author TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.country_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.regions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.citizens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.citizenship_apps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.renewal_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.decrees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE SQL
SECURITY DEFINER
STABLE
AS '
  SELECT EXISTS (
    SELECT 1 FROM public.admins WHERE auth_user_id = auth.uid()
  );
';

CREATE POLICY "settings_public_read" ON public.country_settings FOR SELECT USING (TRUE);
CREATE POLICY "regions_public_read" ON public.regions FOR SELECT USING (TRUE);
CREATE POLICY "decrees_public_read" ON public.decrees FOR SELECT USING (TRUE);

CREATE POLICY "cz_public_insert" ON public.citizenship_apps FOR INSERT WITH CHECK (TRUE);
CREATE POLICY "rn_public_insert" ON public.renewal_requests FOR INSERT WITH CHECK (TRUE);

CREATE POLICY "settings_admin_all" ON public.country_settings FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "regions_admin_all" ON public.regions FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "admins_admin_all" ON public.admins FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "citizens_admin_all" ON public.citizens FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "cz_admin_all" ON public.citizenship_apps FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "rn_admin_all" ON public.renewal_requests FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "decrees_admin_all" ON public.decrees FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "audit_admin_all" ON public.audit_log FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE OR REPLACE FUNCTION public.approve_citizenship(
  p_ref TEXT,
  p_ackn CHAR(11),
  p_serial TEXT,
  p_actor TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS '
DECLARE
  v_app public.citizenship_apps%ROWTYPE;
  v_years INTEGER;
  v_fee NUMERIC(12,2);
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION ''Yetkisiz islem'';
  END IF;

  SELECT * INTO v_app FROM public.citizenship_apps WHERE ref = p_ref AND status = ''pending'';
  IF NOT FOUND THEN
    RAISE EXCEPTION ''Bekleyen basvuru bulunamadi'';
  END IF;

  SELECT id_validity_years, citizenship_fee INTO v_years, v_fee FROM public.country_settings WHERE id = 1;

  INSERT INTO public.citizens (ackn, full_name, birth_date, birth_place, region, serial, issue_date, expiry_date, profession)
  VALUES (
    p_ackn,
    v_app.full_name,
    v_app.birth_date,
    v_app.birth_place,
    v_app.region,
    p_serial,
    CURRENT_DATE,
    CURRENT_DATE + make_interval(years => COALESCE(v_years, 10)),
    COALESCE(NULLIF(v_app.profession, ''''), ''Vatandaş'')
  );

  UPDATE public.citizenship_apps
  SET status = ''approved'',
      assigned_ackn = p_ackn,
      decision_note = p_actor || '' tarafından onaylandı. Kimlik No: '' || p_ackn
  WHERE ref = p_ref;

  UPDATE public.country_settings
  SET budget = budget + COALESCE(v_fee, 0),
      updated_at = NOW()
  WHERE id = 1;

  INSERT INTO public.audit_log (actor, text)
  VALUES (p_actor, p_ref || '' ('' || v_app.full_name || '') onaylandı. Kimlik No: '' || p_ackn);
END;
';
