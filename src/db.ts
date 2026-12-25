import { supabase } from './supabase';
import {
  AdminAccount,
  AuditEntry,
  Citizen,
  CitizenshipApp,
  CountrySettings,
  Decree,
  Region,
  RenewalRequest,
} from './types';
import { addYearsISO, todayISO } from './utils';

function client() {
  if (!supabase) {
    throw new Error('Supabase bağlantısı yapılandırılmamış (.env dosyasını kontrol edin).');
  }
  return supabase;
}

export async function dbTestConnection(): Promise<{ ok: boolean; errorCode?: string }> {
  if (!supabase) {
    return { ok: false, errorCode: 'SB-CONFIG-MISSING' };
  }
  try {
    const { error } = await supabase.from('country_settings').select('id').limit(1);
    if (error) {
      return { ok: false, errorCode: error.code ? `SB-${error.code}` : 'SB-QUERY-ERR' };
    }
    return { ok: true };
  } catch {
    return { ok: false, errorCode: 'SB-NETWORK-ERR' };
  }
}

function mapSettings(row: any): CountrySettings {
  return {
    countryName: row?.country_name || 'Alp Özgür Cumhuriyeti',
    governmentType: row?.government_type || 'Özgür Cumhuriyet',
    capital: row?.capital || '',
    currencyName: row?.currency_name || '',
    currencyCode: row?.currency_code || '',
    motto: row?.motto || '',
    announcement: row?.announcement || '',
    taxRate: Number(row?.tax_rate ?? 0),
    idValidityYears: Number(row?.id_validity_years ?? 10),
    budget: Number(row?.budget ?? 0),
  };
}

function mapCitizen(row: any): Citizen {
  return {
    ackn: row.ackn,
    fullName: row.full_name,
    motherName: row.mother_name || '',
    fatherName: row.father_name || '',
    birthDate: row.birth_date,
    birthPlace: row.birth_place || '',
    region: row.region,
    serial: row.serial,
    issueDate: row.issue_date,
    expiryDate: row.expiry_date,
    profession: row.profession || 'Vatandaş',
    oneTimePassword: row.one_time_password || '',
    password: row.password || '',
    mustChangePassword: Boolean(row.must_change_password),
  };
}

function mapCitizenshipApp(row: any): CitizenshipApp {
  return {
    ref: row.ref,
    firstName: row.first_name,
    lastName: row.last_name,
    fullName: row.full_name,
    motherName: row.mother_name || '',
    fatherName: row.father_name || '',
    birthDate: row.birth_date,
    birthPlace: row.birth_place || '',
    email: row.email,
    profession: row.profession || '',
    region: row.region,
    statement: row.statement,
    status: row.status,
    createdAt: row.created_at,
    decisionNote: row.decision_note || '',
    assignedAckn: row.assigned_ackn || '',
  };
}

function mapRenewal(row: any): RenewalRequest {
  return {
    ref: row.ref,
    ackn: row.ackn,
    fullName: row.full_name,
    region: row.region,
    delivery: row.delivery,
    notes: row.notes || '',
    status: row.status,
    createdAt: row.created_at,
    decisionNote: row.decision_note || '',
    newSerial: row.new_serial || '',
  };
}

export async function dbLoadPublicData(): Promise<{
  settings: CountrySettings;
  regions: Region[];
  decrees: Decree[];
}> {
  const sb = client();
  const [setRes, regRes, decRes] = await Promise.all([
    sb.from('country_settings').select('*').eq('id', 1).maybeSingle(),
    sb.from('regions').select('id, name, center').order('name'),
    sb.from('decrees').select('id, title, summary, date, author').order('created_at', { ascending: false }),
  ]);

  if (setRes.error) throw setRes.error;
  if (regRes.error) throw regRes.error;
  if (decRes.error) throw decRes.error;

  return {
    settings: mapSettings(setRes.data),
    regions: (regRes.data || []) as Region[],
    decrees: (decRes.data || []) as Decree[],
  };
}

