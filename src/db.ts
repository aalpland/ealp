import { supabase } from './supabase';
import {
  AdminAccount,
  AdminMessage,
  AppNotification,
  AppState,
  ArchiveDoc,
  ArchiveRequest,
  AuditEntry,
  Citizen,
  CitizenshipApp,
  CountrySettings,
  Decree,
  Region,
  RenewalRequest,
} from './types';
import { addYearsISO, generateId, nowStamp, todayISO } from './utils';

function client() {
  if (!supabase) {
    throw new Error('Supabase bağlantısı yapılandırılmamış.');
  }
  return supabase;
}

function isMissingTableError(error: any): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    String(error.message || '').includes('schema cache')
  );
}

export async function dbTestConnection(): Promise<{
  ok: boolean;
  errorCode?: string;
  appVersion?: string;
}> {
  if (!supabase) {
    return { ok: false, errorCode: 'SB-CONFIG-MISSING' };
  }
  try {
    const { data, error } = await supabase
      .from('country_settings')
      .select('id, app_version')
      .limit(1);
    if (error) {
      if (error.code === '42703') {
        const fallback = await supabase.from('country_settings').select('id').limit(1);
        if (fallback.error) {
          return {
            ok: false,
            errorCode: fallback.error.code ? `SB-${fallback.error.code}` : 'SB-QUERY-ERR',
          };
        }
        return { ok: true };
      }
      return { ok: false, errorCode: error.code ? `SB-${error.code}` : 'SB-QUERY-ERR' };
    }
    const rawVersion = data?.[0]?.app_version;
    return {
      ok: true,
      appVersion: typeof rawVersion === 'string' && rawVersion.trim() ? rawVersion.trim() : undefined,
    };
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
    birthDate: row.birth_date || '',
    birthPlace: row.birth_place || '',
    region: row.region || '',
    serial: row.serial,
    issueDate: row.issue_date || '',
    expiryDate: row.expiry_date || '',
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

function mapAdminMessage(row: any): AdminMessage {
  return {
    id: row.id,
    senderId: row.sender_id,
    senderName: row.sender_name,
    senderRole: row.sender_role || 'Yetkili',
    content: row.content,
    createdAt: row.created_at,
  };
}

function mapAdmin(row: any): AdminAccount {
  return {
    id: row.id,
    ackn: row.ackn || '',
    displayName: row.display_name,
    roleTitle: row.role_title || 'Yetkili',
    password: row.password || '',
    isSuperAdmin: Boolean(row.is_super_admin),
  };
}

async function logAudit(actor: string, text: string): Promise<void> {
  await client().from('audit_log').insert({
    id: generateId(),
    actor,
    text,
    created_at: nowStamp(),
  });
}

export async function dbLoadAllData(): Promise<AppState> {
  const sb = client();
  const [setRes, regRes, decRes, adRes, ctRes, czRes, rnRes, auRes, msgRes, archRes, archReqRes] = await Promise.all([
    sb.from('country_settings').select('*').eq('id', 1).maybeSingle(),
    sb.from('regions').select('id, name, center').order('name'),
    sb.from('decrees').select('id, title, summary, date, author').order('created_at', { ascending: false }),
    sb.from('admins').select('id, ackn, display_name, role_title, password, is_super_admin').order('created_at'),
    sb.from('citizens').select('*').order('created_at', { ascending: false }),
    sb.from('citizenship_apps').select('*').order('created_at', { ascending: false }),
    sb.from('renewal_requests').select('*').order('created_at', { ascending: false }),
    sb.from('audit_log').select('id, actor, text, created_at').limit(50),
    sb.from('admin_messages').select('*').order('created_at', { ascending: true }).limit(200),
    sb.from('archive_docs').select('*').order('created_at', { ascending: false }).limit(200),
    sb.from('archive_requests').select('*').order('created_at', { ascending: false }).limit(200),
  ]);

  if (setRes.error) throw setRes.error;
  if (regRes.error) throw regRes.error;
  if (decRes.error) throw decRes.error;
  if (adRes.error) throw adRes.error;
  if (ctRes.error) throw ctRes.error;
  if (czRes.error) throw czRes.error;
  if (rnRes.error) throw rnRes.error;
  if (auRes.error) throw auRes.error;
  if (msgRes.error && !isMissingTableError(msgRes.error)) throw msgRes.error;
  if (archRes.error && !isMissingTableError(archRes.error)) throw archRes.error;
  if (archReqRes.error && !isMissingTableError(archReqRes.error)) throw archReqRes.error;

  const auditList: AuditEntry[] = (auRes.data || []).map((l: any) => ({
    id: l.id,
    actor: l.actor,
    text: l.text,
    time: l.created_at,
  }));

  const archiveDocs: ArchiveDoc[] = archRes.error
    ? []
    : (archRes.data || []).map((r: any) => ({
        id: r.id,
        docNo: r.doc_no || '',
        title: r.title,
        category: r.category || 'Genel',
        summary: r.summary || '',
        docDate: r.doc_date || '',
        author: r.author || '',
        createdAt: r.created_at || '',
      }));

  const archiveRequests: ArchiveRequest[] = archReqRes.error
    ? []
    : (archReqRes.data || []).map((r: any) => ({
        ref: r.ref,
        requestType: r.request_type === 'addition' ? 'addition' : 'query',
        requesterName: r.requester_name,
        requesterContact: r.requester_contact || '',
        docNo: r.doc_no || '',
        title: r.title,
        category: r.category || 'Genel',
        queryText: r.query_text || '',
        docDate: r.doc_date || '',
        summary: r.summary || '',
        status: r.status || 'pending',
        decisionNote: r.decision_note || '',
        resultPdfUrl: r.result_pdf_url || '',
        createdAt: r.created_at || '',
      }));

  return {
    settings: mapSettings(setRes.data),
    regions: (regRes.data || []) as Region[],
    decrees: (decRes.data || []) as Decree[],
    admins: (adRes.data || []).map(mapAdmin),
    citizens: (ctRes.data || []).map(mapCitizen),
    citizenshipApps: (czRes.data || []).map(mapCitizenshipApp),
    renewalRequests: (rnRes.data || []).map(mapRenewal),
    auditLog: auditList.reverse(),
    adminMessages: msgRes.error ? [] : (msgRes.data || []).map(mapAdminMessage),
    archiveDocs,
    archiveRequests,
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
    decision_note: '',
    created_at: app.createdAt,
  });
  if (error) throw error;
  await logAudit(app.fullName, `Yeni vatandaşlık başvurusu alındı: ${app.ref}`);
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
    decision_note: '',
    new_serial: '',
    created_at: req.createdAt,
  });
  if (error) throw error;
  await logAudit(req.fullName, `Yeni kimlik yenileme talebi alındı: ${req.ref}`);
}

