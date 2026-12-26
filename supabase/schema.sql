-- ============================================================
-- Alp Ozgur Cumhuriyeti (EAlp) - Supabase PostgreSQL Semasi
-- Hayali veri icermez, $ karakteri icermez.
-- ============================================================

DROP TABLE IF EXISTS public.renewal_requests CASCADE;
DROP TABLE IF EXISTS public.citizenship_apps CASCADE;
DROP TABLE IF EXISTS public.citizens CASCADE;
DROP TABLE IF EXISTS public.admins CASCADE;
DROP TABLE IF EXISTS public.regions CASCADE;
DROP TABLE IF EXISTS public.decrees CASCADE;
DROP TABLE IF EXISTS public.admin_messages CASCADE;
DROP TABLE IF EXISTS public.audit_log CASCADE;
DROP TABLE IF EXISTS public.country_settings CASCADE;

CREATE TABLE public.country_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  country_name TEXT NOT NULL DEFAULT 'Alp Özgür Cumhuriyeti',
  government_type TEXT NOT NULL DEFAULT 'Özgür Cumhuriyet',
  capital TEXT NOT NULL DEFAULT '',
  currency_name TEXT NOT NULL DEFAULT '',
  currency_code TEXT NOT NULL DEFAULT '',
  motto TEXT NOT NULL DEFAULT '',
  announcement TEXT NOT NULL DEFAULT '',
  tax_rate NUMERIC(5,2) NOT NULL DEFAULT 0,
  id_validity_years INTEGER NOT NULL DEFAULT 10,
  budget NUMERIC(16,2) NOT NULL DEFAULT 0,
  app_version TEXT NOT NULL DEFAULT '1.3.1',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.country_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE public.regions (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  center TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.admins (
  id TEXT PRIMARY KEY,
  ackn TEXT UNIQUE CHECK (ackn ~ '^[[:alpha:]]+\|[0-9]+$'),
  display_name TEXT NOT NULL,
  role_title TEXT NOT NULL DEFAULT 'Yetkili',
  password TEXT NOT NULL,
  is_super_admin BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.citizens (
  ackn TEXT PRIMARY KEY CHECK (ackn ~ '^[[:alpha:]]+\|[0-9]+$'),
  full_name TEXT NOT NULL,
  mother_name TEXT NOT NULL DEFAULT '',
  father_name TEXT NOT NULL DEFAULT '',
  birth_date TEXT NOT NULL DEFAULT '',
  birth_place TEXT NOT NULL DEFAULT '',
  region TEXT NOT NULL DEFAULT '',
  serial TEXT NOT NULL UNIQUE,
  issue_date TEXT NOT NULL,
  expiry_date TEXT NOT NULL,
  profession TEXT NOT NULL DEFAULT 'Vatandaş',
  one_time_password TEXT NOT NULL DEFAULT '',
  password TEXT NOT NULL DEFAULT '',
  must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.citizenship_apps (
  ref TEXT PRIMARY KEY,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  full_name TEXT NOT NULL,
  mother_name TEXT NOT NULL DEFAULT '',
  father_name TEXT NOT NULL DEFAULT '',
  birth_date TEXT NOT NULL DEFAULT '',
  birth_place TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL,
  profession TEXT NOT NULL DEFAULT '',
  region TEXT NOT NULL,
  statement TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  decision_note TEXT NOT NULL DEFAULT '',
  assigned_ackn TEXT REFERENCES public.citizens(ackn) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE public.renewal_requests (
  ref TEXT PRIMARY KEY,
  ackn TEXT NOT NULL,
  full_name TEXT NOT NULL,
  region TEXT NOT NULL,
  delivery TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  decision_note TEXT NOT NULL DEFAULT '',
  new_serial TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE public.decrees (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  date TEXT NOT NULL,
  author TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.audit_log (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE public.admin_messages (
  id TEXT PRIMARY KEY,
  sender_id TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  sender_role TEXT NOT NULL DEFAULT 'Yetkili',
  content TEXT NOT NULL,
  created_at TEXT NOT NULL
);

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated;

ALTER TABLE public.country_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.regions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.citizens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.citizenship_apps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.renewal_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.decrees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "country_settings_all" ON public.country_settings FOR ALL TO anon, authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "regions_all" ON public.regions FOR ALL TO anon, authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "admins_all" ON public.admins FOR ALL TO anon, authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "citizens_all" ON public.citizens FOR ALL TO anon, authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "citizenship_apps_all" ON public.citizenship_apps FOR ALL TO anon, authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "renewal_requests_all" ON public.renewal_requests FOR ALL TO anon, authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "decrees_all" ON public.decrees FOR ALL TO anon, authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "audit_log_all" ON public.audit_log FOR ALL TO anon, authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "admin_messages_all" ON public.admin_messages FOR ALL TO anon, authenticated USING (TRUE) WITH CHECK (TRUE);

CREATE TABLE IF NOT EXISTS public.notifications (
  id TEXT PRIMARY KEY,
  target_key TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO anon, authenticated;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "notifications_all" ON public.notifications;
CREATE POLICY "notifications_all" ON public.notifications FOR ALL TO anon, authenticated USING (TRUE) WITH CHECK (TRUE);

CREATE TABLE IF NOT EXISTS public.archive_docs (
  id TEXT PRIMARY KEY,
  doc_no TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Genel',
  summary TEXT NOT NULL DEFAULT '',
  doc_date TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.archive_docs TO anon, authenticated;

ALTER TABLE public.archive_docs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "archive_docs_all" ON public.archive_docs;
CREATE POLICY "archive_docs_all" ON public.archive_docs FOR ALL TO anon, authenticated USING (TRUE) WITH CHECK (TRUE);

CREATE TABLE IF NOT EXISTS public.archive_requests (
  ref TEXT PRIMARY KEY,
  request_type TEXT NOT NULL CHECK (request_type IN ('query', 'addition')),
  requester_name TEXT NOT NULL,
  requester_contact TEXT NOT NULL DEFAULT '',
  doc_no TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Genel',
  query_text TEXT NOT NULL DEFAULT '',
  doc_date TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  decision_note TEXT NOT NULL DEFAULT '',
  result_pdf_url TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.archive_requests TO anon, authenticated;

ALTER TABLE public.archive_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "archive_requests_all" ON public.archive_requests;
CREATE POLICY "archive_requests_all" ON public.archive_requests FOR ALL TO anon, authenticated USING (TRUE) WITH CHECK (TRUE);