export async function dbLoadAdminData(): Promise<{
  citizens: Citizen[];
  citizenshipApps: CitizenshipApp[];
  renewalRequests: RenewalRequest[];
  admins: AdminAccount[];
  auditLog: AuditEntry[];
}> {
  const sb = client();
  const [ctRes, czRes, rnRes, adRes, auRes] = await Promise.all([
    sb.from('citizens').select('*').order('created_at', { ascending: false }),
    sb.from('citizenship_apps').select('*').order('created_at', { ascending: false }),
    sb.from('renewal_requests').select('*').order('created_at', { ascending: false }),
    sb.from('admins').select('id, ackn, display_name, role_title, is_super_admin').order('created_at'),
    sb.from('audit_log').select('id, actor, text, created_at').order('created_at', { ascending: false }).limit(50),
  ]);

  if (ctRes.error) throw ctRes.error;
  if (czRes.error) throw czRes.error;
  if (rnRes.error) throw rnRes.error;
  if (adRes.error) throw adRes.error;
  if (auRes.error) throw auRes.error;

  return {
    citizens: (ctRes.data || []).map(mapCitizen),
    citizenshipApps: (czRes.data || []).map(mapCitizenshipApp),
    renewalRequests: (rnRes.data || []).map(mapRenewal),
    admins: (adRes.data || []).map((a: any) => ({
      id: a.id,
      ackn: a.ackn || '',
      password: '',
      displayName: a.display_name,
      roleTitle: a.role_title,
      isSuperAdmin: Boolean(a.is_super_admin),
    })),
    auditLog: (auRes.data || []).map((l: any) => ({
      id: l.id,
      actor: l.actor,
      text: l.text,
      time: l.created_at,
    })),
  };
}

export async function dbSubmitCitizenship(app: CitizenshipApp): Promise<void> {
  const { error } = await client().from('citizenship_apps').insert({
    ref: app.ref,
    first_name: app.firstName,
    last_name: app.lastName,
    full_name: app.fullName,
    mother_name: app.motherName,
    father_name: app.fatherName,
    birth_date: app.birthDate,
    birth_place: app.birthPlace,
    email: app.email,
    profession: app.profession,
    region: app.region,
    statement: app.statement,
    status: 'pending',
  });
  if (error) throw error;
}

export async function dbSubmitRenewal(req: RenewalRequest): Promise<void> {
  const { error } = await client().from('renewal_requests').insert({
    ref: req.ref,
    ackn: req.ackn,
    full_name: req.fullName,
    region: req.region,
    delivery: req.delivery,
    notes: req.notes,
    status: 'pending',
  });
  if (error) throw error;
}

export async function dbTrackRequest(query: string): Promise<any> {
  const { data, error } = await client().rpc('track_request', { p_query: query });
  if (error) throw error;
  return data;
}

export async function dbGetCurrentAdmin(): Promise<AdminAccount | null> {
  const { data, error } = await client().rpc('get_current_admin');
  if (error || !data || !data.id) return null;
  return {
    id: data.id,
    ackn: data.ackn || '',
    password: '',
    displayName: data.display_name,
    roleTitle: data.role_title,
    isSuperAdmin: Boolean(data.is_super_admin),
  };
}

export async function dbSignInWithEmail(email: string, password: string): Promise<AdminAccount | null> {
  const { error } = await client().auth.signInWithPassword({ email, password });
  if (error) throw error;
  return dbGetCurrentAdmin();
}

export async function dbSignOut(): Promise<void> {
  await client().auth.signOut();
}

export async function dbSaveSettings(settings: CountrySettings, actor: string): Promise<void> {
  const sb = client();
  const { error } = await sb
    .from('country_settings')
    .update({
      country_name: settings.countryName,
      government_type: settings.governmentType,
      capital: settings.capital,
      currency_name: settings.currencyName,
      currency_code: settings.currencyCode.toUpperCase(),
      motto: settings.motto,
      announcement: settings.announcement,
      tax_rate: settings.taxRate,
      id_validity_years: settings.idValidityYears,
      updated_at: new Date().toISOString(),
    })
    .eq('id', 1);
  if (error) throw error;
  await sb.from('audit_log').insert({ actor, text: 'Ülke temel ayarları güncellendi.' });
}

export async function dbAddRegion(name: string, center: string, actor: string): Promise<void> {
  const sb = client();
  const { error } = await sb.from('regions').insert({ name, center });
  if (error) throw error;
  await sb.from('audit_log').insert({ actor, text: `Yeni bölge eklendi: ${name}` });
}

export async function dbDeleteRegion(id: string, name: string, actor: string): Promise<void> {
  const sb = client();
  const { error } = await sb.from('regions').delete().eq('id', id);
  if (error) throw error;
  await sb.from('audit_log').insert({ actor, text: `Bölge kaldırıldı: ${name}` });
}

export async function dbPublishDecree(decree: Decree): Promise<void> {
  const sb = client();
  const { error } = await sb.from('decrees').insert(decree);
  if (error) throw error;
  await sb.from('audit_log').insert({ actor: decree.author, text: `${decree.id} sayılı kararname yayınlandı.` });
}