export async function dbCreateAdmin(
  admin: AdminAccount,
  actor: string,
  citizen?: Citizen,
  approveAppRef?: string
): Promise<void> {
  const sb = client();
  if (citizen) {
    const { error: ctErr } = await sb.from('citizens').upsert(
      {
        ackn: citizen.ackn,
        full_name: citizen.fullName,
        mother_name: citizen.motherName,
        father_name: citizen.fatherName,
        birth_date: citizen.birthDate,
        birth_place: citizen.birthPlace,
        region: citizen.region,
        serial: citizen.serial,
        issue_date: citizen.issueDate,
        expiry_date: citizen.expiryDate,
        profession: citizen.profession,
        one_time_password: citizen.oneTimePassword || '',
        password: citizen.password || '',
        must_change_password: Boolean(citizen.mustChangePassword),
      },
      { onConflict: 'ackn' }
    );
    if (ctErr) throw ctErr;
  }
  if (approveAppRef) {
    const { error: appErr } = await sb
      .from('citizenship_apps')
      .update({
        status: 'approved',
        assigned_ackn: admin.ackn || null,
        decision_note: 'Onaylandı',
      })
      .eq('ref', approveAppRef);
    if (appErr) throw appErr;
  }
  const { error } = await sb.from('admins').insert({
    id: admin.id,
    ackn: admin.ackn || null,
    display_name: admin.displayName,
    role_title: admin.roleTitle,
    password: admin.password,
    is_super_admin: admin.isSuperAdmin,
  });
  if (error) throw error;
  await logAudit(actor, `Yetkili hesap oluşturuldu: ${admin.displayName} (${admin.ackn || ''})`);
}

export async function dbDeleteAllAdmins(actor: string): Promise<void> {
  const { error } = await client().from('admins').delete().neq('id', '');
  if (error) throw error;
  await logAudit(actor, 'Tüm yetkili hesaplar silindi.');
}

