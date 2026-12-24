-- ============================================================
-- Alp Özgür Cumhuriyeti (e-Alp) — Tüm Supabase Sorguları & RPC
-- Hayali veri içermez ve $ karakteri içermez.
-- ============================================================

CREATE OR REPLACE FUNCTION public.track_request(p_query TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
AS '
DECLARE
  v_q TEXT := UPPER(BTRIM(p_query));
  v_cz public.citizenship_apps%ROWTYPE;
  v_rn public.renewal_requests%ROWTYPE;
  v_ct public.citizens%ROWTYPE;
BEGIN
  IF v_q = '''' THEN
    RETURN jsonb_build_object(''kind'', ''none'');
  END IF;

  SELECT * INTO v_cz
  FROM public.citizenship_apps
  WHERE UPPER(ref) = v_q OR assigned_ackn = v_q
  LIMIT 1;

  IF FOUND THEN
    IF v_cz.assigned_ackn IS NOT NULL THEN
      SELECT * INTO v_ct FROM public.citizens WHERE ackn = v_cz.assigned_ackn;
      RETURN jsonb_build_object(
        ''kind'', ''citizenship'',
        ''application'', to_jsonb(v_cz),
        ''citizen'', to_jsonb(v_ct)
      );
    END IF;
    RETURN jsonb_build_object(
      ''kind'', ''citizenship'',
      ''application'', to_jsonb(v_cz),
      ''citizen'', NULL
    );
  END IF;

  SELECT * INTO v_rn
  FROM public.renewal_requests
  WHERE UPPER(ref) = v_q
  LIMIT 1;

  IF FOUND THEN
    SELECT * INTO v_ct FROM public.citizens WHERE ackn = v_rn.ackn;
    RETURN jsonb_build_object(
      ''kind'', ''renewal'',
      ''request'', to_jsonb(v_rn),
      ''citizen'', CASE WHEN v_rn.status = ''approved'' THEN to_jsonb(v_ct) ELSE NULL END
    );
  END IF;

  SELECT * INTO v_ct
  FROM public.citizens
  WHERE ackn = v_q
  LIMIT 1;

  IF FOUND THEN
    RETURN jsonb_build_object(
      ''kind'', ''citizen'',
      ''citizen'', to_jsonb(v_ct)
    );
  END IF;

  RETURN jsonb_build_object(''kind'', ''none'');
END;
';

CREATE OR REPLACE FUNCTION public.get_current_admin()
RETURNS public.admins
LANGUAGE SQL
SECURITY DEFINER
STABLE
AS '
  SELECT * FROM public.admins WHERE auth_user_id = auth.uid() LIMIT 1;
';

CREATE OR REPLACE FUNCTION public.reject_citizenship(
  p_ref TEXT,
  p_note TEXT DEFAULT ''
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS '
DECLARE
  v_admin public.admins%ROWTYPE;
  v_app public.citizenship_apps%ROWTYPE;
BEGIN
  SELECT * INTO v_admin FROM public.admins WHERE auth_user_id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION ''Yetkisiz işlem'';
  END IF;

  SELECT * INTO v_app FROM public.citizenship_apps WHERE ref = p_ref AND status = ''pending'';
  IF NOT FOUND THEN
    RAISE EXCEPTION ''Bekleyen vatandaşlık başvurusu bulunamadı'';
  END IF;

  UPDATE public.citizenship_apps
  SET status = ''rejected'',
      decision_note = COALESCE(NULLIF(BTRIM(p_note), ''''), v_admin.display_name || '' tarafından reddedildi.'')
  WHERE ref = p_ref;

  INSERT INTO public.audit_log (actor, text)
  VALUES (v_admin.display_name, p_ref || '' ('' || v_app.full_name || '') reddedildi.'');
END;
';

CREATE OR REPLACE FUNCTION public.approve_renewal(
  p_ref TEXT,
  p_new_serial TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS '
DECLARE
  v_admin public.admins%ROWTYPE;
  v_req public.renewal_requests%ROWTYPE;
  v_years INTEGER;
  v_expiry DATE;
BEGIN
  SELECT * INTO v_admin FROM public.admins WHERE auth_user_id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION ''Yetkisiz işlem'';
  END IF;

  SELECT * INTO v_req FROM public.renewal_requests WHERE ref = p_ref AND status = ''pending'';
  IF NOT FOUND THEN
    RAISE EXCEPTION ''Bekleyen kimlik yenileme talebi bulunamadı'';
  END IF;

  SELECT id_validity_years INTO v_years FROM public.country_settings WHERE id = 1;
  v_expiry := CURRENT_DATE + make_interval(years => COALESCE(v_years, 10));

  UPDATE public.citizens
  SET serial = p_new_serial,
      issue_date = CURRENT_DATE,
      expiry_date = v_expiry
  WHERE ackn = v_req.ackn;

  UPDATE public.renewal_requests
  SET status = ''approved'',
      new_serial = p_new_serial,
      decision_note = v_admin.display_name || '' tarafından onaylandı. Yeni seri: '' || p_new_serial
  WHERE ref = p_ref;

  INSERT INTO public.audit_log (actor, text)
  VALUES (v_admin.display_name, p_ref || '' ('' || v_req.full_name || '') kimlik yenileme onaylandı. Seri: '' || p_new_serial);
END;
';

CREATE OR REPLACE FUNCTION public.reject_renewal(
  p_ref TEXT,
  p_note TEXT DEFAULT ''
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS '
DECLARE
  v_admin public.admins%ROWTYPE;
  v_req public.renewal_requests%ROWTYPE;
BEGIN
  SELECT * INTO v_admin FROM public.admins WHERE auth_user_id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION ''Yetkisiz işlem'';
  END IF;

  SELECT * INTO v_req FROM public.renewal_requests WHERE ref = p_ref AND status = ''pending'';
  IF NOT FOUND THEN
    RAISE EXCEPTION ''Bekleyen kimlik yenileme talebi bulunamadı'';
  END IF;

  UPDATE public.renewal_requests
  SET status = ''rejected'',
      decision_note = COALESCE(NULLIF(BTRIM(p_note), ''''), v_admin.display_name || '' tarafından reddedildi.'')
  WHERE ref = p_ref;

  INSERT INTO public.audit_log (actor, text)
  VALUES (v_admin.display_name, p_ref || '' ('' || v_req.full_name || '') kimlik yenileme reddedildi.'');
END;
';

CREATE OR REPLACE FUNCTION public.get_dashboard_stats()
RETURNS JSONB
LANGUAGE SQL
SECURITY DEFINER
STABLE
AS '
  SELECT jsonb_build_object(
    ''total_citizens'', (SELECT COUNT(*) FROM public.citizens),
    ''pending_citizenship'', (SELECT COUNT(*) FROM public.citizenship_apps WHERE status = ''pending''),
    ''pending_renewals'', (SELECT COUNT(*) FROM public.renewal_requests WHERE status = ''pending''),
    ''total_regions'', (SELECT COUNT(*) FROM public.regions),
    ''budget'', (SELECT budget FROM public.country_settings WHERE id = 1),
    ''currency_code'', (SELECT currency_code FROM public.country_settings WHERE id = 1),
    ''capital'', (SELECT capital FROM public.country_settings WHERE id = 1)
  );
';

CREATE OR REPLACE FUNCTION public.update_country_settings(
  p_country_name TEXT,
  p_government_type TEXT,
  p_capital TEXT,
  p_currency_name TEXT,
  p_currency_code TEXT,
  p_motto TEXT,
  p_announcement TEXT,
  p_tax_rate NUMERIC,
  p_citizenship_fee NUMERIC,
  p_id_validity_years INTEGER
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS '
DECLARE
  v_admin public.admins%ROWTYPE;
BEGIN
  SELECT * INTO v_admin FROM public.admins WHERE auth_user_id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION ''Yetkisiz işlem'';
  END IF;

  UPDATE public.country_settings
  SET country_name = COALESCE(NULLIF(BTRIM(p_country_name), ''''), country_name),
      government_type = COALESCE(NULLIF(BTRIM(p_government_type), ''''), government_type),
      capital = BTRIM(COALESCE(p_capital, '''')),
      currency_name = BTRIM(COALESCE(p_currency_name, '''')),
      currency_code = UPPER(BTRIM(COALESCE(p_currency_code, ''''))),
      motto = BTRIM(COALESCE(p_motto, '''')),
      announcement = BTRIM(COALESCE(p_announcement, '''')),
      tax_rate = COALESCE(p_tax_rate, 0),
      citizenship_fee = COALESCE(p_citizenship_fee, 0),
      id_validity_years = GREATEST(1, COALESCE(p_id_validity_years, 10)),
      updated_at = NOW()
  WHERE id = 1;

  INSERT INTO public.audit_log (actor, text)
  VALUES (v_admin.display_name, ''Ülke temel ayarları güncellendi.'');
END;
';

CREATE OR REPLACE FUNCTION public.reset_all_data()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS '
DECLARE
  v_admin public.admins%ROWTYPE;
BEGIN
  SELECT * INTO v_admin FROM public.admins WHERE auth_user_id = auth.uid() AND is_super_admin = TRUE;
  IF NOT FOUND THEN
    RAISE EXCEPTION ''Bu işlem için kurucu yönetici yetkisi gerekir'';
  END IF;

  DELETE FROM public.renewal_requests;
  DELETE FROM public.citizenship_apps;
  DELETE FROM public.citizens;
  DELETE FROM public.decrees;
  DELETE FROM public.regions;
  DELETE FROM public.audit_log;

  UPDATE public.country_settings
  SET capital = '''',
      currency_name = '''',
      currency_code = '''',
      motto = '''',
      announcement = '''',
      tax_rate = 0,
      citizenship_fee = 0,
      id_validity_years = 10,
      budget = 0,
      updated_at = NOW()
  WHERE id = 1;
END;
';