export async function dbDeleteDecree(id: string, actor: string): Promise<void> {
  const sb = client();
  const { error } = await sb.from('decrees').delete().eq('id', id);
  if (error) throw error;
  await sb.from('audit_log').insert({ actor, text: `${id} sayılı kararname kaldırıldı.` });
}

export async function dbApproveCitizenship(
  app: CitizenshipApp,
  ackn: string,
  serial: string,
  settings: CountrySettings,
  actor: string
): Promise<void> {
  const sb = client();
  const { error: ctErr } = await sb.from('citizens').insert({
    ackn,
    full_name: app.fullName,
    mother_name: app.motherName,
    father_name: app.fatherName,
    birth_date: app.birthDate,
    birth_place: app.birthPlace,
    region: app.region,
    serial,
    issue_date: todayISO(),
    expiry_date: addYearsISO(settings.idValidityYears),
    profession: app.profession || 'Vatandaş',
  });
  if (ctErr) throw ctErr;

  const { error: appErr } = await sb
    .from('citizenship_apps')
    .update({
      status: 'approved',
      assigned_ackn: ackn,
      decision_note: `${actor} tarafından onaylandı. Kimlik No: ${ackn}`,
    })
    .eq('ref', app.ref);
  if (appErr) throw appErr;

  await sb.from('audit_log').insert({
    actor,
    text: `${app.ref} (${app.fullName}) onaylandı. Kimlik No: ${ackn}`,
  });
}

export async function dbRejectCitizenship(ref: string, fullName: string, actor: string): Promise<void> {
  const sb = client();
  const { error } = await sb
    .from('citizenship_apps')
    .update({ status: 'rejected', decision_note: `${actor} tarafından reddedildi.` })
    .eq('ref', ref);
  if (error) throw error;
  await sb.from('audit_log').insert({ actor, text: `${ref} (${fullName}) reddedildi.` });
}

export async function dbApproveRenewal(
  req: RenewalRequest,
  newSerial: string,
  validityYears: number,
  actor: string
): Promise<void> {
  const sb = client();
  const { error: ctErr } = await sb
    .from('citizens')
    .update({
      serial: newSerial,
      issue_date: todayISO(),
      expiry_date: addYearsISO(validityYears),
    })
    .eq('ackn', req.ackn);
  if (ctErr) throw ctErr;

  const { error: rnErr } = await sb
    .from('renewal_requests')
    .update({
      status: 'approved',
      new_serial: newSerial,
      decision_note: `${actor} tarafından onaylandı. Yeni seri: ${newSerial}`,
    })
    .eq('ref', req.ref);
  if (rnErr) throw rnErr;

  await sb.from('audit_log').insert({
    actor,
    text: `${req.ref} (${req.fullName}) kimlik yenileme onaylandı. Seri: ${newSerial}`,
  });
}

export async function dbRejectRenewal(ref: string, fullName: string, actor: string): Promise<void> {
  const sb = client();
  const { error } = await sb
    .from('renewal_requests')
    .update({ status: 'rejected', decision_note: `${actor} tarafından reddedildi.` })
    .eq('ref', ref);
  if (error) throw error;
  await sb.from('audit_log').insert({ actor, text: `${ref} (${fullName}) kimlik yenileme reddedildi.` });
}

export async function dbIssueOneTimePassword(
  ackn: string,
  fullName: string,
  otp: string,
  actor: string
): Promise<void> {
  const sb = client();
  const { error } = await sb
    .from('citizens')
    .update({
      one_time_password: otp,
      must_change_password: true,
    })
    .eq('ackn', ackn);
  if (error) throw error;
  await sb.from('audit_log').insert({
    actor,
    text: `${fullName} (${ackn}) için tek seferlik şifre oluşturuldu.`,
  });
}

export async function dbSetCitizenPassword(ackn: string, newPassword: string): Promise<void> {
  const { error } = await client()
    .from('citizens')
    .update({
      password: newPassword,
      one_time_password: '',
      must_change_password: false,
    })
    .eq('ackn', ackn);
  if (error) throw error;
}

export async function dbDeleteCitizen(ackn: string, fullName: string, actor: string): Promise<void> {
  const sb = client();
  const { error } = await sb.from('citizens').delete().eq('ackn', ackn);
  if (error) throw error;
  await sb.from('audit_log').insert({
    actor,
    text: `${fullName} (${ackn}) vatandaşlık kaydı silindi.`,
  });
}