export async function dbUpdateAdminPassword(
  id: string,
  newPassword: string,
  actor: string
): Promise<void> {
  const { error } = await client().from('admins').update({ password: newPassword }).eq('id', id);
  if (error) throw error;
  await logAudit(actor, 'Yetkili hesap parolası değiştirildi.');
}

export async function dbConvertAdminToCitizen(
  adminId: string,
  citizen: Citizen,
  actor: string
): Promise<void> {
  const sb = client();
  const { error: ctErr } = await sb.from('citizens').insert({
    ackn: citizen.ackn,
    full_name: citizen.fullName,
    mother_name: citizen.motherName,
    father_name: citizen.fatherName,
    birth_date: citizen.birthDate,
    birth_place: citizen.birthPlace,
    region: citizen.region,
    serial: citizen.serial,
    issue_date: citizen.issueDate,
    expiry_date: citizen.expiryDate,
    profession: citizen.profession,
    one_time_password: citizen.oneTimePassword || '',
    password: citizen.password || '',
    must_change_password: Boolean(citizen.mustChangePassword),
  });
  if (ctErr) throw ctErr;

  const { error: delErr } = await sb.from('admins').delete().eq('id', adminId);
  if (delErr) throw delErr;

  await logAudit(actor, `${citizen.fullName} yetkili hesabı vatandaşa çevrildi. Kimlik No: ${citizen.ackn}`);
}

export async function dbPromoteCitizenToAdmin(
  citizenAckn: string,
  admin: AdminAccount,
  actor: string
): Promise<void> {
  const sb = client();
  const { error: adErr } = await sb.from('admins').insert({
    id: admin.id,
    ackn: admin.ackn || null,
    display_name: admin.displayName,
    role_title: admin.roleTitle,
    password: admin.password,
    is_super_admin: admin.isSuperAdmin,
  });
  if (adErr) throw adErr;

  const { error: delErr } = await sb.from('citizens').delete().eq('ackn', citizenAckn);
  if (delErr) throw delErr;

  await logAudit(actor, `${admin.displayName} (${citizenAckn}) "${admin.roleTitle}" rolüyle yetkili yapıldı.`);
}

export async function dbSaveSettings(settings: CountrySettings, actor: string): Promise<void> {
  const { error } = await client()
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
  await logAudit(actor, 'Ülke temel ayarları güncellendi.');
}

export async function dbAddRegion(region: Region, actor: string): Promise<void> {
  const { error } = await client().from('regions').insert({
    id: region.id,
    name: region.name,
    center: region.center,
  });
  if (error) throw error;
  await logAudit(actor, `Yeni bölge eklendi: ${region.name}`);
}

export async function dbUpdateRegion(
  id: string,
  name: string,
  center: string,
  actor: string
): Promise<void> {
  const { error } = await client()
    .from('regions')
    .update({ name, center })
    .eq('id', id);
  if (error) throw error;
  await logAudit(actor, `Bölge güncellendi: ${name}`);
}

export async function dbDeleteRegion(id: string, name: string, actor: string): Promise<void> {
  const { error } = await client().from('regions').delete().eq('id', id);
  if (error) throw error;
  await logAudit(actor, `Bölge kaldırıldı: ${name}`);
}

export async function dbPublishDecree(decree: Decree): Promise<void> {
  const { error } = await client().from('decrees').insert({
    id: decree.id,
    title: decree.title,
    summary: decree.summary,
    date: decree.date,
    author: decree.author,
  });
  if (error) throw error;
  await logAudit(decree.author, `${decree.id} sayılı kararname yayınlandı.`);
}

export async function dbDeleteDecree(id: string, actor: string): Promise<void> {
  const { error } = await client().from('decrees').delete().eq('id', id);
  if (error) throw error;
  await logAudit(actor, `${id} sayılı kararname kaldırıldı.`);
}

export async function dbApproveCitizenship(
  app: CitizenshipApp,
  ackn: string,
  serial: string,
  otp: string,
  validityYears: number,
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
    expiry_date: addYearsISO(validityYears),
    profession: app.profession || 'Vatandaş',
    one_time_password: otp,
    password: '',
    must_change_password: true,
  });
  if (ctErr) throw ctErr;

  const { error: appErr } = await sb
    .from('citizenship_apps')
    .update({
      status: 'approved',
      assigned_ackn: ackn,
      decision_note: 'Onaylandı',
    })
    .eq('ref', app.ref);
  if (appErr) throw appErr;

  await logAudit(actor, `${app.ref} (${app.fullName}) onaylandı. Atanan kimlik no: ${ackn}`);
  await dbCreateNotification(app.ref, 'Vatandaşlık Başvurusu Onaylandı', `${app.ref} takip kodlu başvurunuz onaylandı. Kimlik numaranız atandı.`);
  await dbCreateNotification(ackn, 'Vatandaşlık Kaydınız Açıldı', `Kimlik numaranız (${ackn}) oluşturuldu ve hesabınız aktif edildi.`);
}

export async function dbUpdateCitizenshipStage(
  ref: string,
  fullName: string,
  stageNote: string,
  actor: string
): Promise<void> {
  const { error } = await client()
    .from('citizenship_apps')
    .update({ decision_note: stageNote })
    .eq('ref', ref);
  if (error) throw error;
  await logAudit(actor, `${ref} (${fullName}) başvuru hareketi güncellendi: ${stageNote}`);
  await dbCreateNotification(ref, 'Başvuru Hareketi Güncellendi', `${ref} takip kodlu başvurunuzun yeni durumu: ${stageNote}`);
}

export async function dbRejectCitizenship(ref: string, fullName: string, actor: string): Promise<void> {
  const { error } = await client()
    .from('citizenship_apps')
    .update({ status: 'rejected', decision_note: `${actor} tarafından reddedildi.` })
    .eq('ref', ref);
  if (error) throw error;
  await logAudit(actor, `${ref} (${fullName}) reddedildi.`);
  await dbCreateNotification(ref, 'Vatandaşlık Başvurusu Reddedildi', `${ref} takip kodlu başvurunuz ${actor} tarafından reddedildi.`);
}

export async function dbDeleteCitizenshipApp(ref: string, fullName: string, actor: string): Promise<void> {
  const { error } = await client()
    .from('citizenship_apps')
    .delete()
    .eq('ref', ref);
  if (error) throw error;
  await logAudit(actor, `${ref} (${fullName}) vatandaşlık başvurusu kaydı silindi.`);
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

  await logAudit(actor, `${req.ref} (${req.fullName}) kimlik yenileme onaylandı. Seri: ${newSerial}`);
  await dbCreateNotification(req.ref, 'Kimlik Yenileme Onaylandı', `${req.ref} takip kodlu yenileme talebiniz onaylandı. Yeni seri: ${newSerial}`);
  await dbCreateNotification(req.ackn, 'Kimlik Bilgileriniz Yenilendi', `Kimlik yenileme talebiniz onaylandı. Yeni seri no: ${newSerial}`);
}

export async function dbRejectRenewal(ref: string, fullName: string, actor: string): Promise<void> {
  const { error } = await client()
    .from('renewal_requests')
    .update({ status: 'rejected', decision_note: `${actor} tarafından reddedildi.` })
    .eq('ref', ref);
  if (error) throw error;
  await logAudit(actor, `${ref} (${fullName}) kimlik yenileme reddedildi.`);
  await dbCreateNotification(ref, 'Kimlik Yenileme Reddedildi', `${ref} takip kodlu yenileme talebiniz ${actor} tarafından reddedildi.`);
}

export async function dbIssueOneTimePassword(
  ackn: string,
  fullName: string,
  otp: string,
  actor: string
): Promise<void> {
  const { error } = await client()
    .from('citizens')
    .update({
      one_time_password: otp,
      must_change_password: true,
    })
    .eq('ackn', ackn);
  if (error) throw error;
  await logAudit(actor, `${fullName} (${ackn}) için tek seferlik şifre oluşturuldu.`);
  await dbCreateNotification(ackn, 'Tek Seferlik Şifre Oluşturuldu', 'Hesabınız için yeni tek seferlik şifre tanımlandı. Girişte kalıcı şifre belirlemeniz gerekir.');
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
  await dbCreateNotification(ackn, 'Şifreniz Güncellendi', 'e-Alp hesabınızın kalıcı şifresi başarıyla güncellendi.');
}

export async function dbDeleteCitizen(ackn: string, fullName: string, actor: string): Promise<void> {
  const { error } = await client().from('citizens').delete().eq('ackn', ackn);
  if (error) throw error;
  await logAudit(actor, `${fullName} (${ackn}) vatandaşlık kaydı silindi.`);
}

export async function dbUpdateCitizenExpiry(
  ackn: string,
  fullName: string,
  expiryDate: string,
  actor: string
): Promise<void> {
  const { error } = await client()
    .from('citizens')
    .update({ expiry_date: expiryDate })
    .eq('ackn', ackn);
  if (error) throw error;
  await logAudit(actor, `${fullName} (${ackn}) son geçerlilik tarihi güncellendi: ${expiryDate}`);
  await dbCreateNotification(ackn, 'Son Geçerlilik Tarihi Güncellendi', `Kimlik son geçerlilik tarihiniz ${expiryDate} olarak güncellendi.`);
}

export async function dbResetAllData(): Promise<void> {
  const sb = client();
  await sb.from('renewal_requests').delete().neq('ref', '');
  await sb.from('citizenship_apps').delete().neq('ref', '');
  await sb.from('citizens').delete().neq('ackn', '');
  await sb.from('admins').delete().neq('id', '');
  await sb.from('regions').delete().neq('id', '');
  await sb.from('decrees').delete().neq('id', '');
  await sb.from('audit_log').delete().neq('id', '');
  await sb.from('admin_messages').delete().neq('id', '');
  await sb.from('notifications').delete().neq('id', '');
  await sb.from('archive_docs').delete().neq('id', '');
  await sb.from('archive_requests').delete().neq('ref', '');
  await sb
    .from('country_settings')
    .update({
      country_name: 'Alp Özgür Cumhuriyeti',
      government_type: 'Özgür Cumhuriyet',
      capital: '',
      currency_name: '',
      currency_code: '',
      motto: '',
      announcement: '',
      tax_rate: 0,
      id_validity_years: 10,
      budget: 0,
      updated_at: new Date().toISOString(),
    })
    .eq('id', 1);
}

export async function dbLoadAdminMessages(): Promise<AdminMessage[]> {
  const { data, error } = await client()
    .from('admin_messages')
    .select('*')
    .order('created_at', { ascending: true })
    .limit(200);
  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
  return (data || []).map(mapAdminMessage);
}

export async function dbSendAdminMessage(msg: AdminMessage): Promise<void> {
  const { error } = await client().from('admin_messages').insert({
    id: msg.id,
    sender_id: msg.senderId,
    sender_name: msg.senderName,
    sender_role: msg.senderRole,
    content: msg.content,
    created_at: msg.createdAt,
  });
  if (error) throw error;
}

export async function dbDeleteAdminMessage(id: string): Promise<void> {
  const { error } = await client().from('admin_messages').delete().eq('id', id);
  if (error) throw error;
}

export async function dbCreateNotification(
  targetKey: string,
  title: string,
  message: string
): Promise<void> {
  const key = targetKey.trim();
  if (!key) return;
  try {
    const { error } = await client().from('notifications').insert({
      id: generateId(),
      target_key: key,
      title,
      message,
      created_at: nowStamp(),
    });
    if (error && !isMissingTableError(error)) {
      console.warn('Notification insert error:', error.message);
    }
  } catch (e) {
    console.warn('Notification insert failed:', e);
  }
}

export async function dbLoadNotifications(targetKeys: string[]): Promise<AppNotification[]> {
  const keys = Array.from(new Set(targetKeys.map((k) => k.trim()).filter(Boolean)));
  if (keys.length === 0) return [];
  const { data, error } = await client()
    .from('notifications')
    .select('*')
    .in('target_key', keys)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
  return (data || []).map((row: any) => ({
    id: row.id,
    targetKey: row.target_key,
    title: row.title,
    message: row.message,
    createdAt: row.created_at,
  }));
}

export async function dbCreateArchiveDoc(doc: ArchiveDoc, actor: string): Promise<void> {
  const { error } = await client().from('archive_docs').insert({
    id: doc.id,
    doc_no: doc.docNo,
    title: doc.title,
    category: doc.category || 'Genel',
    summary: doc.summary,
    doc_date: doc.docDate,
    author: doc.author,
    created_at: doc.createdAt,
  });
  if (error) throw error;
  await logAudit(actor, `Devlet Arşivi belgesi eklendi: ${doc.title}`);
}

export async function dbDeleteArchiveDoc(id: string, title: string, actor: string): Promise<void> {
  const { error } = await client().from('archive_docs').delete().eq('id', id);
  if (error) throw error;
  await logAudit(actor, `Devlet Arşivi belgesi silindi: ${title}`);
}

export async function dbSubmitArchiveRequest(req: ArchiveRequest): Promise<void> {
  const { error } = await client().from('archive_requests').insert({
    ref: req.ref,
    request_type: req.requestType,
    requester_name: req.requesterName,
    requester_contact: req.requesterContact,
    doc_no: req.docNo,
    title: req.title,
    category: req.category || 'Genel',
    query_text: req.queryText,
    doc_date: req.docDate,
    summary: req.summary,
    status: req.status,
    decision_note: req.decisionNote,
    result_pdf_url: req.resultPdfUrl,
    created_at: req.createdAt,
  });
  if (error) throw error;
  await logAudit(
    req.requesterName,
    req.requestType === 'query'
      ? `Yeni Devlet Arşivi sorgu talebi alındı: ${req.ref}`
      : `Yeni Devlet Arşivi ekleme talebi alındı: ${req.ref}`
  );
}

export async function dbCompleteArchiveQuery(
  ref: string,
  title: string,
  pdfUrl: string,
  actor: string
): Promise<void> {
  const note = `${actor} tarafından tamamlandı. Sonuç PDF yüklendi.`;
  const { error } = await client()
    .from('archive_requests')
    .update({
      status: 'approved',
      result_pdf_url: pdfUrl.trim(),
      decision_note: note,
    })
    .eq('ref', ref);
  if (error) throw error;
  await logAudit(actor, `${ref} (${title}) arşiv sorgusu tamamlandı ve PDF yüklendi.`);
  await dbCreateNotification(
    ref,
    'Arşiv Sorgu Sonucu Hazır',
    `${ref} takip kodlu arşiv sorgunuz tamamlandı. Sonuç PDF'ini Başvuru Sorgulama ekranından açabilirsiniz.`
  );
}

export async function dbApproveArchiveAddition(
  req: ArchiveRequest,
  doc: ArchiveDoc,
  actor: string
): Promise<void> {
  const sb = client();
  const { error: docErr } = await sb.from('archive_docs').insert({
    id: doc.id,
    doc_no: doc.docNo,
    title: doc.title,
    category: doc.category || 'Genel',
    summary: doc.summary,
    doc_date: doc.docDate,
    author: doc.author,
    created_at: doc.createdAt,
  });
  if (docErr) throw docErr;

  const note = `${actor} tarafından onaylandı ve Devlet Arşivine eklendi.`;
  const { error: reqErr } = await sb
    .from('archive_requests')
    .update({ status: 'approved', decision_note: note })
    .eq('ref', req.ref);
  if (reqErr) throw reqErr;

  await logAudit(actor, `${req.ref} (${req.title}) arşiv ekleme talebi onaylandı.`);
  await dbCreateNotification(
    req.ref,
    'Arşiv Ekleme Talebi Onaylandı',
    `${req.ref} takip kodlu ekleme talebiniz onaylandı ve Devlet Arşivine kaydedildi.`
  );
}

export async function dbRejectArchiveRequest(
  ref: string,
  title: string,
  actor: string
): Promise<void> {
  const { error } = await client()
    .from('archive_requests')
    .update({ status: 'rejected', decision_note: `${actor} tarafından reddedildi.` })
    .eq('ref', ref);
  if (error) throw error;
  await logAudit(actor, `${ref} (${title}) arşiv talebi reddedildi.`);
  await dbCreateNotification(
    ref,
    'Arşiv Talebi Reddedildi',
    `${ref} takip kodlu Devlet Arşivi talebiniz ${actor} tarafından reddedildi.`
  );
}

export async function dbDeleteArchiveRequest(
  ref: string,
  title: string,
  actor: string
): Promise<void> {
  const { error } = await client().from('archive_requests').delete().eq('ref', ref);
  if (error) throw error;
  await logAudit(actor, `${ref} (${title}) arşiv talebi silindi.`);
}

export async function dbUploadArchivePdf(
  ref: string,
  fileName: string,
  body: ArrayBuffer | Blob | Uint8Array
): Promise<string> {
  const sb = client();
  const safeName = fileName.replace(/[^A-Za-z0-9._-]/g, '_') || 'sonuc.pdf';
  const path = `${ref}-${Date.now()}-${safeName}`;
  const { error } = await sb.storage.from('archive-pdfs').upload(path, body, {
    contentType: 'application/pdf',
    upsert: true,
  });
  if (error) throw error;
  const { data } = sb.storage.from('archive-pdfs').getPublicUrl(path);
  return data.publicUrl;
}
