import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { createEmptyState } from './src/storage';
import {
  dbAddRegion,
  dbApproveCitizenship,
  dbApproveRenewal,
  dbConvertAdminToCitizen,
  dbCreateAdmin,
  dbDeleteAllAdmins,
  dbDeleteCitizen,
  dbDeleteCitizenshipApp,
  dbUpdateCitizenExpiry,
  dbDeleteDecree,
  dbDeleteRegion,
  dbIssueOneTimePassword,
  dbLoadAllData,
  dbPromoteCitizenToAdmin,
  dbPublishDecree,
  dbRejectCitizenship,
  dbRejectRenewal,
  dbResetAllData,
  dbSaveSettings,
  dbSetCitizenPassword,
  dbSubmitCitizenship,
  dbSubmitRenewal,
  dbTestConnection,
  dbUpdateAdminPassword,
  dbUpdateCitizenshipStage,
  dbDeleteAdminMessage,
  dbLoadAdminMessages,
  dbLoadNotifications,
  dbSendAdminMessage,
  dbUpdateRegion,
  dbCreateArchiveDoc,
  dbDeleteArchiveDoc,
  dbSubmitArchiveRequest,
  dbCompleteArchiveQuery,
  dbApproveArchiveAddition,
  dbRejectArchiveRequest,
  dbDeleteArchiveRequest,
} from './src/db';
import { ensurePhoneNotificationPermission, sendLocalPhoneNotification } from './src/notify';
import {
  AdminAccount,
  AdminMessage,
  AdminTab,
  AppNotification,
  AppState,
  AppView,
  ArchiveDoc,
  ArchiveRequest,
  Citizen,
  CitizenshipApp,
  RenewalRequest,
  RequestStatus,
} from './src/types';
import {
  addYearsISO,
  generateId,
  generateOneTimePassword,
  generateRef,
  nowStamp,
  todayISO,
} from './src/utils';

import appConfig from './app.json';

const APP_VERSION = appConfig.expo.version || '1.0.0';
const UPDATE_URL = 'https://alpland-ealp.vercel.app';

const CITIZENSHIP_STEPS = [
  'Beklemede',
  'Onaylandı',
  'Kimlik basılıyor',
  'Basım tamamlandı. İş günleri içerisinde Alpland-Xonia-Superior bölgesindeki binalardan teslim alabilirsiniz.',
];

function getCitizenshipStageIndex(status: RequestStatus, note?: string): number {
  if (status === 'pending') return 0;
  if (status === 'rejected') return -1;
  const text = (note || '').toLowerCase();
  if (text.includes('basım tamamlandı') || text.includes('basim tamamlandi')) return 3;
  if (text.includes('kimlik basılıyor') || text.includes('kimlik basiliyor')) return 2;
  return 1;
}

function isVersionOlder(current: string, latest: string): boolean {
  const curParts = current.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const latParts = latest.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const maxLen = Math.max(curParts.length, latParts.length);
  for (let i = 0; i < maxLen; i += 1) {
    const c = curParts[i] ?? 0;
    const l = latParts[i] ?? 0;
    if (c < l) return true;
    if (c > l) return false;
  }
  return false;
}

const ID_NUMBER_REGEX = /^[A-Za-zÇĞİÖŞÜçğıöşü]+\|\d+$/;

const DELIVERY_OPTIONS = [
  'Nüfus Müdürlüğünden Teslim',
];

export default function App() {
  const { width } = useWindowDimensions();
  const isWide = width >= 860;

  const [state, setState] = useState<AppState>(createEmptyState);
  const [hydrated, setHydrated] = useState(false);
  const [supabaseErrorCode, setSupabaseErrorCode] = useState<string | null>(null);
  const [updateRequiredVersion, setUpdateRequiredVersion] = useState<string | null>(null);

  const [view, setView] = useState<AppView>('home');
  const [adminTab, setAdminTab] = useState<AdminTab>('overview');
  const [currentUser, setCurrentUser] = useState<AdminAccount | null>(null);
  const [currentCitizen, setCurrentCitizen] = useState<Citizen | null>(null);
  const [adminViewAsCitizen, setAdminViewAsCitizen] = useState(false);
  const [newCitizenPassword, setNewCitizenPassword] = useState('');
  const [citizenCurrentPass, setCitizenCurrentPass] = useState('');
  const [citizenNewPass, setCitizenNewPass] = useState('');
  const [adminCurrentPass, setAdminCurrentPass] = useState('');
  const [adminNewPass, setAdminNewPass] = useState('');
  const [convertAdminAckns, setConvertAdminAckns] = useState<Record<string, string>>({});
  const [convertAdminSerials, setConvertAdminSerials] = useState<Record<string, string>>({});

  // Toast / feedback banner
  const [banner, setBanner] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(
    null
  );

  // Modal state
  const [modalContent, setModalContent] = useState<{
    title: string;
    body: React.ReactNode;
  } | null>(null);

  // Citizenship Form
  const [czFirstName, setCzFirstName] = useState('');
  const [czLastName, setCzLastName] = useState('');
  const [czBirthPlace, setCzBirthPlace] = useState('');
  const [czMotherName, setCzMotherName] = useState('');
  const [czFatherName, setCzFatherName] = useState('');
  const [czEmail, setCzEmail] = useState('');
  const [czProfession, setCzProfession] = useState('');
  const [czRegion, setCzRegion] = useState('');
  const [czStatement, setCzStatement] = useState('');

  // ID Renewal Form
  const [rnAckn, setRnAckn] = useState('');
  const [rnFullName, setRnFullName] = useState('');
  const [rnRegion, setRnRegion] = useState('');
  const [rnDelivery, setRnDelivery] = useState(DELIVERY_OPTIONS[0]);
  const [rnNotes, setRnNotes] = useState('');

  // Track Lookup
  const [trackInput, setTrackInput] = useState('');
  const [portalSearch, setPortalSearch] = useState('');
  const [archiveSearch, setArchiveSearch] = useState('');
  const [archiveCategory, setArchiveCategory] = useState('Tümü');
  const [archDocNo, setArchDocNo] = useState('');
  const [archTitle, setArchTitle] = useState('');
  const [archCategory, setArchCategory] = useState('');
  const [archDate, setArchDate] = useState('');
  const [archSummary, setArchSummary] = useState('');
  const [archiveMode, setArchiveMode] = useState<'browse' | 'query' | 'addition'>('browse');
  const [arReqName, setArReqName] = useState('');
  const [arReqContact, setArReqContact] = useState('');
  const [arQueryTitle, setArQueryTitle] = useState('');
  const [arQueryText, setArQueryText] = useState('');
  const [arAddDocNo, setArAddDocNo] = useState('');
  const [arAddCategory, setArAddCategory] = useState('');
  const [arAddTitle, setArAddTitle] = useState('');
  const [arAddDate, setArAddDate] = useState('');
  const [arAddSummary, setArAddSummary] = useState('');
  const [arPdfUrls, setArPdfUrls] = useState<Record<string, string>>({});
  const [trackResult, setTrackResult] = useState<{
    kind: 'citizenship' | 'renewal' | 'archive' | 'citizen' | 'none';
    cz?: CitizenshipApp;
    rn?: RenewalRequest;
    ar?: ArchiveRequest;
    ct?: Citizen;
    query?: string;
  } | null>(null);

  // Admin Login / First-time Setup
  const [setupRef, setSetupRef] = useState('');
  const [setupAckn, setSetupAckn] = useState('');
  const [setupSerial, setSetupSerial] = useState('');
  const [setupRole, setSetupRole] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [loginId, setLoginId] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Admin Filters & Search
  const [czFilter, setCzFilter] = useState<'all' | RequestStatus>('all');
  const [rnFilter, setRnFilter] = useState<'all' | RequestStatus>('all');
  const [registrySearch, setRegistrySearch] = useState('');
  const [approvalAckns, setApprovalAckns] = useState<Record<string, string>>({});
  const [approvalSerials, setApprovalSerials] = useState<Record<string, string>>({});
  const [renewalSerials, setRenewalSerials] = useState<Record<string, string>>({});

  // Admin Country Settings Draft
  const [setCountryName, setSetCountryName] = useState('');
  const [setGovType, setSetGovType] = useState('');
  const [setCapital, setSetCapital] = useState('');
  const [setCurrencyName, setSetCurrencyName] = useState('');
  const [setCurrencyCode, setSetCurrencyCode] = useState('');
  const [setMotto, setSetMotto] = useState('');
  const [setAnnouncement, setSetAnnouncement] = useState('');
  const [setTaxRate, setSetTaxRate] = useState('0');
  const [setValidity, setSetValidity] = useState('10');

  // Add Region
  const [newRegionName, setNewRegionName] = useState('');
  const [newRegionCenter, setNewRegionCenter] = useState('');
  const [editingRegionId, setEditingRegionId] = useState<string | null>(null);
  const [editRegionName, setEditRegionName] = useState('');
  const [editRegionCenter, setEditRegionCenter] = useState('');

  // Add Decree
  const [newDecreeTitle, setNewDecreeTitle] = useState('');
  const [newDecreeSummary, setNewDecreeSummary] = useState('');

  // Add Additional Admin
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminAckn, setNewAdminAckn] = useState('');
  const [newAdminSerial, setNewAdminSerial] = useState('');
  const [newAdminRole, setNewAdminRole] = useState('');
  const [newAdminPass, setNewAdminPass] = useState('');
  const [promoteCitizenRoles, setPromoteCitizenRoles] = useState<Record<string, string>>({});
  const [editCitizenExpiries, setEditCitizenExpiries] = useState<Record<string, string>>({});
  const [chatDraft, setChatDraft] = useState('');
  const [chatSending, setChatSending] = useState(false);

  async function initializeApp() {
    setHydrated(false);
    setSupabaseErrorCode(null);
    setUpdateRequiredVersion(null);
    const health = await dbTestConnection();
    if (!health.ok) {
      setSupabaseErrorCode(health.errorCode || 'SB-CONN-ERR');
      setHydrated(true);
      return;
    }
    if (
      Platform.OS === 'android' &&
      health.appVersion &&
      isVersionOlder(APP_VERSION, health.appVersion)
    ) {
      setUpdateRequiredVersion(health.appVersion);
      setHydrated(true);
      return;
    }
    try {
      const all = await dbLoadAllData();
      setState(all);
      syncSettingsDraft(all);
    } catch (err: any) {
      setSupabaseErrorCode(err?.code ? `SB-${err.code}` : 'SB-LOAD-ERR');
    } finally {
      setHydrated(true);
    }
  }

  useEffect(() => {
    initializeApp();
  }, []);

  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), 3500);
    return () => clearTimeout(t);
  }, [banner]);

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [trackNotifications, setTrackNotifications] = useState<AppNotification[]>([]);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const notifInitializedRef = useRef(false);

  useEffect(() => {
    const targetAckn = currentCitizen?.ackn || currentUser?.ackn || '';
    if (!targetAckn) {
      setNotifications([]);
      seenNotifIdsRef.current = new Set();
      notifInitializedRef.current = false;
      return;
    }
    let cancelled = false;
    ensurePhoneNotificationPermission().catch(() => {});
    const refreshNotifications = () => {
      dbLoadNotifications([targetAckn])
        .then((items) => {
          if (cancelled) return;
          if (!notifInitializedRef.current) {
            seenNotifIdsRef.current = new Set(items.map((n) => n.id));
            notifInitializedRef.current = true;
          } else {
            const newest = items.find((n) => !seenNotifIdsRef.current.has(n.id));
            if (newest) {
              showToast(`${newest.title}: ${newest.message}`, 'info');
              sendLocalPhoneNotification(newest.title, newest.message).catch(() => {});
            }
            items.forEach((n) => seenNotifIdsRef.current.add(n.id));
          }
          setNotifications(items);
        })
        .catch(() => {});
    };
    refreshNotifications();
    const timer = setInterval(refreshNotifications, 5000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [currentCitizen?.ackn, currentUser?.ackn]);

  useEffect(() => {
    if (!currentUser || adminTab !== 'chat') return;
    let cancelled = false;
    const refreshMessages = () => {
      dbLoadAdminMessages()
        .then((msgs) => {
          if (!cancelled) {
            setState((prev) => ({ ...prev, adminMessages: msgs }));
          }
        })
        .catch(() => {});
    };
    refreshMessages();
    const timer = setInterval(refreshMessages, 5000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [currentUser, adminTab]);

  function handleRefreshChat() {
    dbLoadAdminMessages()
      .then((msgs) => setState((prev) => ({ ...prev, adminMessages: msgs })))
      .catch((e: any) => showToast(`Sohbet yenileme hatası: ${e?.message || e}`, 'error'));
  }

  async function handleSendChatMessage() {
    if (!currentUser || chatSending) return;
    const content = chatDraft.trim();
    if (!content) return;
    const msg: AdminMessage = {
      id: generateId(),
      senderId: currentUser.id,
      senderName: currentUser.displayName,
      senderRole: currentUser.roleTitle || 'Yetkili',
      content,
      createdAt: nowStamp(),
    };
    setChatSending(true);
    setChatDraft('');
    setState((prev) => ({ ...prev, adminMessages: [...prev.adminMessages, msg] }));
    try {
      await dbSendAdminMessage(msg);
    } catch (e: any) {
      setState((prev) => ({
        ...prev,
        adminMessages: prev.adminMessages.filter((m) => m.id !== msg.id),
      }));
      setChatDraft(content);
      showToast(`Mesaj gönderilemedi: ${e?.message || e}`, 'error');
    } finally {
      setChatSending(false);
    }
  }

  async function handleDeleteChatMessage(id: string) {
    if (!currentUser) return;
    setState((prev) => ({
      ...prev,
      adminMessages: prev.adminMessages.filter((m) => m.id !== id),
    }));
    try {
      await dbDeleteAdminMessage(id);
    } catch (e: any) {
      showToast(`Mesaj silinemedi: ${e?.message || e}`, 'error');
      handleRefreshChat();
    }
  }

  function syncSettingsDraft(s: AppState) {
    setSetCountryName(s.settings.countryName);
    setSetGovType(s.settings.governmentType);
    setSetCapital(s.settings.capital);
    setSetCurrencyName(s.settings.currencyName);
    setSetCurrencyCode(s.settings.currencyCode);
    setSetMotto(s.settings.motto);
    setSetAnnouncement(s.settings.announcement);
    setSetTaxRate(String(s.settings.taxRate));
    setSetValidity(String(s.settings.idValidityYears));
  }

  function showToast(text: string, type: 'success' | 'error' | 'info' = 'info') {
    setBanner({ text, type });
  }

  function appendAudit(prev: AppState, actor: string, text: string) {
    return [
      { id: generateId(), time: nowStamp(), actor, text },
      ...prev.auditLog.slice(0, 49),
    ];
  }

  const pendingCzCount = useMemo(
    () => state.citizenshipApps.filter((a) => a.status === 'pending').length,
    [state.citizenshipApps]
  );

  const pendingRnCount = useMemo(
    () => state.renewalRequests.filter((r) => r.status === 'pending').length,
    [state.renewalRequests]
  );

  const currencyLabel = state.settings.currencyCode || state.settings.currencyName || 'Birim';

  // Submit Citizenship Application
  function handleCitizenshipSubmit() {
    if (!czFirstName.trim() || !czLastName.trim() || !czEmail.trim() || !czStatement.trim()) {
      showToast('Lütfen zorunlu alanları doldurun.', 'error');
      return;
    }
    const ref = generateRef('ALP');
    const fullName = `${czFirstName.trim()} ${czLastName.trim()}`;
    const app: CitizenshipApp = {
      ref,
      firstName: czFirstName.trim(),
      lastName: czLastName.trim(),
      fullName,
      motherName: czMotherName.trim(),
      fatherName: czFatherName.trim(),
      birthDate: '',
      birthPlace: czBirthPlace.trim() || 'Belirtilmedi',
      email: czEmail.trim(),
      profession: czProfession.trim(),
      region: czRegion.trim() || (state.regions[0]?.name ?? 'Belirtilmedi'),
      statement: czStatement.trim(),
      status: 'pending',
      createdAt: nowStamp(),
      decisionNote: '',
      assignedAckn: '',
    };

    setState((prev) => ({
      ...prev,
      citizenshipApps: [app, ...prev.citizenshipApps],
      auditLog: appendAudit(prev, 'Vatandaş Portalı', `${ref} vatandaşlık başvurusu oluşturuldu (${fullName}).`),
    }));

    setCzFirstName('');
    setCzLastName('');
    setCzBirthPlace('');
    setCzMotherName('');
    setCzFatherName('');
    setCzEmail('');
    setCzProfession('');
    setCzRegion('');
    setCzStatement('');

    setModalContent({
      title: 'Vatandaşlık Başvurusu Alındı',
      body: (
        <View style={{ gap: 10, alignItems: 'center' }}>
          <Ionicons name="checkmark-circle" size={44} color="#166534" />
          <Text style={styles.modalTextCenter}>
            Sayın <Text style={styles.bold}>{fullName}</Text>, başvurunuz onay kuyruğuna eklendi.
          </Text>
          <View style={styles.refBox}>
            <Text style={styles.refBoxLabel}>TAKİP KODUNUZ</Text>
            <Text style={styles.refBoxCode}>{ref}</Text>
          </View>
          <Text style={styles.mutedSmall}>
            Durumunuzu Başvuru Sorgulama sekmesinden bu kod ile takip edebilirsiniz.
          </Text>
        </View>
      ),
    });
    dbSubmitCitizenship(app).catch((e: any) => showToast(`Supabase kayıt hatası: ${e?.message || e}`, 'error'));
    showToast(`Başvuru alındı: ${ref}`, 'success');
  }

  // Submit ID Renewal Request
  function handleRenewalSubmit() {
    if (!ID_NUMBER_REGEX.test(rnAckn.trim())) {
      showToast('Kimlik numarası eyaletKodu|sayı biçiminde olmalıdır.', 'error');
      return;
    }
    if (!rnFullName.trim()) {
      showToast('Lütfen ad soyad bilgisini girin.', 'error');
      return;
    }

    const ref = generateRef('KY');
    const req: RenewalRequest = {
      ref,
      ackn: rnAckn.trim(),
      fullName: rnFullName.trim(),
      region: rnRegion.trim() || (state.regions[0]?.name ?? 'Belirtilmedi'),
      delivery: rnDelivery,
      notes: rnNotes.trim(),
      status: 'pending',
      createdAt: nowStamp(),
      decisionNote: '',
      newSerial: '',
    };

    setState((prev) => ({
      ...prev,
      renewalRequests: [req, ...prev.renewalRequests],
      auditLog: appendAudit(prev, 'Kimlik Portalı', `${ref} kimlik yenileme talebi oluşturuldu (${req.fullName}).`),
    }));

    setRnAckn('');
    setRnFullName('');
    setRnRegion('');
    setRnNotes('');

    setModalContent({
      title: 'Kimlik Yenileme Talebi Oluşturuldu',
      body: (
        <View style={{ gap: 10, alignItems: 'center' }}>
          <Ionicons name="card" size={42} color="#b91c1c" />
          <Text style={styles.modalTextCenter}>
            <Text style={styles.bold}>{req.fullName}</Text> adına kimlik yenileme isteğiniz kaydedildi.
          </Text>
          <View style={styles.refBox}>
            <Text style={styles.refBoxLabel}>TALEP TAKİP KODUNUZ</Text>
            <Text style={[styles.refBoxCode, { color: '#b91c1c' }]}>{ref}</Text>
          </View>
        </View>
      ),
    });
    dbSubmitRenewal(req).catch((e: any) => showToast(`Supabase kayıt hatası: ${e?.message || e}`, 'error'));
    showToast(`Yenileme talebi alındı: ${ref}`, 'success');
  }

  // Lookup
  function handleTrackLookup() {
    const q = trackInput.trim().toUpperCase();
    if (!q) return;
    setTrackNotifications([]);

    const cz = state.citizenshipApps.find(
      (a) => a.ref.toUpperCase() === q || (a.assignedAckn && a.assignedAckn === q)
    );
    if (cz) {
      const ct = cz.assignedAckn
        ? state.citizens.find((c) => c.ackn === cz.assignedAckn)
        : undefined;
      setTrackResult({ kind: 'citizenship', cz, ct, query: q });
      const keys = currentUser || currentCitizen ? [cz.ref, cz.assignedAckn || ''] : [cz.ref];
      dbLoadNotifications(keys).then(setTrackNotifications).catch(() => {});
      return;
    }

    const rn = state.renewalRequests.find((r) => r.ref.toUpperCase() === q);
    if (rn) {
      const ct = state.citizens.find((c) => c.ackn === rn.ackn);
      setTrackResult({ kind: 'renewal', rn, ct, query: q });
      const keys = currentUser || currentCitizen ? [rn.ref, rn.ackn] : [rn.ref];
      dbLoadNotifications(keys).then(setTrackNotifications).catch(() => {});
      return;
    }

    const ar = state.archiveRequests.find((x) => x.ref.toUpperCase() === q);
    if (ar) {
      setTrackResult({ kind: 'archive', ar, query: q });
      dbLoadNotifications([ar.ref]).then(setTrackNotifications).catch(() => {});
      return;
    }

    const ct = state.citizens.find((c) => c.ackn === q);
    if (ct) {
      setTrackResult({ kind: 'citizen', ct, query: q });
      if (currentUser || currentCitizen) {
        dbLoadNotifications([ct.ackn]).then(setTrackNotifications).catch(() => {});
      }
      return;
    }

    setTrackResult({ kind: 'none', query: q });
  }

  // First-time Admin Setup (linked to an existing citizenship application via tracking code)
  function handleCreateFirstAdmin() {
    const refInput = setupRef.trim().toUpperCase();
    const ackn = setupAckn.trim();
    const serial = setupSerial.trim();
    const app = state.citizenshipApps.find((a) => a.ref.toUpperCase() === refInput);
    if (!refInput || !app) {
      showToast(
        'Bu takip koduna ait vatandaşlık başvurusu bulunamadı. Önce vatandaşlık başvurusu yapıp takip kodunu girin.',
        'error'
      );
      return;
    }
    if (
      !ID_NUMBER_REGEX.test(ackn) ||
      !serial ||
      !setupRole.trim() ||
      setupPassword.length < 4
    ) {
      showToast(
        'Lütfen eyaletKodu|sayı biçiminde kimlik kodu, seri no, rol ve en az 4 karakterli şifre girin.',
        'error'
      );
      return;
    }
    const existingCitizen = state.citizens.find((c) => c.ackn === ackn);
    if (!existingCitizen && state.citizens.some((c) => c.serial === serial)) {
      showToast('Bu seri numarası zaten kayıtlı. Lütfen farklı bir seri no girin.', 'error');
      return;
    }
    const admin: AdminAccount = {
      id: generateId(),
      ackn,
      password: setupPassword,
      displayName: app.fullName,
      roleTitle: setupRole.trim(),
      isSuperAdmin: true,
    };
    const citizen: Citizen = existingCitizen || {
      ackn,
      fullName: app.fullName,
      motherName: app.motherName,
      fatherName: app.fatherName,
      birthDate: app.birthDate,
      birthPlace: app.birthPlace,
      region: app.region,
      serial,
      issueDate: todayISO(),
      expiryDate: addYearsISO(state.settings.idValidityYears),
      profession: app.profession || admin.roleTitle,
      oneTimePassword: '',
      password: admin.password,
      mustChangePassword: false,
    };
    setState((prev) => ({
      ...prev,
      admins: [admin],
      citizens: existingCitizen ? prev.citizens : [citizen, ...prev.citizens],
      citizenshipApps: prev.citizenshipApps.map((a) =>
        a.ref === app.ref
          ? { ...a, status: 'approved', assignedAckn: ackn, decisionNote: 'Onaylandı' }
          : a
      ),
      auditLog: appendAudit(
        prev,
        admin.displayName,
        `${app.ref} başvurusu üzerinden ilk yetkili hesap ve vatandaşlık kaydı oluşturuldu.`
      ),
    }));
    dbCreateAdmin(
      admin,
      admin.displayName,
      existingCitizen ? undefined : citizen,
      app.ref
    ).catch((e: any) => showToast(`Supabase kayıt hatası: ${e?.message || e}`, 'error'));
    setCurrentUser(admin);
    setCurrentCitizen(citizen);
    setAdminViewAsCitizen(false);
    syncSettingsDraft(state);
    setSetupRef('');
    setSetupAckn('');
    setSetupSerial('');
    setSetupRole('');
    setSetupPassword('');
    showToast('Başvuru onaylandı; yetkili hesap ve vatandaşlık kaydı oluşturuldu.', 'success');
  }

  // Unified e-Alp Girişi (yetkili ise Ülke Yönetim Panelini, vatandaş ise Vatandaş Hesabını açar)
  function handleEAlpLogin() {
    const idInput = loginId.trim();
    const passInput = loginPassword;

    const acc = state.admins.find(
      (a) => (a.ackn === idInput || a.displayName === idInput) && a.password === passInput
    );
    if (acc) {
      const matchedCitizen = acc.ackn ? state.citizens.find((c) => c.ackn === acc.ackn) || null : null;
      setCurrentCitizen(matchedCitizen);
      setAdminViewAsCitizen(false);
      setCurrentUser(acc);
      setLoginId('');
      setLoginPassword('');
      syncSettingsDraft(state);
      setState((prev) => ({
        ...prev,
        auditLog: appendAudit(prev, acc.displayName, 'e-Alp girişi ile Ülke Yönetim Paneli açıldı.'),
      }));
      showToast(`Yetkili girişi doğrulandı: ${acc.displayName}`, 'success');
      return;
    }

    const ct = state.citizens.find((c) => c.ackn === idInput);
    if (ct) {
      const hasOtp = Boolean(ct.oneTimePassword && ct.mustChangePassword);
      const hasPerm = Boolean(ct.password);

      if (hasOtp && passInput === ct.oneTimePassword) {
        setCurrentUser(null);
        setCurrentCitizen(ct);
        setLoginId('');
        setLoginPassword('');
        showToast('Tek seferlik şifre doğrulandı. Lütfen yeni şifrenizi belirleyin.', 'info');
        return;
      }

      if (hasPerm && passInput === ct.password) {
        setCurrentUser(null);
        setCurrentCitizen(ct);
        setLoginId('');
        setLoginPassword('');
        showToast(`Hoş geldiniz, ${ct.fullName}`, 'success');
        return;
      }

      if (!hasOtp && !hasPerm) {
        showToast('Bu hesap için henüz şifre tanımlanmamış. Yetkiliden tek seferlik şifre alın.', 'error');
        return;
      }

      showToast('Şifre veya tek seferlik şifre hatalı.', 'error');
      return;
    }

    showToast('Bilgiler eşleşmedi. Yetkili hesabı veya kayıtlı kimlik numarası girin.', 'error');
  }

  // Admin issues a fresh 6-digit one-time password for a citizen
  function handleIssueOneTimePassword(citizen: Citizen) {
    if (!currentUser) return;
    const otp = generateOneTimePassword();
    setState((prev) => ({
      ...prev,
      citizens: prev.citizens.map((c) =>
        c.ackn === citizen.ackn
          ? { ...c, oneTimePassword: otp, mustChangePassword: true }
          : c
      ),
      auditLog: appendAudit(
        prev,
        currentUser.displayName,
        `${citizen.fullName} (${citizen.ackn}) için tek seferlik şifre oluşturuldu.`
      ),
    }));
    setModalContent({
      title: `Tek Seferlik Şifre • ${citizen.fullName}`,
      body: (
        <View style={{ gap: 10, alignItems: 'center' }}>
          <Text style={styles.modalTextCenter}>
            Bu şifreyi vatandaşa iletin. Vatandaş ilk girişte bu kodla oturum açıp kendi kalıcı şifresini belirleyecektir; ardından bu kod geçersiz olur.
          </Text>
          <View style={styles.refBox}>
            <Text style={styles.refBoxLabel}>TEK SEFERLİK ŞİFRE</Text>
            <Text style={styles.refBoxCode}>{otp}</Text>
          </View>
          <Text style={styles.mutedSmall}>Kimlik No: {citizen.ackn}</Text>
        </View>
      ),
    });
    dbIssueOneTimePassword(citizen.ackn, citizen.fullName, otp, currentUser.displayName).catch((e: any) => showToast(`Supabase hatası: ${e?.message || e}`, 'error'));
    showToast(`Tek seferlik şifre üretildi: ${otp}`, 'success');
  }

  // Citizen replaces their one-time password with a permanent password
  function handleSetCitizenPassword() {
    if (!currentCitizen) return;
    if (newCitizenPassword.trim().length < 4) {
      showToast('Yeni şifreniz en az 4 karakter olmalıdır.', 'error');
      return;
    }
    const nextPass = newCitizenPassword.trim();
    const updatedCitizen: Citizen = {
      ...currentCitizen,
      password: nextPass,
      oneTimePassword: '',
      mustChangePassword: false,
    };
    setState((prev) => ({
      ...prev,
      citizens: prev.citizens.map((c) =>
        c.ackn === currentCitizen.ackn ? updatedCitizen : c
      ),
      auditLog: appendAudit(
        prev,
        currentCitizen.fullName,
        `${currentCitizen.ackn} tek seferlik şifresini kalıcı şifreyle güncelledi.`
      ),
    }));
    setCurrentCitizen(updatedCitizen);
    setNewCitizenPassword('');
    dbSetCitizenPassword(currentCitizen.ackn, nextPass).catch((e: any) => showToast(`Supabase hatası: ${e?.message || e}`, 'error'));
    showToast('Kalıcı şifreniz kaydedildi. Tek seferlik şifre devre dışı bırakıldı.', 'success');
  }

  function handleDeleteCitizenshipApp(app: CitizenshipApp) {
    if (!currentUser) return;
    setState((prev) => ({
      ...prev,
      citizenshipApps: prev.citizenshipApps.filter((a) => a.ref !== app.ref),
      auditLog: appendAudit(
        prev,
        currentUser.displayName,
        `${app.ref} (${app.fullName}) vatandaşlık başvurusu kaydı silindi.`
      ),
    }));
    dbDeleteCitizenshipApp(app.ref, app.fullName, currentUser.displayName).catch((e: any) =>
      showToast(`Supabase silme hatası: ${e?.message || e}`, 'error')
    );
    showToast(`${app.ref} başvurusu silindi.`, 'info');
  }

  function handleUpdateCitizenExpiry(citizen: Citizen) {
    if (!currentUser) return;
    const nextExpiry = (editCitizenExpiries[citizen.ackn] || '').trim();
    if (!nextExpiry) {
      showToast('Lütfen yeni son geçerlilik tarihini girin.', 'error');
      return;
    }
    setState((prev) => ({
      ...prev,
      citizens: prev.citizens.map((c) =>
        c.ackn === citizen.ackn ? { ...c, expiryDate: nextExpiry } : c
      ),
      auditLog: appendAudit(
        prev,
        currentUser.displayName,
        `${citizen.fullName} (${citizen.ackn}) son geçerlilik tarihi güncellendi: ${nextExpiry}`
      ),
    }));
    if (currentCitizen?.ackn === citizen.ackn) {
      setCurrentCitizen((prev) => (prev ? { ...prev, expiryDate: nextExpiry } : prev));
    }
    setEditCitizenExpiries((prev) => {
      const next = { ...prev };
      delete next[citizen.ackn];
      return next;
    });
    dbUpdateCitizenExpiry(citizen.ackn, citizen.fullName, nextExpiry, currentUser.displayName).catch((e: any) =>
      showToast(`Supabase güncelleme hatası: ${e?.message || e}`, 'error')
    );
    showToast(`${citizen.fullName} son geçerlilik tarihi güncellendi: ${nextExpiry}`, 'success');
  }

  // Delete Citizen (Admin)
  function handleDeleteCitizen(citizen: Citizen) {
    if (!currentUser) return;
    setState((prev) => ({
      ...prev,
      citizens: prev.citizens.filter((c) => c.ackn !== citizen.ackn),
      auditLog: appendAudit(
        prev,
        currentUser.displayName,
        `${citizen.fullName} (${citizen.ackn}) vatandaşlık kaydı silindi.`
      ),
    }));
    dbDeleteCitizen(citizen.ackn, citizen.fullName, currentUser.displayName).catch((e: any) => showToast(`Supabase silme hatası: ${e?.message || e}`, 'error'));
    showToast(`${citizen.fullName} silindi.`, 'info');
  }

  // Citizen changes their permanent password
  function handleChangeCitizenPassword() {
    if (!currentCitizen) return;
    if (currentCitizen.password && citizenCurrentPass !== currentCitizen.password) {
      showToast('Mevcut şifreniz hatalı.', 'error');
      return;
    }
    if (citizenNewPass.trim().length < 4) {
      showToast('Yeni şifreniz en az 4 karakter olmalıdır.', 'error');
      return;
    }
    const nextPass = citizenNewPass.trim();
    const updatedCitizen: Citizen = {
      ...currentCitizen,
      password: nextPass,
      oneTimePassword: '',
      mustChangePassword: false,
    };
    setState((prev) => ({
      ...prev,
      citizens: prev.citizens.map((c) =>
        c.ackn === currentCitizen.ackn ? updatedCitizen : c
      ),
      auditLog: appendAudit(
        prev,
        currentCitizen.fullName,
        `${currentCitizen.ackn} şifresini değiştirdi.`
      ),
    }));
    setCurrentCitizen(updatedCitizen);
    setCitizenCurrentPass('');
    setCitizenNewPass('');
    dbSetCitizenPassword(currentCitizen.ackn, nextPass).catch((e: any) => showToast(`Supabase hatası: ${e?.message || e}`, 'error'));
    showToast('Şifreniz başarıyla güncellendi.', 'success');
  }

  // Admin changes their password
  function handleChangeAdminPassword() {
    if (!currentUser) return;
    if (adminCurrentPass !== currentUser.password) {
      showToast('Mevcut parolanız hatalı.', 'error');
      return;
    }
    if (adminNewPass.trim().length < 4) {
      showToast('Yeni parolanız en az 4 karakter olmalıdır.', 'error');
      return;
    }
    const nextPass = adminNewPass.trim();
    const updatedAdmin: AdminAccount = { ...currentUser, password: nextPass };
    setState((prev) => ({
      ...prev,
      admins: prev.admins.map((a) => (a.id === currentUser.id ? updatedAdmin : a)),
      auditLog: appendAudit(prev, currentUser.displayName, 'Yetkili hesap parolası değiştirildi.'),
    }));
    setCurrentUser(updatedAdmin);
    setAdminCurrentPass('');
    setAdminNewPass('');
    dbUpdateAdminPassword(currentUser.id, nextPass, currentUser.displayName).catch((e: any) => showToast(`Supabase hatası: ${e?.message || e}`, 'error'));
    showToast('Parolanız başarıyla güncellendi.', 'success');
  }

  // Convert Admin Account to Citizen Account
  function handleConvertAdminToCitizen(admin: AdminAccount) {
    if (!currentUser) return;
    if (state.admins.length <= 1) {
      showToast('Sistemdeki son yetkili hesap vatandaşa çevrilemez.', 'error');
      return;
    }
    const ackn = (convertAdminAckns[admin.id] || '').trim();
    if (!ID_NUMBER_REGEX.test(ackn)) {
      showToast('Lütfen eyaletKodu|sayı biçiminde geçerli bir kimlik numarası girin.', 'error');
      return;
    }
    if (state.citizens.some((c) => c.ackn === ackn)) {
      showToast('Bu kimlik numarası zaten kayıtlı.', 'error');
      return;
    }
    const serial = (convertAdminSerials[admin.id] || '').trim();
    if (!serial) {
      showToast('Lütfen geçerli bir seri numarası girin.', 'error');
      return;
    }
    if (state.citizens.some((c) => c.serial === serial)) {
      showToast('Bu seri numarası zaten kayıtlı.', 'error');
      return;
    }
    const newCitizen: Citizen = {
      ackn,
      fullName: admin.displayName,
      motherName: '',
      fatherName: '',
      birthDate: todayISO(),
      birthPlace: '',
      region: state.regions[0]?.name || '',
      serial,
      issueDate: todayISO(),
      expiryDate: addYearsISO(state.settings.idValidityYears),
      profession: admin.roleTitle || 'Vatandaş',
      password: admin.password,
      oneTimePassword: '',
      mustChangePassword: false,
    };
    setState((prev) => ({
      ...prev,
      admins: prev.admins.filter((a) => a.id !== admin.id),
      citizens: [newCitizen, ...prev.citizens],
      auditLog: appendAudit(
        prev,
        currentUser.displayName,
        `${admin.displayName} yetkili hesabı vatandaşa çevrildi. Kimlik No: ${ackn} • Seri: ${serial}`
      ),
    }));
    setConvertAdminAckns((prev) => {
      const next = { ...prev };
      delete next[admin.id];
      return next;
    });
    setConvertAdminSerials((prev) => {
      const next = { ...prev };
      delete next[admin.id];
      return next;
    });
    if (currentUser.id === admin.id) {
      setCurrentUser(null);
      setCurrentCitizen(newCitizen);
    }
    dbConvertAdminToCitizen(admin.id, newCitizen, currentUser.displayName).catch((e: any) => showToast(`Supabase hatası: ${e?.message || e}`, 'error'));
    showToast(`${admin.displayName} vatandaşa çevrildi (${ackn}).`, 'success');
  }

  // Citizenship Decision
  function decideCitizenship(ref: string, decision: 'approved' | 'rejected') {
    if (!currentUser) return;
    const enteredAckn = (approvalAckns[ref] || '').trim();
    const enteredSerial = (approvalSerials[ref] || '').trim();
    if (decision === 'approved') {
      if (!ID_NUMBER_REGEX.test(enteredAckn)) {
        showToast('Onaylamadan önce eyaletKodu|sayı biçiminde geçerli bir kimlik numarası girin.', 'error');
        return;
      }
      if (state.citizens.some((c) => c.ackn === enteredAckn)) {
        showToast('Bu kimlik numarası zaten kayıtlı. Lütfen farklı bir numara girin.', 'error');
        return;
      }
      if (!enteredSerial) {
        showToast('Onaylamadan önce verilecek seri numarasını girin.', 'error');
        return;
      }
      if (state.citizens.some((c) => c.serial === enteredSerial)) {
        showToast('Bu seri numarası zaten kayıtlı. Lütfen farklı bir seri no girin.', 'error');
        return;
      }
    }
    setState((prev) => {
      const target = prev.citizenshipApps.find((a) => a.ref === ref);
      if (!target || target.status !== 'pending') return prev;

      if (decision === 'approved') {
        const ackn = enteredAckn;
        const serial = enteredSerial;
        const otp = generateOneTimePassword();
        dbApproveCitizenship(target, ackn, serial, otp, prev.settings.idValidityYears, currentUser.displayName).catch((e: any) =>
          showToast(`Supabase onay hatası: ${e?.message || e}`, 'error')
        );
        const citizen: Citizen = {
          ackn,
          fullName: target.fullName,
          motherName: target.motherName,
          fatherName: target.fatherName,
          birthDate: target.birthDate,
          birthPlace: target.birthPlace,
          region: target.region,
          serial,
          issueDate: todayISO(),
          expiryDate: addYearsISO(prev.settings.idValidityYears),
          profession: target.profession || 'Vatandaş',
          oneTimePassword: otp,
          password: '',
          mustChangePassword: true,
        };
        return {
          ...prev,
          citizens: [citizen, ...prev.citizens],
          citizenshipApps: prev.citizenshipApps.map((a) =>
            a.ref === ref
              ? {
                  ...a,
                  status: 'approved',
                  assignedAckn: ackn,
                  decisionNote: 'Onaylandı',
                }
              : a
          ),
          auditLog: appendAudit(
            prev,
            currentUser.displayName,
            `${ref} (${target.fullName}) onaylandı. Atanan kimlik no: ${ackn} (Tek seferlik şifre verildi)`
          ),
        };
      }

      dbRejectCitizenship(ref, target.fullName, currentUser.displayName).catch((e: any) =>
        showToast(`Supabase ret hatası: ${e?.message || e}`, 'error')
      );
      return {
        ...prev,
        citizenshipApps: prev.citizenshipApps.map((a) =>
          a.ref === ref
            ? {
                ...a,
                status: 'rejected',
                decisionNote: `${currentUser.displayName} tarafından reddedildi.`,
              }
            : a
        ),
        auditLog: appendAudit(prev, currentUser.displayName, `${ref} (${target.fullName}) reddedildi.`),
      };
    });
    if (decision === 'approved') {
      setApprovalAckns((prev) => {
        const next = { ...prev };
        delete next[ref];
        return next;
      });
      setApprovalSerials((prev) => {
        const next = { ...prev };
        delete next[ref];
        return next;
      });
    }
    showToast(
      decision === 'approved' ? `${ref} onaylandı.` : `${ref} reddedildi.`,
      decision === 'approved' ? 'success' : 'info'
    );
  }

  function handleUpdateCitizenshipStage(ref: string, fullName: string, stageIndex: number) {
    if (!currentUser) return;
    const stageNote = CITIZENSHIP_STEPS[stageIndex];
    if (!stageNote) return;
    setState((prev) => ({
      ...prev,
      citizenshipApps: prev.citizenshipApps.map((a) =>
        a.ref === ref ? { ...a, decisionNote: stageNote } : a
      ),
      auditLog: appendAudit(
        prev,
        currentUser.displayName,
        `${ref} (${fullName}) başvuru hareketi güncellendi: ${stageNote}`
      ),
    }));
    dbUpdateCitizenshipStage(ref, fullName, stageNote, currentUser.displayName).catch((e: any) =>
      showToast(`Supabase güncelleme hatası: ${e?.message || e}`, 'error')
    );
    showToast('Başvuru hareketi güncellendi.', 'success');
  }

  // Renewal Decision
  function decideRenewal(ref: string, decision: 'approved' | 'rejected') {
    if (!currentUser) return;
    const enteredSerial = (renewalSerials[ref] || '').trim();
    if (decision === 'approved') {
      if (!enteredSerial) {
        showToast('Onaylamadan önce yeni seri numarasını girin.', 'error');
        return;
      }
      if (state.citizens.some((c) => c.serial === enteredSerial)) {
        showToast('Bu seri numarası zaten kayıtlı. Lütfen farklı bir seri no girin.', 'error');
        return;
      }
    }
    setState((prev) => {
      const target = prev.renewalRequests.find((r) => r.ref === ref);
      if (!target || target.status !== 'pending') return prev;

      if (decision === 'approved') {
        const newSerial = enteredSerial;
        const issueDate = todayISO();
        const expiryDate = addYearsISO(prev.settings.idValidityYears);
        dbApproveRenewal(target, newSerial, prev.settings.idValidityYears, currentUser.displayName).catch((e: any) =>
          showToast(`Supabase onay hatası: ${e?.message || e}`, 'error')
        );
        return {
          ...prev,
          citizens: prev.citizens.map((c) =>
            c.ackn === target.ackn ? { ...c, serial: newSerial, issueDate, expiryDate } : c
          ),
          renewalRequests: prev.renewalRequests.map((r) =>
            r.ref === ref
              ? {
                  ...r,
                  status: 'approved',
                  newSerial,
                  decisionNote: `${currentUser.displayName} tarafından onaylandı. Yeni seri: ${newSerial}`,
                }
              : r
          ),
          auditLog: appendAudit(
            prev,
            currentUser.displayName,
            `${ref} (${target.fullName}) kimlik yenileme onaylandı. Seri: ${newSerial}`
          ),
        };
      }

      dbRejectRenewal(ref, target.fullName, currentUser.displayName).catch((e: any) =>
        showToast(`Supabase ret hatası: ${e?.message || e}`, 'error')
      );
      return {
        ...prev,
        renewalRequests: prev.renewalRequests.map((r) =>
          r.ref === ref
            ? {
                ...r,
                status: 'rejected',
                decisionNote: `${currentUser.displayName} tarafından reddedildi.`,
              }
            : r
        ),
        auditLog: appendAudit(prev, currentUser.displayName, `${ref} kimlik yenileme reddedildi.`),
      };
    });
    if (decision === 'approved') {
      setRenewalSerials((prev) => {
        const next = { ...prev };
        delete next[ref];
        return next;
      });
    }
    showToast(
      decision === 'approved' ? `${ref} onaylandı.` : `${ref} reddedildi.`,
      decision === 'approved' ? 'success' : 'info'
    );
  }

  // Save Country Settings
  function handleSaveSettings() {
    if (!currentUser) return;
    const taxRate = Number(setTaxRate) || 0;
    const idValidityYears = Math.max(1, Number(setValidity) || 10);

    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        countryName: setCountryName.trim() || 'Alp Özgür Cumhuriyeti',
        governmentType: setGovType.trim() || 'Özgür Cumhuriyet',
        capital: setCapital.trim(),
        currencyName: setCurrencyName.trim(),
        currencyCode: setCurrencyCode.trim().toUpperCase(),
        motto: setMotto.trim(),
        announcement: setAnnouncement.trim(),
        taxRate,
        idValidityYears,
      },
      auditLog: appendAudit(prev, currentUser.displayName, 'Ülke temel ayarları güncellendi.'),
    }));
    dbSaveSettings({ ...state.settings, countryName: setCountryName.trim() || 'Alp Özgür Cumhuriyeti', governmentType: setGovType.trim() || 'Özgür Cumhuriyet', capital: setCapital.trim(), currencyName: setCurrencyName.trim(), currencyCode: setCurrencyCode.trim().toUpperCase(), motto: setMotto.trim(), announcement: setAnnouncement.trim(), taxRate, idValidityYears }, currentUser.displayName).catch((e: any) => showToast(`Supabase hatası: ${e?.message || e}`, 'error'));
    showToast('Ülke ayarları kaydedildi.', 'success');
  }

  // Add / Remove Region
  function handleAddRegion() {
    if (!currentUser || !newRegionName.trim()) {
      showToast('Lütfen bölge / eyalet adını girin.', 'error');
      return;
    }
    const region = {
      id: generateId(),
      name: newRegionName.trim(),
      center: newRegionCenter.trim(),
    };
    setState((prev) => ({
      ...prev,
      regions: [...prev.regions, region],
      auditLog: appendAudit(prev, currentUser.displayName, `Yeni bölge eklendi: ${region.name}`),
    }));
    setNewRegionName('');
    setNewRegionCenter('');
    dbAddRegion(region, currentUser.displayName).catch((e: any) => showToast(`Supabase hatası: ${e?.message || e}`, 'error'));
    showToast(`Bölge eklendi: ${region.name}`, 'success');
  }

  function handleDeleteRegion(id: string, name: string) {
    if (!currentUser) return;
    setState((prev) => ({
      ...prev,
      regions: prev.regions.filter((r) => r.id !== id),
      auditLog: appendAudit(prev, currentUser.displayName, `Bölge kaldırıldı: ${name}`),
    }));
    dbDeleteRegion(id, name, currentUser.displayName).catch((e: any) => showToast(`Supabase hatası: ${e?.message || e}`, 'error'));
    showToast(`Bölge kaldırıldı: ${name}`, 'info');
  }

  function handleStartEditRegion(r: { id: string; name: string; center: string }) {
    setEditingRegionId(r.id);
    setEditRegionName(r.name);
    setEditRegionCenter(r.center);
  }

  function handleUpdateRegion() {
    if (!currentUser || !editingRegionId) return;
    const name = editRegionName.trim();
    const center = editRegionCenter.trim();
    if (!name) {
      showToast('Lütfen bölge / eyalet adını girin.', 'error');
      return;
    }
    const id = editingRegionId;
    setState((prev) => ({
      ...prev,
      regions: prev.regions.map((r) => (r.id === id ? { ...r, name, center } : r)),
      auditLog: appendAudit(prev, currentUser.displayName, `Bölge güncellendi: ${name}`),
    }));
    dbUpdateRegion(id, name, center, currentUser.displayName).catch((e: any) =>
      showToast(`Supabase hatası: ${e?.message || e}`, 'error')
    );
    setEditingRegionId(null);
    setEditRegionName('');
    setEditRegionCenter('');
    showToast(`Bölge güncellendi: ${name}`, 'success');
  }

  // Add / Remove Decree
  function handlePublishDecree() {
    if (!currentUser || !newDecreeTitle.trim() || !newDecreeSummary.trim()) {
      showToast('Lütfen kararname başlığı ve içeriğini girin.', 'error');
      return;
    }
    const id = `KRN-${new Date().getFullYear()}-${String(state.decrees.length + 1).padStart(2, '0')}`;
    setState((prev) => ({
      ...prev,
      decrees: [
        {
          id,
          title: newDecreeTitle.trim(),
          summary: newDecreeSummary.trim(),
          date: todayISO(),
          author: currentUser.displayName,
        },
        ...prev.decrees,
      ],
      auditLog: appendAudit(prev, currentUser.displayName, `${id} sayılı kararname yayınlandı.`),
    }));
    setNewDecreeTitle('');
    setNewDecreeSummary('');
    dbPublishDecree({ id, title: newDecreeTitle.trim(), summary: newDecreeSummary.trim(), date: todayISO(), author: currentUser.displayName }).catch((e: any) => showToast(`Supabase hatası: ${e?.message || e}`, 'error'));
    showToast(`Kararname yayınlandı: ${id}`, 'success');
  }

  function handleDeleteDecree(id: string) {
    if (!currentUser) return;
    dbDeleteDecree(id, currentUser.displayName).catch((e: any) =>
      showToast(`Supabase hatası: ${e?.message || e}`, 'error')
    );
    setState((prev) => ({
      ...prev,
      decrees: prev.decrees.filter((d) => d.id !== id),
      auditLog: appendAudit(prev, currentUser.displayName, `${id} sayılı kararname kaldırıldı.`),
    }));
  }

  // Add Extra Admin Account
  function handleAddAdmin() {
    const ackn = newAdminAckn.trim();
    const existingCitizen = state.citizens.find((c) => c.ackn === ackn);
    const serial = newAdminSerial.trim();
    if (
      !currentUser ||
      !newAdminName.trim() ||
      !ID_NUMBER_REGEX.test(ackn) ||
      (!existingCitizen && !serial) ||
      newAdminPass.length < 4
    ) {
      showToast(
        'Lütfen ad soyad, eyaletKodu|sayı kimlik numarası, seri no (yeni kayıt için) ve en az 4 karakterli parola girin.',
        'error'
      );
      return;
    }
    if (state.admins.some((a) => a.ackn === ackn || a.displayName === newAdminName.trim())) {
      showToast('Bu yetkili adı veya kimlik numarası zaten kayıtlı.', 'error');
      return;
    }
    if (!existingCitizen && state.citizens.some((c) => c.serial === serial)) {
      showToast('Bu seri numarası zaten kayıtlı. Lütfen farklı bir seri no girin.', 'error');
      return;
    }
    const acc: AdminAccount = {
      id: generateId(),
      ackn,
      password: newAdminPass,
      displayName: newAdminName.trim(),
      roleTitle: newAdminRole.trim() || 'Yetkili',
      isSuperAdmin: false,
    };
    const citizen: Citizen | undefined = existingCitizen
      ? undefined
      : {
          ackn,
          fullName: acc.displayName,
          motherName: '',
          fatherName: '',
          birthDate: todayISO(),
          birthPlace: '',
          region: state.regions[0]?.name || '',
          serial,
          issueDate: todayISO(),
          expiryDate: addYearsISO(state.settings.idValidityYears),
          profession: acc.roleTitle,
          oneTimePassword: '',
          password: acc.password,
          mustChangePassword: false,
        };
    setState((prev) => ({
      ...prev,
      admins: [...prev.admins, acc],
      citizens: citizen ? [citizen, ...prev.citizens] : prev.citizens,
      auditLog: appendAudit(prev, currentUser.displayName, `Yeni yetkili hesap eklendi: ${acc.displayName} (${acc.ackn})`),
    }));
    setNewAdminName('');
    setNewAdminAckn('');
    setNewAdminSerial('');
    setNewAdminRole('');
    setNewAdminPass('');
    dbCreateAdmin(acc, currentUser.displayName, citizen).catch((e: any) => showToast(`Supabase kayıt hatası: ${e?.message || e}`, 'error'));
    showToast(`Yetkili ve vatandaşlık kaydı eklendi: ${acc.displayName}`, 'success');
  }

  // Promote Citizen to Admin with Role
  function handlePromoteCitizenToAdmin(citizen: Citizen) {
    if (!currentUser) return;
    const role = (promoteCitizenRoles[citizen.ackn] || '').trim();
    if (!role) {
      showToast('Lütfen yetkili yapılacak vatandaş için bir rol / görev unvanı girin.', 'error');
      return;
    }
    const citizenPass = citizen.password || citizen.oneTimePassword || '';
    if (!citizenPass) {
      showToast('Bu vatandaşın önce şifresi tanımlanmalı (Şifre Ver).', 'error');
      return;
    }
    if (state.admins.some((a) => a.ackn === citizen.ackn)) {
      showToast('Bu kimlik numarası zaten bir yetkili hesaba kayıtlı.', 'error');
      return;
    }
    const acc: AdminAccount = {
      id: generateId(),
      ackn: citizen.ackn,
      displayName: citizen.fullName,
      roleTitle: role,
      password: citizenPass,
      isSuperAdmin: false,
    };
    setState((prev) => ({
      ...prev,
      citizens: prev.citizens.filter((c) => c.ackn !== citizen.ackn),
      admins: [...prev.admins, acc],
      auditLog: appendAudit(
        prev,
        currentUser.displayName,
        `${citizen.fullName} (${citizen.ackn}) "${role}" rolüyle yetkili yapıldı.`
      ),
    }));
    setPromoteCitizenRoles((prev) => {
      const next = { ...prev };
      delete next[citizen.ackn];
      return next;
    });
    dbPromoteCitizenToAdmin(citizen.ackn, acc, currentUser.displayName).catch((e: any) => showToast(`Supabase hatası: ${e?.message || e}`, 'error'));
    showToast(`${citizen.fullName} yetkili yapıldı (${role}).`, 'success');
  }

  // Delete All Admin Accounts
  function handleDeleteAllAdmins() {
    setState((prev) => ({
      ...prev,
      admins: [],
      auditLog: appendAudit(prev, currentUser?.displayName || 'Sistem', 'Tüm yetkili hesaplar silindi.'),
    }));
    setCurrentUser(null);
    setView('admin');
    dbDeleteAllAdmins(currentUser?.displayName || 'Sistem').catch((e: any) => showToast(`Supabase silme hatası: ${e?.message || e}`, 'error'));
    showToast('Tüm yetkili hesaplar silindi. Yeniden kurulum yapabilirsiniz.', 'info');
  }

  // Clear All Data
  function handleResetAllData() {
    const empty = createEmptyState();
    setState(empty);
    setCurrentUser(null);
    setCurrentCitizen(null);
    syncSettingsDraft(empty);
    setTrackResult(null);
    setView('home');
    setModalContent(null);
    dbResetAllData().catch((e: any) => showToast(`Supabase hatası: ${e?.message || e}`, 'error'));
    showToast('Tüm veriler temizlendi.', 'info');
  }

  function renderStatusBadge(status: RequestStatus) {
    const cfg =
      status === 'approved'
        ? { bg: '#dcfce7', text: '#166534', label: 'Onaylandı' }
        : status === 'rejected'
        ? { bg: '#fee2e2', text: '#991b1b', label: 'Reddedildi' }
        : { bg: '#fef3c7', text: '#92400e', label: 'Beklemede' };
    return (
      <View style={[styles.statusBadge, { backgroundColor: cfg.bg }]}>
        <Text style={[styles.statusBadgeText, { color: cfg.text }]}>{cfg.label}</Text>
      </View>
    );
  }

  if (!hydrated) {
    return (
      <SafeAreaView style={styles.loadingScreen}>
        <ActivityIndicator size="large" color="#0c2340" />
        <Text style={{ marginTop: 12, color: '#334155', fontWeight: '600' }}>Yükleniyor...</Text>
      </SafeAreaView>
    );
  }

  if (updateRequiredVersion) {
    return (
      <SafeAreaView style={styles.loadingScreen}>
        <View
          style={[
            styles.card,
            { maxWidth: 520, width: '90%', alignItems: 'center', gap: 14, padding: 28 },
          ]}
        >
          <Ionicons name="arrow-up-circle-outline" size={44} color="#b45309" />
          <Text
            style={{
              fontSize: 16,
              fontWeight: '700',
              color: '#0f172a',
              textAlign: 'center',
              lineHeight: 24,
            }}
          >
            Sürümünüz güncel değil. Lütfen alpland-ealp.vercel.app üzerinden yeni sürümü indirin.
          </Text>
          <View
            style={{
              backgroundColor: '#fffbeb',
              borderColor: '#fde68a',
              borderWidth: 1,
              borderRadius: 8,
              paddingHorizontal: 14,
              paddingVertical: 8,
            }}
          >
            <Text style={{ color: '#92400e', fontWeight: '700', fontSize: 13 }}>
              Mevcut: v{APP_VERSION} • Güncel: v{updateRequiredVersion}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
            <Pressable
              onPress={() => Linking.openURL(UPDATE_URL)}
              style={[styles.primaryBtn, { backgroundColor: '#166534' }]}
            >
              <Ionicons name="download-outline" size={16} color="#fff" />
              <Text style={styles.primaryBtnText}>Siteyi Aç</Text>
            </Pressable>
            <Pressable onPress={initializeApp} style={styles.primaryBtn}>
              <Ionicons name="refresh" size={16} color="#fff" />
              <Text style={styles.primaryBtnText}>Tekrar Dene</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (supabaseErrorCode) {
    return (
      <SafeAreaView style={styles.loadingScreen}>
        <View
          style={[
            styles.card,
            { maxWidth: 520, width: '90%', alignItems: 'center', gap: 14, padding: 28 },
          ]}
        >
          <Ionicons name="cloud-offline-outline" size={44} color="#b91c1c" />
          <Text
            style={{
              fontSize: 16,
              fontWeight: '700',
              color: '#0f172a',
              textAlign: 'center',
              lineHeight: 24,
            }}
          >
            Supabase Bağlantısı Sağlanamadı. Lütfen Teknoloji Bakanlığı ile iletişime geçin veya iş
            günleri içerisinde Teknoloji Bakanlığı ofisine gidin.
          </Text>
          <View
            style={{
              backgroundColor: '#fef2f2',
              borderColor: '#fecaca',
              borderWidth: 1,
              borderRadius: 8,
              paddingHorizontal: 14,
              paddingVertical: 8,
            }}
          >
            <Text style={{ color: '#991b1b', fontWeight: '700', fontSize: 13 }}>
              Hata Kodu: {supabaseErrorCode}
            </Text>
          </View>
          <Pressable onPress={initializeApp} style={styles.primaryBtn}>
            <Ionicons name="refresh" size={16} color="#fff" />
            <Text style={styles.primaryBtnText}>Tekrar Dene</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />

      {/* Top Official Header */}
      <View style={styles.header}>
        <View style={[styles.headerInner, isWide && styles.containerWide]}>
          <Pressable onPress={() => setView('home')} style={styles.brandBtn}>
            <View style={styles.brandIcon}>
              <Ionicons name="shield-checkmark" size={20} color="#fbbf24" />
            </View>
            <View style={{ flexShrink: 1 }}>
              <Text style={styles.brandTitle} numberOfLines={1}>
                {state.settings.countryName}
              </Text>
              <Text style={styles.brandSubtitle} numberOfLines={1}>
                {state.settings.governmentType}
                {state.settings.motto ? ` • ${state.settings.motto}` : ''}
              </Text>
            </View>
          </Pressable>

          <Pressable
            onPress={() => setView('admin')}
            style={[styles.adminHeaderBtn, view === 'admin' && styles.adminHeaderBtnActive]}
          >
            <Ionicons name="lock-closed" size={14} color="#0c2340" />
            <Text style={styles.adminHeaderBtnText}>
              {currentUser
                ? 'Yönetim Paneli'
                : currentCitizen
                ? currentCitizen.fullName
                : 'e-Alp Girişi'}
            </Text>
          </Pressable>
        </View>

        {/* Sub Navigation */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[styles.navRow, isWide && styles.containerWide]}
        >
          {[
            { id: 'home', label: 'Ana Sayfa', icon: 'home-outline' },
            { id: 'citizenship', label: 'Vatandaşlık Kaydı', icon: 'person-add-outline' },
            { id: 'track', label: 'Başvuru Sorgulama', icon: 'search-outline' },
            { id: 'archive', label: 'Devlet Arşivi', icon: 'library-outline' },
            ...(currentUser || currentCitizen
              ? [{ id: 'renewal', label: 'Kimlik Yenileme', icon: 'card-outline' }]
              : []),
            { id: 'admin', label: 'e-Alp Girişi', icon: 'log-in-outline' },
          ].map((item) => {
            const active = view === item.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => setView(item.id as AppView)}
                style={[styles.navPill, active && styles.navPillActive]}
              >
                <Ionicons
                  name={item.icon as keyof typeof Ionicons.glyphMap}
                  size={15}
                  color={active ? '#ffffff' : '#cbd5e1'}
                />
                <Text style={[styles.navPillText, active && styles.navPillTextActive]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Toast Banner */}
      {banner && (
        <View
          style={[
            styles.toast,
            banner.type === 'success'
              ? { backgroundColor: '#166534' }
              : banner.type === 'error'
              ? { backgroundColor: '#991b1b' }
              : { backgroundColor: '#0c2340' },
          ]}
        >
          <Text style={styles.toastText}>{banner.text}</Text>
          <Pressable onPress={() => setBanner(null)}>
            <Ionicons name="close" size={16} color="#fff" />
          </Pressable>
        </View>
      )}

      {/* Main Content */}
      <ScrollView
        style={styles.mainScroll}
        contentContainerStyle={[styles.mainContent, isWide && styles.containerWide]}
      >
        {/* ==================== HOME ==================== */}
        {view === 'home' && (
          <View style={{ gap: 18 }}>
            <View style={styles.heroCard}>
              <Text style={styles.heroTag}>Resmi Dijital Hizmet Kapısı</Text>
              <Text style={styles.heroTitle}>{state.settings.countryName}</Text>
              <Text style={styles.heroDesc}>
                Vatandaşlık kaydı, kimlik yenileme talebi ve başvuru sorgulama işlemlerini bu portal
                üzerinden gerçekleştirebilirsiniz. Ülke bilgileri, bölgeler, para birimi ve kararnameler
                Ülke Yönetimi panelinden dinamik olarak tanımlanır.
              </Text>

              <View style={[styles.statsGrid, isWide && { flexDirection: 'row' }]}>
                <View style={styles.statBox}>
                  <Text style={styles.statNumber}>{state.citizens.length}</Text>
                  <Text style={styles.statLabel}>Kayıtlı Vatandaş</Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statNumber}>{pendingCzCount + pendingRnCount}</Text>
                  <Text style={styles.statLabel}>Bekleyen İşlem</Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statNumber}>{state.regions.length}</Text>
                  <Text style={styles.statLabel}>Tanımlı Bölge</Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statNumber} numberOfLines={1}>
                    {state.settings.capital || 'Tanımlanmadı'}
                  </Text>
                  <Text style={styles.statLabel}>Başkent</Text>
                </View>
              </View>
            </View>

            {/* Portal Search */}
            <View style={[styles.card, { gap: 10 }]}>
              <View style={styles.cardTitleRow}>
                <Ionicons name="search-outline" size={18} color="#0c2340" />
                <Text style={styles.cardTitle}>Portalda Ara</Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={portalSearch}
                  onChangeText={setPortalSearch}
                  placeholder="Kurum, hizmet, belge, kararname veya takip kodu ara..."
                  placeholderTextColor="#94a3b8"
                />
                {portalSearch.trim().length > 0 && (
                  <Pressable
                    onPress={() => setPortalSearch('')}
                    style={[styles.secondaryBtn, { paddingHorizontal: 10 }]}
                  >
                    <Ionicons name="close" size={16} color="#0c2340" />
                  </Pressable>
                )}
              </View>
              {(() => {
                const q = portalSearch.trim().toLowerCase();
                if (!q) return null;
                const services = [
                  { id: 'citizenship' as AppView, label: 'Vatandaşlık Kaydı', desc: 'Yeni vatandaşlık başvurusu oluştur' },
                  { id: 'track' as AppView, label: 'Başvuru Sorgulama', desc: 'Takip koduyla başvuru durumunu gör' },
                  { id: 'archive' as AppView, label: 'Devlet Arşivi', desc: 'Resmi belgeler ve tarihi kayıtlar kurumu' },
                  ...(currentUser || currentCitizen
                    ? [{ id: 'renewal' as AppView, label: 'Kimlik Yenileme', desc: 'Yeni seri no ile kimlik yenileme talebi' }]
                    : []),
                  { id: 'admin' as AppView, label: 'e-Alp Girişi', desc: 'Vatandaş ve yetkili hesap girişi' },
                ].filter((s) => s.label.toLowerCase().includes(q) || s.desc.toLowerCase().includes(q));
                const archiveHits = state.archiveDocs.filter(
                  (d) =>
                    d.title.toLowerCase().includes(q) ||
                    d.docNo.toLowerCase().includes(q) ||
                    d.category.toLowerCase().includes(q) ||
                    d.summary.toLowerCase().includes(q)
                );
                const decreeHits = state.decrees.filter(
                  (d) => d.title.toLowerCase().includes(q) || d.summary.toLowerCase().includes(q)
                );
                const regionHits = state.regions.filter(
                  (r) => r.name.toLowerCase().includes(q) || r.center.toLowerCase().includes(q)
                );
                const total = services.length + archiveHits.length + decreeHits.length + regionHits.length;
                return (
                  <View style={{ gap: 8 }}>
                    {services.map((s) => (
                      <Pressable
                        key={s.id}
                        onPress={() => setView(s.id)}
                        style={[styles.listItemCol, { gap: 2 }]}
                      >
                        <Text style={[styles.listItemTitle, { fontSize: 13 }]}>{s.label}</Text>
                        <Text style={styles.bodyTextSmall}>{s.desc}</Text>
                      </Pressable>
                    ))}
                    {archiveHits.map((d) => (
                      <Pressable
                        key={d.id}
                        onPress={() => {
                          setArchiveSearch(portalSearch.trim());
                          setView('archive');
                        }}
                        style={[styles.listItemCol, { gap: 2 }]}
                      >
                        <Text style={[styles.listItemTitle, { fontSize: 13 }]}>
                          Devlet Arşivi: {d.title} {d.docNo ? `(${d.docNo})` : ''}
                        </Text>
                        <Text style={styles.bodyTextSmall}>{d.category} • {d.summary || 'İçerik özeti yok'}</Text>
                      </Pressable>
                    ))}
                    {decreeHits.map((d) => (
                      <View key={d.id} style={[styles.listItemCol, { gap: 2 }]}>
                        <Text style={[styles.listItemTitle, { fontSize: 13 }]}>Kararname: {d.title}</Text>
                        <Text style={styles.bodyTextSmall}>{d.summary}</Text>
                      </View>
                    ))}
                    {regionHits.map((r) => (
                      <View key={r.id} style={[styles.listItemCol, { gap: 2 }]}>
                        <Text style={[styles.listItemTitle, { fontSize: 13 }]}>Bölge / Eyalet: {r.name}</Text>
                        <Text style={styles.bodyTextSmall}>Merkez: {r.center || '—'}</Text>
                      </View>
                    ))}
                    <Pressable
                      onPress={() => {
                        setTrackInput(portalSearch.trim());
                        setView('track');
                      }}
                      style={[styles.secondaryBtn, { alignSelf: 'flex-start' }]}
                    >
                      <Ionicons name="search" size={14} color="#0c2340" />
                      <Text style={styles.secondaryBtnText}>
                        "{portalSearch.trim()}" kodunu Başvuru Sorgulamada ara
                      </Text>
                    </Pressable>
                    {total === 0 && (
                      <Text style={styles.bodyTextSmall}>
                        Hizmet, arşiv, kararname veya bölgelerde eşleşme bulunamadı.
                      </Text>
                    )}
                  </View>
                );
              })()}
            </View>

            {/* Announcement */}
            <View style={styles.card}>
              <View style={styles.cardTitleRow}>
                <Ionicons name="megaphone-outline" size={18} color="#b45309" />
                <Text style={styles.cardTitle}>Resmi Duyuru</Text>
              </View>
              <Text style={styles.bodyText}>
                {state.settings.announcement ||
                  'Henüz yayınlanmış bir resmi duyuru yok. Yetkili hesabıyla Ülke Yönetimi panelinden ekleyebilirsiniz.'}
              </Text>
            </View>

            {/* Quick Service Cards */}
            <View style={[styles.gridRow, isWide && styles.gridRowWide]}>
              <Pressable onPress={() => setView('citizenship')} style={styles.serviceCard}>
                <View style={[styles.serviceIcon, { backgroundColor: '#eff6ff' }]}>
                  <Ionicons name="person-add" size={22} color="#0c2340" />
                </View>
                <Text style={styles.serviceTitle}>Vatandaşlık Kaydı</Text>
                <Text style={styles.serviceDesc}>
                  Yeni vatandaşlık başvurusu oluşturun ve takip kodu alın.
                </Text>
              </Pressable>

              {(currentUser || currentCitizen) && (
                <Pressable onPress={() => setView('renewal')} style={styles.serviceCard}>
                  <View style={[styles.serviceIcon, { backgroundColor: '#fef2f2' }]}>
                    <Ionicons name="card" size={22} color="#b91c1c" />
                  </View>
                  <Text style={styles.serviceTitle}>Kimlik Yenileme İsteği</Text>
                  <Text style={styles.serviceDesc}>
                    Kimlik yenileme talebinizi oluşturun ve durumunu takip edin.
                  </Text>
                </Pressable>
              )}

              <Pressable onPress={() => setView('track')} style={styles.serviceCard}>
                <View style={[styles.serviceIcon, { backgroundColor: '#f0fdf4' }]}>
                  <Ionicons name="search" size={22} color="#166534" />
                </View>
                <Text style={styles.serviceTitle}>Başvuru Sorgulama</Text>
                <Text style={styles.serviceDesc}>
                  Takip kodunuz veya kimlik numaranızla başvuru hareketlerinizi görün.
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setView('admin')}
                style={[styles.serviceCard, { backgroundColor: '#0c2340', borderColor: '#0c2340' }]}
              >
                <View style={[styles.serviceIcon, { backgroundColor: 'rgba(255,255,255,0.14)' }]}>
                  <Ionicons name="log-in" size={22} color="#fbbf24" />
                </View>
                <Text style={[styles.serviceTitle, { color: '#fff' }]}>e-Alp Girişi</Text>
                <Text style={[styles.serviceDesc, { color: '#cbd5e1' }]}>
                  Yetkili hesapla giriş yapıldığında Ülke Yönetim Paneli otomatik açılır.
                </Text>
              </Pressable>
            </View>

            {/* Regions & Decrees */}
            <View style={[styles.gridRow, isWide && styles.gridRowWide]}>
              <View style={[styles.card, { flex: 1 }]}>
                <Text style={styles.cardTitle}>Tanımlı Bölgeler / Eyaletler</Text>
                {state.regions.length === 0 ? (
                  <Text style={styles.emptyHint}>
                    Henüz bölge eklenmemiş. Ülke Yönetimi &gt; Ülke Ayarları sekmesinden ekleyebilirsiniz.
                  </Text>
                ) : (
                  <View style={{ gap: 8, marginTop: 10 }}>
                    {state.regions.map((r) => (
                      <View key={r.id} style={styles.listItem}>
                        <View>
                          <Text style={styles.listItemTitle}>{r.name}</Text>
                          {!!r.center && <Text style={styles.listItemSub}>Merkez: {r.center}</Text>}
                        </View>
                        <Text style={styles.pillInfo}>
                          {state.citizens.filter((c) => c.region === r.name).length} kişi
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>

              <View style={[styles.card, { flex: 1 }]}>
                <Text style={styles.cardTitle}>Son Resmi Kararnameler</Text>
                {state.decrees.length === 0 ? (
                  <Text style={styles.emptyHint}>Henüz yayınlanmış bir kararname bulunmamaktadır.</Text>
                ) : (
                  <View style={{ gap: 8, marginTop: 10 }}>
                    {state.decrees.slice(0, 5).map((d) => (
                      <View key={d.id} style={styles.listItemCol}>
                        <View style={styles.rowBetween}>
                          <Text style={styles.codeTag}>{d.id}</Text>
                          <Text style={styles.listItemSub}>{d.date}</Text>
                        </View>
                        <Text style={styles.listItemTitle}>{d.title}</Text>
                        <Text style={styles.listItemSub}>{d.summary}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            </View>

            {Platform.OS === 'web' && (
              <View style={[styles.card, { flexDirection: isWide ? 'row' : 'column', alignItems: isWide ? 'center' : 'stretch', justifyContent: 'space-between', gap: 12 }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
                  <View style={[styles.serviceIcon, { backgroundColor: '#dcfce7' }]}>
                    <Ionicons name="logo-android" size={24} color="#166534" />
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={styles.cardTitle}>EAlp Android Uygulaması (v1.3.1)</Text>
                    <Text style={styles.listItemSub}>
                      Resmi Android APK dosyasını indirip cihazınıza doğrudan kurabilirsiniz.
                    </Text>
                    <Text style={styles.bodyTextSmall}>
                      v1.3.1: Hesap ve takip kodu değişiklikleri için anlık bildirimler eklendi.
                    </Text>
                  </View>
                </View>
                <Pressable
                  onPress={() =>
                    Linking.openURL(process.env.EXPO_PUBLIC_APK_URL || '/EAlp.apk')
                  }
                  style={[styles.primaryBtn, { backgroundColor: '#166534' }]}
                >
                  <Ionicons name="download-outline" size={16} color="#fff" />
                  <Text style={styles.primaryBtnText}>APK İndir (v1.3.1)</Text>
                </Pressable>
              </View>
            )}
          </View>
        )}

        {/* ==================== CITIZENSHIP ==================== */}
        {view === 'citizenship' && (
          <View style={styles.card}>
            <Text style={styles.pageHeading}>Vatandaşlık Kayıt Başvurusu</Text>
            <Text style={styles.pageSub}>
              Başvurunuz yetkili makam tarafından incelendikten sonra kimlik numaranız atanacaktır.
            </Text>

            <View style={styles.formStack}>
              <View style={[styles.fieldRow, isWide && { flexDirection: 'row' }]}>
                <View style={styles.fieldCol}>
                  <Text style={styles.label}>Ad *</Text>
                  <TextInput
                    style={styles.input}
                    value={czFirstName}
                    onChangeText={setCzFirstName}
                    placeholder="Adınız"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
                <View style={styles.fieldCol}>
                  <Text style={styles.label}>Soyad *</Text>
                  <TextInput
                    style={styles.input}
                    value={czLastName}
                    onChangeText={setCzLastName}
                    placeholder="Soyadınız"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
              </View>

              <View style={[styles.fieldRow, isWide && { flexDirection: 'row' }]}>
                <View style={styles.fieldCol}>
                  <Text style={styles.label}>Doğum Yeri</Text>
                  <TextInput
                    style={styles.input}
                    value={czBirthPlace}
                    onChangeText={setCzBirthPlace}
                    placeholder="Şehir / Ülke"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
              </View>

              <View style={[styles.fieldRow, isWide && { flexDirection: 'row' }]}>
                <View style={styles.fieldCol}>
                  <Text style={styles.label}>Anne Adı</Text>
                  <TextInput
                    style={styles.input}
                    value={czMotherName}
                    onChangeText={setCzMotherName}
                    placeholder="Anne adı"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
                <View style={styles.fieldCol}>
                  <Text style={styles.label}>Baba Adı</Text>
                  <TextInput
                    style={styles.input}
                    value={czFatherName}
                    onChangeText={setCzFatherName}
                    placeholder="Baba adı"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
              </View>

              <View style={[styles.fieldRow, isWide && { flexDirection: 'row' }]}>
                <View style={styles.fieldCol}>
                  <Text style={styles.label}>E-posta *</Text>
                  <TextInput
                    style={styles.input}
                    value={czEmail}
                    onChangeText={setCzEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    placeholder="eposta@adresiniz"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
                <View style={styles.fieldCol}>
                  <Text style={styles.label}>Meslek</Text>
                  <TextInput
                    style={styles.input}
                    value={czProfession}
                    onChangeText={setCzProfession}
                    placeholder="Mesleğiniz"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
              </View>

              <View>
                <Text style={styles.label}>Bölge / Eyalet</Text>
                {state.regions.length > 0 ? (
                  <View style={styles.chipWrap}>
                    {state.regions.map((r) => {
                      const active = czRegion === r.name;
                      return (
                        <Pressable
                          key={r.id}
                          onPress={() => setCzRegion(r.name)}
                          style={[styles.chip, active && styles.chipActive]}
                        >
                          <Text style={[styles.chipText, active && styles.chipTextActive]}>
                            {r.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : (
                  <TextInput
                    style={styles.input}
                    value={czRegion}
                    onChangeText={setCzRegion}
                    placeholder="Bölge / eyalet adı (veya önce yönetim panelinden ekleyin)"
                    placeholderTextColor="#94a3b8"
                  />
                )}
              </View>

              <View>
                <Text style={styles.label}>Başvuru Gerekçesi ve Beyan *</Text>
                <TextInput
                  style={[styles.input, styles.textarea]}
                  value={czStatement}
                  onChangeText={setCzStatement}
                  multiline
                  numberOfLines={3}
                  placeholder="Kısa gerekçenizi yazın..."
                  placeholderTextColor="#94a3b8"
                />
              </View>

              <Pressable onPress={handleCitizenshipSubmit} style={styles.primaryBtn}>
                <Ionicons name="send" size={16} color="#fff" />
                <Text style={styles.primaryBtnText}>Başvuruyu Gönder</Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* ==================== ID RENEWAL ==================== */}
        {view === 'renewal' && (
          <View style={[styles.gridRow, isWide && { flexDirection: 'row', alignItems: 'flex-start' }]}>
            <View style={[styles.card, { flex: 1.3 }]}>
              <Text style={styles.pageHeading}>Kimlik Yenileme İsteği</Text>
              <Text style={styles.pageSub}>
                Onaylanan yenileme taleplerinde yeni seri no ve {state.settings.idValidityYears} yıl geçerlilik atanır.
              </Text>

              <View style={styles.formStack}>
                <View>
                  <Text style={styles.label}>Kimlik Numarası (eyaletKodu|numara) *</Text>
                  <TextInput
                    style={styles.input}
                    value={rnAckn}
                    onChangeText={setRnAckn}
                    keyboardType="numeric"
                    placeholder="eyaletKodu|numara"
                    placeholderTextColor="#94a3b8"
                  />
                </View>

                <View>
                  <Text style={styles.label}>Ad Soyad *</Text>
                  <TextInput
                    style={styles.input}
                    value={rnFullName}
                    onChangeText={setRnFullName}
                    placeholder="Kimlik üzerindeki ad soyad"
                    placeholderTextColor="#94a3b8"
                  />
                </View>

                <View>
                  <Text style={styles.label}>Bağlı Olduğu Bölge / Eyalet</Text>
                  {state.regions.length > 0 ? (
                    <View style={styles.chipWrap}>
                      {state.regions.map((r) => {
                        const active = rnRegion === r.name;
                        return (
                          <Pressable
                            key={r.id}
                            onPress={() => setRnRegion(r.name)}
                            style={[styles.chip, active && styles.chipActive]}
                          >
                            <Text style={[styles.chipText, active && styles.chipTextActive]}>
                              {r.name}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : (
                    <TextInput
                      style={styles.input}
                      value={rnRegion}
                      onChangeText={setRnRegion}
                      placeholder="Bölge / eyalet adı"
                      placeholderTextColor="#94a3b8"
                    />
                  )}
                </View>

                <View>
                  <Text style={styles.label}>Teslimat Tercihi</Text>
                  <View style={styles.chipWrap}>
                    {DELIVERY_OPTIONS.map((opt) => {
                      const active = rnDelivery === opt;
                      return (
                        <Pressable
                          key={opt}
                          onPress={() => setRnDelivery(opt)}
                          style={[styles.chip, active && styles.chipActive]}
                        >
                          <Text style={[styles.chipText, active && styles.chipTextActive]}>{opt}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View>
                  <Text style={styles.label}>Ek Not</Text>
                  <TextInput
                    style={[styles.input, styles.textarea]}
                    value={rnNotes}
                    onChangeText={setRnNotes}
                    multiline
                    placeholder="İsteğe bağlı açıklama..."
                    placeholderTextColor="#94a3b8"
                  />
                </View>

                <Pressable
                  onPress={handleRenewalSubmit}
                  style={[styles.primaryBtn, { backgroundColor: '#b91c1c' }]}
                >
                  <Ionicons name="refresh" size={16} color="#fff" />
                  <Text style={styles.primaryBtnText}>Yenileme Talebi Gönder</Text>
                </Pressable>
              </View>
            </View>


          </View>
        )}

        {/* ==================== TRACK ==================== */}
        {view === 'track' && (
          <View style={{ gap: 16 }}>
            <View style={styles.card}>
              <Text style={styles.pageHeading}>Başvuru ve Kimlik Sorgulama</Text>
              <Text style={styles.pageSub}>
                Vatandaşlık takip kodu, kimlik yenileme kodu veya kimlik numaranızı girin.
              </Text>
              <View style={[styles.fieldRow, { flexDirection: 'row', marginTop: 12 }]}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={trackInput}
                  onChangeText={setTrackInput}
                  autoCapitalize="characters"
                  placeholder="Takip kodu veya eyaletKodu|numara"
                  placeholderTextColor="#94a3b8"
                />
                <Pressable onPress={handleTrackLookup} style={styles.inlineBtn}>
                  <Ionicons name="search" size={16} color="#fff" />
                  <Text style={styles.primaryBtnText}>Sorgula</Text>
                </Pressable>
              </View>
            </View>

            {trackResult?.kind === 'none' && (
              <View style={[styles.card, { backgroundColor: '#fef2f2', borderColor: '#fecaca' }]}>
                <Text style={{ color: '#991b1b', fontWeight: '600' }}>
                  "{trackResult.query}" ile eşleşen bir kayıt bulunamadı.
                </Text>
              </View>
            )}

            {trackResult?.kind === 'citizenship' && trackResult.cz && (
              <View style={[styles.card, { gap: 12 }]}>
                <View style={styles.rowBetween}>
                  <Text style={styles.codeTitle}>{trackResult.cz.ref}</Text>
                  {renderStatusBadge(trackResult.cz.status)}
                </View>
                <Text style={styles.bodyText}>
                  <Text style={styles.bold}>{trackResult.cz.fullName}</Text> • {trackResult.cz.region}
                </Text>
                {trackResult.cz.status === 'rejected' ? (
                  <Text style={styles.noteBox}>
                    {trackResult.cz.decisionNote || 'Başvuru reddedildi.'}
                  </Text>
                ) : (() => {
                  const stageIdx = getCitizenshipStageIndex(
                    trackResult.cz.status,
                    trackResult.cz.decisionNote
                  );
                  return (
                    <View style={{ gap: 8, marginTop: 4 }}>
                      <Text style={styles.listItemTitle}>Başvuru Hareketleri</Text>
                      {CITIZENSHIP_STEPS.map((stepLabel, idx) => {
                        const done = idx <= stageIdx;
                        const active = idx === stageIdx;
                        return (
                          <View
                            key={stepLabel}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'flex-start',
                              gap: 10,
                            }}
                          >
                            <View style={{ alignItems: 'center', width: 22 }}>
                              <Ionicons
                                name={done ? 'checkmark-circle' : 'ellipse-outline'}
                                size={20}
                                color={done ? '#166534' : '#cbd5e1'}
                              />
                              {idx < CITIZENSHIP_STEPS.length - 1 && (
                                <View
                                  style={{
                                    width: 2,
                                    height: 18,
                                    marginTop: 2,
                                    backgroundColor: idx < stageIdx ? '#166534' : '#e2e8f0',
                                  }}
                                />
                              )}
                            </View>
                            <Text
                              style={{
                                flex: 1,
                                fontSize: 13,
                                lineHeight: 19,
                                color: active ? '#0f172a' : done ? '#166534' : '#94a3b8',
                                fontWeight: active ? '700' : done ? '600' : '400',
                              }}
                            >
                              {stepLabel}
                            </Text>
                          </View>
                        );
                      })}
                    </View>
                  );
                })()}
                {(currentUser || currentCitizen) && trackResult.ct && (
                  <View style={styles.listItemCol}>
                    <Text style={styles.listItemTitle}>Kayıtlı Kimlik Bilgileri</Text>
                    <Text style={styles.bodyTextSmall}>Kimlik No: {trackResult.ct.ackn}</Text>
                    <Text style={styles.bodyTextSmall}>Seri No: {trackResult.ct.serial}</Text>
                    <Text style={styles.bodyTextSmall}>Düzenleme / Geçerlilik: {trackResult.ct.issueDate} — {trackResult.ct.expiryDate}</Text>
                  </View>
                )}
              </View>
            )}

            {trackResult?.kind === 'renewal' && trackResult.rn && (
              <View style={[styles.card, { gap: 12 }]}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.codeTitle, { color: '#b91c1c' }]}>{trackResult.rn.ref}</Text>
                  {renderStatusBadge(trackResult.rn.status)}
                </View>
                <Text style={styles.bodyText}>
                  <Text style={styles.bold}>{trackResult.rn.fullName}</Text> • {trackResult.rn.delivery}
                </Text>
                {!!trackResult.rn.decisionNote && (
                  <Text style={styles.noteBox}>{trackResult.rn.decisionNote}</Text>
                )}
                {trackResult.rn.status === 'approved' && trackResult.ct && (
                  <View style={styles.listItemCol}>
                    <Text style={styles.listItemTitle}>Güncel Kimlik Kaydı</Text>
                    <Text style={styles.bodyTextSmall}>Kimlik No: {trackResult.ct.ackn}</Text>
                    <Text style={styles.bodyTextSmall}>Yeni Seri No: {trackResult.ct.serial}</Text>
                    <Text style={styles.bodyTextSmall}>Son Geçerlilik: {trackResult.ct.expiryDate}</Text>
                  </View>
                )}
              </View>
            )}

            {trackResult?.kind === 'archive' && trackResult.ar && (
              <View style={[styles.card, { gap: 10 }]}>
                <View style={styles.rowBetween}>
                  <Text style={styles.codeTitle}>{trackResult.ar.ref}</Text>
                  {renderStatusBadge(trackResult.ar.status)}
                </View>
                <Text style={styles.bodyText}>
                  <Text style={styles.bold}>
                    {trackResult.ar.requestType === 'query'
                      ? 'Devlet Arşivi Sorgu Talebi'
                      : 'Devlet Arşivi Ekleme Talebi'}
                  </Text>{' '}
                  • {trackResult.ar.requesterName}
                </Text>
                <Text style={styles.bodyTextSmall}>
                  Konu / Başlık: {trackResult.ar.title}
                  {trackResult.ar.docNo ? ` (${trackResult.ar.docNo})` : ''}
                </Text>
                {!!trackResult.ar.queryText && (
                  <Text style={styles.bodyText}>{trackResult.ar.queryText}</Text>
                )}
                {!!trackResult.ar.summary && (
                  <Text style={styles.bodyText}>{trackResult.ar.summary}</Text>
                )}
                {trackResult.ar.status === 'pending' && (
                  <Text style={styles.noteBox}>
                    {trackResult.ar.requestType === 'query'
                      ? 'Sorgunuz incelenmektedir. Bu işlem birkaç iş günü sürer; tamamlandığında sonuç PDF olarak burada yayınlanır.'
                      : 'Ekleme talebiniz incelenmektedir. Onaylanması birkaç iş günü sürer; onaylandığında Devlet Arşivine eklenir.'}
                  </Text>
                )}
                {!!trackResult.ar.decisionNote && trackResult.ar.status !== 'pending' && (
                  <Text style={styles.noteBox}>{trackResult.ar.decisionNote}</Text>
                )}
                {!!trackResult.ar.resultPdfUrl && (
                  <Pressable
                    onPress={() => Linking.openURL(trackResult.ar!.resultPdfUrl)}
                    style={[styles.primaryBtn, { alignSelf: 'flex-start', backgroundColor: '#b91c1c' }]}
                  >
                    <Ionicons name="document-text-outline" size={16} color="#fff" />
                    <Text style={styles.primaryBtnText}>Sonuç PDF&apos;ini Aç</Text>
                  </Pressable>
                )}
              </View>
            )}

            {trackResult?.kind === 'citizen' && trackResult.ct && (
              <View style={[styles.card, { gap: 6 }]}>
                <Text style={styles.cardTitle}>Aktif Vatandaş Kaydı</Text>
                <Text style={styles.bodyText}><Text style={styles.bold}>{trackResult.ct.fullName}</Text> ({trackResult.ct.ackn})</Text>
                <Text style={styles.bodyTextSmall}>Bölge / Eyalet: {trackResult.ct.region}</Text>
                <Text style={styles.bodyTextSmall}>Seri No: {trackResult.ct.serial}</Text>
                <Text style={styles.bodyTextSmall}>Düzenleme: {trackResult.ct.issueDate} • Son Geçerlilik: {trackResult.ct.expiryDate}</Text>
              </View>
            )}
            {trackNotifications.length > 0 && (
              <View style={[styles.card, { gap: 8 }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="notifications-outline" size={18} color="#0c2340" />
                  <Text style={styles.cardTitle}>Bildirimler ({trackNotifications.length})</Text>
                </View>
                {trackNotifications.map((n) => (
                  <View key={n.id} style={[styles.listItemCol, { gap: 2 }]}>
                    <Text style={[styles.listItemTitle, { fontSize: 13 }]}>{n.title}</Text>
                    <Text style={styles.bodyTextSmall}>{n.message}</Text>
                    <Text style={[styles.bodyTextSmall, { color: '#64748b', fontSize: 11 }]}>{n.createdAt}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        {/* ==================== DEVLET ARŞİVİ ==================== */}
        {view === 'archive' && (
          <View style={{ gap: 16 }}>
            <View style={styles.card}>
              <View style={styles.cardTitleRow}>
                <Ionicons name="library-outline" size={22} color="#0c2340" />
                <Text style={styles.pageHeading}>Devlet Arşivi</Text>
              </View>
              <Text style={styles.pageSub}>
                Alp Özgür Cumhuriyeti resmi belge, karar ve tarihi kayıt arşivi.
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                {[
                  { id: 'browse' as const, label: 'Arşivde Ara', icon: 'search-outline' },
                  { id: 'query' as const, label: 'Sorgu Çalıştır', icon: 'document-text-outline' },
                  { id: 'addition' as const, label: 'Ekleme Yap', icon: 'add-circle-outline' },
                ].map((m) => {
                  const active = archiveMode === m.id;
                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => setArchiveMode(m.id)}
                      style={[
                        styles.secondaryBtn,
                        active && { backgroundColor: '#0c2340', borderColor: '#0c2340' },
                      ]}
                    >
                      <Ionicons
                        name={m.icon as keyof typeof Ionicons.glyphMap}
                        size={15}
                        color={active ? '#fff' : '#0c2340'}
                      />
                      <Text style={[styles.secondaryBtnText, active && { color: '#fff' }]}>
                        {m.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              {archiveMode === 'browse' && (
                <>
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      value={archiveSearch}
                      onChangeText={setArchiveSearch}
                      placeholder="Belge adı, belge no, kategori veya özet ara..."
                      placeholderTextColor="#94a3b8"
                    />
                    {archiveSearch.trim().length > 0 && (
                      <Pressable
                        onPress={() => setArchiveSearch('')}
                        style={[styles.secondaryBtn, { paddingHorizontal: 10 }]}
                      >
                        <Ionicons name="close" size={16} color="#0c2340" />
                      </Pressable>
                    )}
                  </View>
                  {(() => {
                    const cats = [
                      'Tümü',
                      ...Array.from(new Set(state.archiveDocs.map((d) => d.category || 'Genel'))),
                    ];
                    if (cats.length <= 1) return null;
                    return (
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginTop: 10 }}>
                        {cats.map((cat) => {
                          const active = archiveCategory === cat;
                          return (
                            <Pressable
                              key={cat}
                              onPress={() => setArchiveCategory(cat)}
                              style={[
                                styles.secondaryBtn,
                                { paddingVertical: 5, paddingHorizontal: 10 },
                                active && { backgroundColor: '#0c2340', borderColor: '#0c2340' },
                              ]}
                            >
                              <Text style={[styles.secondaryBtnText, { fontSize: 12 }, active && { color: '#fff' }]}>
                                {cat}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </ScrollView>
                    );
                  })()}
                </>
              )}
            </View>

            {archiveMode === 'query' && (
              <View style={[styles.card, { gap: 10 }]}>
                <Text style={styles.cardTitle}>Arşiv Sorgu Talebi (Sorgu Çalıştır)</Text>
                <Text style={styles.noteBox}>
                  Bu işlem birkaç iş günü sürer. Sonuç PDF olarak yüklenir ve Başvuru Sorgulama ekranında takip kodunuzla görüntülenir.
                </Text>
                <View style={[styles.fieldRow, isWide && { flexDirection: 'row' }]}>
                  <View style={styles.fieldCol}>
                    <Text style={styles.label}>Ad Soyad *</Text>
                    <TextInput
                      style={styles.input}
                      value={arReqName}
                      onChangeText={setArReqName}
                      placeholder="Adınız ve soyadınız"
                      placeholderTextColor="#94a3b8"
                    />
                  </View>
                  <View style={styles.fieldCol}>
                    <Text style={styles.label}>İletişim (E-posta / Kimlik No)</Text>
                    <TextInput
                      style={styles.input}
                      value={arReqContact}
                      onChangeText={setArReqContact}
                      placeholder="İsteğe bağlı"
                      placeholderTextColor="#94a3b8"
                    />
                  </View>
                </View>
                <View>
                  <Text style={styles.label}>Sorgu Konusu / Başlık *</Text>
                  <TextInput
                    style={styles.input}
                    value={arQueryTitle}
                    onChangeText={setArQueryTitle}
                    placeholder="Aramak istediğiniz belge veya konu"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
                <View>
                  <Text style={styles.label}>Sorgu Detayları *</Text>
                  <TextInput
                    style={[styles.input, { minHeight: 80, textAlignVertical: 'top' }]}
                    multiline
                    value={arQueryText}
                    onChangeText={setArQueryText}
                    placeholder="Dönem, belge no veya aranacak bilgileri detaylı yazın..."
                    placeholderTextColor="#94a3b8"
                  />
                </View>
                <Pressable
                  onPress={() => {
                    if (!arReqName.trim() || !arQueryTitle.trim() || !arQueryText.trim()) {
                      showToast('Lütfen ad soyad, sorgu konusu ve detaylarını doldurun.', 'error');
                      return;
                    }
                    const ref = generateRef('ARV');
                    const req: ArchiveRequest = {
                      ref,
                      requestType: 'query',
                      requesterName: arReqName.trim(),
                      requesterContact: arReqContact.trim(),
                      docNo: '',
                      title: arQueryTitle.trim(),
                      category: 'Sorgu',
                      queryText: arQueryText.trim(),
                      docDate: todayISO(),
                      summary: '',
                      status: 'pending',
                      decisionNote: '',
                      resultPdfUrl: '',
                      createdAt: nowStamp(),
                    };
                    setState((prev) => ({
                      ...prev,
                      archiveRequests: [req, ...prev.archiveRequests],
                      auditLog: appendAudit(prev, req.requesterName, `Devlet Arşivi sorgu talebi oluşturuldu: ${ref}`),
                    }));
                    dbSubmitArchiveRequest(req).catch((e: any) =>
                      showToast(`Supabase kayıt hatası: ${e?.message || e}`, 'error')
                    );
                    setArReqName('');
                    setArReqContact('');
                    setArQueryTitle('');
                    setArQueryText('');
                    setModalContent({
                      title: 'Arşiv Sorgu Talebi Alındı',
                      body: (
                        <View style={{ gap: 10, alignItems: 'center' }}>
                          <Ionicons name="document-text-outline" size={40} color="#0c2340" />
                          <Text style={styles.modalTextCenter}>
                            Talebiniz kaydedildi. İşlem birkaç iş günü sürer ve sonuç PDF olarak yüklenir.
                          </Text>
                          <View style={styles.refBox}>
                            <Text style={styles.refBoxLabel}>TAKİP KODUNUZ</Text>
                            <Text style={styles.refBoxCode}>{ref}</Text>
                          </View>
                        </View>
                      ),
                    });
                    showToast(`Sorgu talebi alındı: ${ref}`, 'success');
                  }}
                  style={styles.primaryBtn}
                >
                  <Ionicons name="paper-plane-outline" size={16} color="#fff" />
                  <Text style={styles.primaryBtnText}>Sorguyu Gönder</Text>
                </Pressable>
              </View>
            )}

            {archiveMode === 'addition' && (
              <View style={[styles.card, { gap: 10 }]}>
                <Text style={styles.cardTitle}>Arşive Belge Ekleme Talebi (Ekleme Yap)</Text>
                <Text style={styles.noteBox}>
                  Bu ekleme talebinin onaylanması birkaç iş günü sürer. Süreci Başvuru Sorgulama ekranında takip kodunuzla takip edebilirsiniz.
                </Text>
                <View style={[styles.fieldRow, isWide && { flexDirection: 'row' }]}>
                  <View style={styles.fieldCol}>
                    <Text style={styles.label}>Ad Soyad *</Text>
                    <TextInput
                      style={styles.input}
                      value={arReqName}
                      onChangeText={setArReqName}
                      placeholder="Adınız ve soyadınız"
                      placeholderTextColor="#94a3b8"
                    />
                  </View>
                  <View style={styles.fieldCol}>
                    <Text style={styles.label}>İletişim (E-posta / Kimlik No)</Text>
                    <TextInput
                      style={styles.input}
                      value={arReqContact}
                      onChangeText={setArReqContact}
                      placeholder="İsteğe bağlı"
                      placeholderTextColor="#94a3b8"
                    />
                  </View>
                </View>
                <View style={[styles.fieldRow, isWide && { flexDirection: 'row' }]}>
                  <View style={styles.fieldCol}>
                    <Text style={styles.label}>Belge No</Text>
                    <TextInput
                      style={styles.input}
                      value={arAddDocNo}
                      onChangeText={setArAddDocNo}
                      placeholder="Varsa belge numarası"
                      placeholderTextColor="#94a3b8"
                    />
                  </View>
                  <View style={styles.fieldCol}>
                    <Text style={styles.label}>Kategori</Text>
                    <TextInput
                      style={styles.input}
                      value={arAddCategory}
                      onChangeText={setArAddCategory}
                      placeholder="Genel, Kanun, Antlaşma..."
                      placeholderTextColor="#94a3b8"
                    />
                  </View>
                </View>
                <View style={[styles.fieldRow, isWide && { flexDirection: 'row' }]}>
                  <View style={styles.fieldCol}>
                    <Text style={styles.label}>Belge Başlığı *</Text>
                    <TextInput
                      style={styles.input}
                      value={arAddTitle}
                      onChangeText={setArAddTitle}
                      placeholder="Belge başlığı"
                      placeholderTextColor="#94a3b8"
                    />
                  </View>
                  <View style={styles.fieldCol}>
                    <Text style={styles.label}>Belge Tarihi (YYYY-AA-GG)</Text>
                    <TextInput
                      style={styles.input}
                      value={arAddDate}
                      onChangeText={setArAddDate}
                      placeholder={todayISO()}
                      placeholderTextColor="#94a3b8"
                    />
                  </View>
                </View>
                <View>
                  <Text style={styles.label}>Özet / İçerik *</Text>
                  <TextInput
                    style={[styles.input, { minHeight: 80, textAlignVertical: 'top' }]}
                    multiline
                    value={arAddSummary}
                    onChangeText={setArAddSummary}
                    placeholder="Eklenmesini istediğiniz belgenin özeti veya metni..."
                    placeholderTextColor="#94a3b8"
                  />
                </View>
                <Pressable
                  onPress={() => {
                    if (!arReqName.trim() || !arAddTitle.trim() || !arAddSummary.trim()) {
                      showToast('Lütfen ad soyad, belge başlığı ve özet/içerik alanlarını doldurun.', 'error');
                      return;
                    }
                    const ref = generateRef('DAE');
                    const req: ArchiveRequest = {
                      ref,
                      requestType: 'addition',
                      requesterName: arReqName.trim(),
                      requesterContact: arReqContact.trim(),
                      docNo: arAddDocNo.trim(),
                      title: arAddTitle.trim(),
                      category: arAddCategory.trim() || 'Genel',
                      queryText: '',
                      docDate: arAddDate.trim() || todayISO(),
                      summary: arAddSummary.trim(),
                      status: 'pending',
                      decisionNote: '',
                      resultPdfUrl: '',
                      createdAt: nowStamp(),
                    };
                    setState((prev) => ({
                      ...prev,
                      archiveRequests: [req, ...prev.archiveRequests],
                      auditLog: appendAudit(prev, req.requesterName, `Devlet Arşivi ekleme talebi oluşturuldu: ${ref}`),
                    }));
                    dbSubmitArchiveRequest(req).catch((e: any) =>
                      showToast(`Supabase kayıt hatası: ${e?.message || e}`, 'error')
                    );
                    setArReqName('');
                    setArReqContact('');
                    setArAddDocNo('');
                    setArAddCategory('');
                    setArAddTitle('');
                    setArAddDate('');
                    setArAddSummary('');
                    setModalContent({
                      title: 'Arşiv Ekleme Talebi Alındı',
                      body: (
                        <View style={{ gap: 10, alignItems: 'center' }}>
                          <Ionicons name="add-circle-outline" size={40} color="#0c2340" />
                          <Text style={styles.modalTextCenter}>
                            Talebiniz kaydedildi. Onaylanması birkaç iş günü sürer.
                          </Text>
                          <View style={styles.refBox}>
                            <Text style={styles.refBoxLabel}>TAKİP KODUNUZ</Text>
                            <Text style={styles.refBoxCode}>{ref}</Text>
                          </View>
                        </View>
                      ),
                    });
                    showToast(`Ekleme talebi alındı: ${ref}`, 'success');
                  }}
                  style={styles.primaryBtn}
                >
                  <Ionicons name="paper-plane-outline" size={16} color="#fff" />
                  <Text style={styles.primaryBtnText}>Ekleme Talebini Gönder</Text>
                </Pressable>
              </View>
            )}

            {currentUser && state.archiveRequests.length > 0 && (
              <View style={[styles.card, { gap: 10 }]}>
                <Text style={styles.cardTitle}>Arşiv Talepleri ({state.archiveRequests.length})</Text>
                {state.archiveRequests.map((req) => (
                  <View key={req.ref} style={[styles.listItemCol, { gap: 6 }]}>
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={styles.listItemTitle}>
                          {req.ref} • {req.requestType === 'query' ? 'Sorgu Talebi' : 'Ekleme Talebi'}
                        </Text>
                        <Text style={styles.bodyTextSmall}>
                          {req.requesterName} {req.requesterContact ? `(${req.requesterContact})` : ''} • {req.createdAt}
                        </Text>
                      </View>
                      {renderStatusBadge(req.status)}
                    </View>
                    <Text style={[styles.bodyText, styles.bold]}>
                      {req.title} {req.docNo ? `(${req.docNo})` : ''}
                    </Text>
                    {!!req.queryText && <Text style={styles.bodyTextSmall}>{req.queryText}</Text>}
                    {!!req.summary && <Text style={styles.bodyTextSmall}>{req.summary}</Text>}
                    {!!req.resultPdfUrl && (
                      <Pressable
                        onPress={() => Linking.openURL(req.resultPdfUrl)}
                        style={[styles.secondaryBtn, { alignSelf: 'flex-start' }]}
                      >
                        <Ionicons name="document-text-outline" size={14} color="#0c2340" />
                        <Text style={styles.secondaryBtnText}>Yüklenen PDF&apos;i Aç</Text>
                      </Pressable>
                    )}
                    {req.status === 'pending' && req.requestType === 'query' && (
                      <View style={{ gap: 6, marginTop: 4 }}>
                        <TextInput
                          style={styles.input}
                          value={arPdfUrls[req.ref] || ''}
                          onChangeText={(v) => setArPdfUrls((prev) => ({ ...prev, [req.ref]: v }))}
                          placeholder="Sonuç PDF bağlantısı (https://...)"
                          placeholderTextColor="#94a3b8"
                        />
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                          <Pressable
                            onPress={() => {
                              const pdfUrl = (arPdfUrls[req.ref] || '').trim();
                              if (!pdfUrl) {
                                showToast('Lütfen sonuç PDF bağlantısını girin.', 'error');
                                return;
                              }
                              setState((prev) => ({
                                ...prev,
                                archiveRequests: prev.archiveRequests.map((x) =>
                                  x.ref === req.ref
                                    ? {
                                        ...x,
                                        status: 'approved',
                                        resultPdfUrl: pdfUrl,
                                        decisionNote: `${currentUser.displayName} tarafından tamamlandı. Sonuç PDF yüklendi.`,
                                      }
                                    : x
                                ),
                              }));
                              dbCompleteArchiveQuery(req.ref, req.title, pdfUrl, currentUser.displayName).catch((e: any) =>
                                showToast(`Güncelleme hatası: ${e?.message || e}`, 'error')
                              );
                              showToast('Sorgu tamamlandı ve PDF yüklendi.', 'success');
                            }}
                            style={[styles.primaryBtn, { backgroundColor: '#166534', paddingVertical: 6 }]}
                          >
                            <Text style={styles.primaryBtnText}>Tamamla / PDF Yükle</Text>
                          </Pressable>
                          <Pressable
                            onPress={() => {
                              setState((prev) => ({
                                ...prev,
                                archiveRequests: prev.archiveRequests.map((x) =>
                                  x.ref === req.ref
                                    ? { ...x, status: 'rejected', decisionNote: `${currentUser.displayName} tarafından reddedildi.` }
                                    : x
                                ),
                              }));
                              dbRejectArchiveRequest(req.ref, req.title, currentUser.displayName).catch((e: any) =>
                                showToast(`Reddetme hatası: ${e?.message || e}`, 'error')
                              );
                              showToast('Talep reddedildi.', 'info');
                            }}
                            style={[styles.secondaryBtn, { borderColor: '#fecaca', backgroundColor: '#fef2f2', paddingVertical: 6 }]}
                          >
                            <Text style={[styles.secondaryBtnText, { color: '#991b1b' }]}>Reddet</Text>
                          </Pressable>
                        </View>
                      </View>
                    )}
                    {req.status === 'pending' && req.requestType === 'addition' && (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                        <Pressable
                          onPress={() => {
                            const doc: ArchiveDoc = {
                              id: generateId(),
                              docNo: req.docNo,
                              title: req.title,
                              category: req.category || 'Genel',
                              summary: req.summary,
                              docDate: req.docDate || todayISO(),
                              author: req.requesterName,
                              createdAt: nowStamp(),
                            };
                            setState((prev) => ({
                              ...prev,
                              archiveDocs: [doc, ...prev.archiveDocs],
                              archiveRequests: prev.archiveRequests.map((x) =>
                                x.ref === req.ref
                                  ? {
                                      ...x,
                                      status: 'approved',
                                      decisionNote: `${currentUser.displayName} tarafından onaylandı ve Devlet Arşivine eklendi.`,
                                    }
                                  : x
                              ),
                            }));
                            dbApproveArchiveAddition(req, doc, currentUser.displayName).catch((e: any) =>
                              showToast(`Onay hatası: ${e?.message || e}`, 'error')
                            );
                            showToast('Talep onaylandı ve arşive eklendi.', 'success');
                          }}
                          style={[styles.primaryBtn, { backgroundColor: '#166534', paddingVertical: 6 }]}
                        >
                          <Text style={styles.primaryBtnText}>Onayla ve Arşive Ekle</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            setState((prev) => ({
                              ...prev,
                              archiveRequests: prev.archiveRequests.map((x) =>
                                x.ref === req.ref
                                  ? { ...x, status: 'rejected', decisionNote: `${currentUser.displayName} tarafından reddedildi.` }
                                  : x
                              ),
                            }));
                            dbRejectArchiveRequest(req.ref, req.title, currentUser.displayName).catch((e: any) =>
                              showToast(`Reddetme hatası: ${e?.message || e}`, 'error')
                            );
                            showToast('Talep reddedildi.', 'info');
                          }}
                          style={[styles.secondaryBtn, { borderColor: '#fecaca', backgroundColor: '#fef2f2', paddingVertical: 6 }]}
                        >
                          <Text style={[styles.secondaryBtnText, { color: '#991b1b' }]}>Reddet</Text>
                        </Pressable>
                      </View>
                    )}
                    <Pressable
                      onPress={() => {
                        setState((prev) => ({
                          ...prev,
                          archiveRequests: prev.archiveRequests.filter((x) => x.ref !== req.ref),
                        }));
                        dbDeleteArchiveRequest(req.ref, req.title, currentUser.displayName).catch((e: any) =>
                          showToast(`Silme hatası: ${e?.message || e}`, 'error')
                        );
                        showToast('Arşiv talebi silindi.', 'info');
                      }}
                      style={[styles.secondaryBtn, { alignSelf: 'flex-start', borderColor: '#fecaca', backgroundColor: '#fef2f2', paddingVertical: 4, paddingHorizontal: 8 }]}
                    >
                      <Text style={[styles.secondaryBtnText, { color: '#991b1b', fontSize: 11 }]}>Talebi Sil</Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            )}

            {currentUser && (
              <View style={[styles.card, { gap: 10 }]}>
                <Text style={styles.cardTitle}>Arşiv Belgesi Ekle</Text>
                <View style={[styles.fieldRow, isWide && { flexDirection: 'row' }]}>
                  <View style={styles.fieldCol}>
                    <Text style={styles.label}>Belge No</Text>
                    <TextInput
                      style={styles.input}
                      value={archDocNo}
                      onChangeText={setArchDocNo}
                      placeholder="Örn: DA-2026-01"
                      placeholderTextColor="#94a3b8"
                    />
                  </View>
                  <View style={styles.fieldCol}>
                    <Text style={styles.label}>Kategori</Text>
                    <TextInput
                      style={styles.input}
                      value={archCategory}
                      onChangeText={setArchCategory}
                      placeholder="Genel, Kanun, Antlaşma..."
                      placeholderTextColor="#94a3b8"
                    />
                  </View>
                </View>
                <View style={[styles.fieldRow, isWide && { flexDirection: 'row' }]}>
                  <View style={styles.fieldCol}>
                    <Text style={styles.label}>Belge Başlığı *</Text>
                    <TextInput
                      style={styles.input}
                      value={archTitle}
                      onChangeText={setArchTitle}
                      placeholder="Belge başlığı"
                      placeholderTextColor="#94a3b8"
                    />
                  </View>
                  <View style={styles.fieldCol}>
                    <Text style={styles.label}>Belge Tarihi (YYYY-AA-GG)</Text>
                    <TextInput
                      style={styles.input}
                      value={archDate}
                      onChangeText={setArchDate}
                      placeholder={todayISO()}
                      placeholderTextColor="#94a3b8"
                    />
                  </View>
                </View>
                <View>
                  <Text style={styles.label}>Özet / İçerik</Text>
                  <TextInput
                    style={[styles.input, { minHeight: 72, textAlignVertical: 'top' }]}
                    multiline
                    value={archSummary}
                    onChangeText={setArchSummary}
                    placeholder="Belge özeti veya arşiv açıklaması..."
                    placeholderTextColor="#94a3b8"
                  />
                </View>
                <Pressable
                  onPress={() => {
                    const title = archTitle.trim();
                    if (!title) {
                      showToast('Lütfen belge başlığını girin.', 'error');
                      return;
                    }
                    const doc: ArchiveDoc = {
                      id: generateId(),
                      docNo: archDocNo.trim(),
                      title,
                      category: archCategory.trim() || 'Genel',
                      summary: archSummary.trim(),
                      docDate: archDate.trim() || todayISO(),
                      author: currentUser.displayName,
                      createdAt: nowStamp(),
                    };
                    setState((prev) => ({
                      ...prev,
                      archiveDocs: [doc, ...prev.archiveDocs],
                      auditLog: appendAudit(prev, currentUser.displayName, `Devlet Arşivi belgesi eklendi: ${doc.title}`),
                    }));
                    dbCreateArchiveDoc(doc, currentUser.displayName).catch((e: any) =>
                      showToast(`Arşiv kayıt hatası: ${e?.message || e}`, 'error')
                    );
                    setArchDocNo('');
                    setArchTitle('');
                    setArchCategory('');
                    setArchDate('');
                    setArchSummary('');
                    showToast('Arşiv belgesi eklendi.', 'success');
                  }}
                  style={styles.primaryBtn}
                >
                  <Ionicons name="add-circle-outline" size={16} color="#fff" />
                  <Text style={styles.primaryBtnText}>Arşive Kaydet</Text>
                </Pressable>
              </View>
            )}

            <View style={[styles.card, { gap: 10 }]}>
              <Text style={styles.cardTitle}>Arşiv Kayıtları</Text>
              {(() => {
                const q = archiveSearch.trim().toLowerCase();
                const list = state.archiveDocs.filter((d) => {
                  const catOk = archiveCategory === 'Tümü' || (d.category || 'Genel') === archiveCategory;
                  const qOk =
                    !q ||
                    d.title.toLowerCase().includes(q) ||
                    d.docNo.toLowerCase().includes(q) ||
                    d.category.toLowerCase().includes(q) ||
                    d.summary.toLowerCase().includes(q);
                  return catOk && qOk;
                });
                if (list.length === 0) {
                  return (
                    <Text style={styles.bodyTextSmall}>
                      {state.archiveDocs.length === 0
                        ? 'Devlet Arşivinde henüz kayıtlı belge bulunmuyor.'
                        : 'Aramanızla eşleşen arşiv belgesi bulunamadı.'}
                    </Text>
                  );
                }
                return list.map((d) => (
                  <View key={d.id} style={[styles.listItemCol, { gap: 4 }]}>
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={styles.listItemTitle}>
                          {d.title} {d.docNo ? `(${d.docNo})` : ''}
                        </Text>
                        <Text style={[styles.bodyTextSmall, { color: '#475569' }]}>
                          {d.category || 'Genel'} • {d.docDate || 'Tarih yok'} {d.author ? `• ${d.author}` : ''}
                        </Text>
                      </View>
                      {currentUser && (
                        <Pressable
                          onPress={() => {
                            setState((prev) => ({
                              ...prev,
                              archiveDocs: prev.archiveDocs.filter((x) => x.id !== d.id),
                              auditLog: appendAudit(prev, currentUser.displayName, `Devlet Arşivi belgesi silindi: ${d.title}`),
                            }));
                            dbDeleteArchiveDoc(d.id, d.title, currentUser.displayName).catch((e: any) =>
                              showToast(`Arşiv silme hatası: ${e?.message || e}`, 'error')
                            );
                            showToast('Arşiv belgesi silindi.', 'info');
                          }}
                          style={[styles.secondaryBtn, { borderColor: '#fecaca', backgroundColor: '#fef2f2', paddingVertical: 5, paddingHorizontal: 10 }]}
                        >
                          <Ionicons name="trash-outline" size={14} color="#991b1b" />
                        </Pressable>
                      )}
                    </View>
                    {!!d.summary && <Text style={styles.bodyText}>{d.summary}</Text>}
                  </View>
                ));
              })()}
            </View>
          </View>
        )}

        {/* ==================== e-ALP GİRİŞİ / HESAP ==================== */}
        {view === 'admin' && currentCitizen && (!currentUser || adminViewAsCitizen) && (
          <View style={[styles.card, { gap: 14 }]}>
            <View style={styles.rowBetween}>
              <View>
                <Text style={styles.pageHeading}>e-Alp Vatandaş Hesabı</Text>
                <Text style={styles.pageSub}>
                  {currentCitizen.fullName} • {currentCitizen.ackn}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                {currentUser && (
                  <Pressable
                    onPress={() => setAdminViewAsCitizen(false)}
                    style={styles.secondaryBtn}
                  >
                    <Text style={styles.secondaryBtnText}>Yönetim Paneline Dön</Text>
                  </Pressable>
                )}
                <Pressable
                  onPress={() => {
                    setCurrentUser(null);
                    setCurrentCitizen(null);
                    setAdminViewAsCitizen(false);
                    setView('home');
                    showToast('Oturum kapatıldı.', 'info');
                  }}
                  style={[styles.secondaryBtn, { borderColor: '#fecaca', backgroundColor: '#fef2f2' }]}
                >
                  <Text style={[styles.secondaryBtnText, { color: '#991b1b' }]}>Çıkış Yap</Text>
                </Pressable>
              </View>
            </View>
            <View style={styles.listItemCol}>
              <Text style={styles.listItemTitle}>Kayıtlı Kimlik Bilgileri</Text>
              <Text style={styles.bodyTextSmall}>Anne / Baba Adı: {currentCitizen.motherName || '—'} / {currentCitizen.fatherName || '—'}</Text>
              <Text style={styles.bodyTextSmall}>Doğum Yeri: {currentCitizen.birthPlace || '—'}</Text>
              <Text style={styles.bodyTextSmall}>Bölge / Eyalet: {currentCitizen.region}</Text>
              <Text style={styles.bodyTextSmall}>Seri No: {currentCitizen.serial}</Text>
              <Text style={styles.bodyTextSmall}>
                Düzenleme: {currentCitizen.issueDate} • Son Geçerlilik: {currentCitizen.expiryDate}
              </Text>
            </View>
            <View style={[styles.listItemCol, { gap: 8 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="notifications-outline" size={18} color="#0c2340" />
                <Text style={styles.listItemTitle}>Bildirimler ({notifications.length})</Text>
              </View>
              {notifications.length === 0 ? (
                <Text style={styles.bodyTextSmall}>Henüz bildirim bulunmuyor.</Text>
              ) : (
                notifications.map((n) => (
                  <View key={n.id} style={{ paddingVertical: 6, borderTopWidth: 1, borderTopColor: '#e2e8f0', gap: 2 }}>
                    <Text style={[styles.bodyTextSmall, styles.bold, { color: '#0c2340' }]}>{n.title}</Text>
                    <Text style={styles.bodyTextSmall}>{n.message}</Text>
                    <Text style={[styles.bodyTextSmall, { color: '#64748b', fontSize: 11 }]}>{n.createdAt}</Text>
                  </View>
                ))
              )}
            </View>
            {currentCitizen.mustChangePassword ? (
              <View style={[styles.listItemCol, { backgroundColor: '#fffbeb', borderColor: '#fde68a', gap: 8 }]}>
                <Text style={[styles.listItemTitle, { color: '#92400e' }]}>
                  Kalıcı Şifre Belirleyin
                </Text>
                <Text style={styles.bodyTextSmall}>
                  Tek seferlik şifreyle giriş yaptınız. Devam etmek için yeni bir kalıcı şifre belirleyin; tek seferlik şifre iptal edilecektir.
                </Text>
                <TextInput
                  style={styles.input}
                  value={newCitizenPassword}
                  onChangeText={setNewCitizenPassword}
                  secureTextEntry
                  placeholder="Yeni şifreniz (en az 4 karakter)"
                  placeholderTextColor="#94a3b8"
                />
                <Pressable onPress={handleSetCitizenPassword} style={styles.primaryBtn}>
                  <Text style={styles.primaryBtnText}>Kalıcı Şifreyi Kaydet</Text>
                </Pressable>
              </View>
            ) : (
              <View style={[styles.listItemCol, { gap: 8 }]}>
                <Text style={styles.listItemTitle}>Şifre Değiştir</Text>
                <TextInput
                  style={styles.input}
                  value={citizenCurrentPass}
                  onChangeText={setCitizenCurrentPass}
                  secureTextEntry
                  placeholder="Mevcut şifreniz"
                  placeholderTextColor="#94a3b8"
                />
                <TextInput
                  style={styles.input}
                  value={citizenNewPass}
                  onChangeText={setCitizenNewPass}
                  secureTextEntry
                  placeholder="Yeni şifreniz (en az 4 karakter)"
                  placeholderTextColor="#94a3b8"
                />
                <Pressable onPress={handleChangeCitizenPassword} style={styles.secondaryBtn}>
                  <Text style={styles.secondaryBtnText}>Şifreyi Güncelle</Text>
                </Pressable>
              </View>
            )}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable onPress={() => setView('renewal')} style={[styles.primaryBtn, { flex: 1, backgroundColor: '#b91c1c' }]}>
                <Text style={styles.primaryBtnText}>Kimlik Yenileme İsteği</Text>
              </Pressable>
              <Pressable onPress={() => setView('track')} style={[styles.secondaryBtn, { justifyContent: 'center' }]}>
                <Text style={styles.secondaryBtnText}>Başvuru Sorgula</Text>
              </Pressable>
            </View>
          </View>
        )}

        {view === 'admin' && !currentUser && !currentCitizen && (
          <View style={[styles.card, { maxWidth: 460, width: '100%', alignSelf: 'center' }]}>
            {state.admins.length === 0 ? (
              <View style={styles.formStack}>
                <View style={{ alignItems: 'center', marginBottom: 4 }}>
                  <Ionicons name="shield-checkmark" size={38} color="#0c2340" />
                  <Text style={[styles.pageHeading, { textAlign: 'center', marginTop: 8 }]}>
                    İlk Yetkili Hesap Kurulumu
                  </Text>
                  <Text style={[styles.pageSub, { textAlign: 'center' }]}>
                    Önce vatandaşlık başvurusu yapın, ardından takip kodu, kimlik kodu, seri no, rol ve şifre girerek kurucu yetkili hesabınızı açın.
                  </Text>
                </View>

                <Pressable
                  onPress={() => setView('citizenship')}
                  style={[styles.secondaryBtn, { alignSelf: 'stretch', justifyContent: 'center' }]}
                >
                  <Ionicons name="document-text-outline" size={16} color="#0c2340" />
                  <Text style={styles.secondaryBtnText}>Önce Vatandaşlık Başvurusu Yap</Text>
                </Pressable>

                <View>
                  <Text style={styles.label}>Başvuru Takip Kodu *</Text>
                  <TextInput
                    style={styles.input}
                    value={setupRef}
                    onChangeText={setSetupRef}
                    autoCapitalize="characters"
                    placeholder="Başvuru takip kodunuz"
                    placeholderTextColor="#94a3b8"
                  />
                  {(() => {
                    const q = setupRef.trim().toUpperCase();
                    if (!q) return null;
                    const match = state.citizenshipApps.find((a) => a.ref.toUpperCase() === q);
                    return match ? (
                      <Text style={{ fontSize: 12, color: '#047857', marginTop: 4, fontWeight: '600' }}>
                        Başvuru bulundu: {match.fullName} ({match.region})
                      </Text>
                    ) : (
                      <Text style={{ fontSize: 12, color: '#b91c1c', marginTop: 4 }}>
                        Bu takip koduna ait başvuru bulunamadı.
                      </Text>
                    );
                  })()}
                </View>
                <View>
                  <Text style={styles.label}>Kimlik Kodu (eyaletKodu|numara) *</Text>
                  <TextInput
                    style={styles.input}
                    value={setupAckn}
                    onChangeText={setSetupAckn}
                    autoCapitalize="characters"
                    placeholder="eyaletKodu|numara"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
                <View>
                  <Text style={styles.label}>Seri No *</Text>
                  <TextInput
                    style={styles.input}
                    value={setupSerial}
                    onChangeText={setSetupSerial}
                    autoCapitalize="characters"
                    placeholder="Seri numarası"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
                <View>
                  <Text style={styles.label}>Rol / Görev Unvanı *</Text>
                  <TextInput
                    style={styles.input}
                    value={setupRole}
                    onChangeText={setSetupRole}
                    placeholder="Örn: Cumhurbaşkanı, Bakan"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
                <View>
                  <Text style={styles.label}>Şifre * (en az 4 karakter)</Text>
                  <TextInput
                    style={styles.input}
                    value={setupPassword}
                    onChangeText={setSetupPassword}
                    secureTextEntry
                    placeholder="Şifre belirleyin"
                    placeholderTextColor="#94a3b8"
                  />
                </View>

                <Pressable onPress={handleCreateFirstAdmin} style={styles.primaryBtn}>
                  <Ionicons name="person-add" size={16} color="#fff" />
                  <Text style={styles.primaryBtnText}>Başvuruyu Onayla ve Yetkili Hesabı Aç</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.formStack}>
                <View style={{ alignItems: 'center', marginBottom: 4 }}>
                  <Ionicons name="lock-closed" size={36} color="#0c2340" />
                  <Text style={[styles.pageHeading, { textAlign: 'center', marginTop: 8 }]}>
                    e-Alp Girişi
                  </Text>
                  <Text style={[styles.pageSub, { textAlign: 'center' }]}>
                    Yetkili hesapla giriş yaptığınızda Ülke Yönetim Paneli otomatik açılır. Vatandaşlar kimlik numarasıyla girebilir.
                  </Text>
                </View>

                <View>
                  <Text style={styles.label}>Yetkili Adı veya Kimlik No</Text>
                  <TextInput
                    style={styles.input}
                    value={loginId}
                    onChangeText={setLoginId}
                    autoCapitalize="none"
                    placeholder="Yetkili adı veya eyaletKodu|numara"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
                <View>
                  <Text style={styles.label}>Parola (Yetkili hesaplar için)</Text>
                  <TextInput
                    style={styles.input}
                    value={loginPassword}
                    onChangeText={setLoginPassword}
                    secureTextEntry
                    placeholder="Parolanız"
                    placeholderTextColor="#94a3b8"
                  />
                </View>
                <Pressable onPress={handleEAlpLogin} style={styles.primaryBtn}>
                  <Ionicons name="log-in" size={16} color="#fff" />
                  <Text style={styles.primaryBtnText}>e-Alp Girişi Yap</Text>
                </Pressable>
              </View>
            )}
          </View>
        )}

        {view === 'admin' && currentUser && !adminViewAsCitizen && (
          <View style={{ gap: 16 }}>
            {/* Admin Top Bar */}
            <View style={[styles.card, styles.rowBetween, { flexWrap: 'wrap', gap: 10 }]}>
              <View>
                <Text style={styles.pageHeading}>Ülke Yönetimi</Text>
                <Text style={styles.pageSub}>
                  {currentUser.displayName} • {currentUser.roleTitle}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                <Pressable
                  onPress={() => {
                    const matched = currentUser.ackn
                      ? state.citizens.find((c) => c.ackn === currentUser.ackn) || null
                      : null;
                    if (!matched) {
                      showToast('Bu yetkili hesaba bağlı vatandaşlık kaydı bulunamadı.', 'info');
                      return;
                    }
                    setCurrentCitizen(matched);
                    setAdminViewAsCitizen(true);
                  }}
                  style={[styles.secondaryBtn, { backgroundColor: '#eff6ff', borderColor: '#bfdbfe' }]}
                >
                  <Text style={[styles.secondaryBtnText, { color: '#0c2340' }]}>Vatandaş e-Alp Panelim</Text>
                </Pressable>
                <Pressable
                  onPress={() =>
                    setModalContent({
                      title: 'Tüm Verileri Temizle',
                      body: (
                        <View style={{ gap: 12 }}>
                          <Text style={styles.bodyText}>
                            Tüm ülke ayarları, bölgeler, vatandaşlar, başvurular, kararnameler ve yetkili
                            hesaplar sıfırlanacaktır. Emin misiniz?
                          </Text>
                          <Pressable
                            onPress={handleResetAllData}
                            style={[styles.primaryBtn, { backgroundColor: '#b91c1c' }]}
                          >
                            <Text style={styles.primaryBtnText}>Evet, Her Şeyi Temizle</Text>
                          </Pressable>
                        </View>
                      ),
                    })
                  }
                  style={styles.secondaryBtn}
                >
                  <Text style={styles.secondaryBtnText}>Temizle</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setCurrentUser(null);
                    setView('home');
                    showToast('Oturum kapatıldı.', 'info');
                  }}
                  style={[styles.secondaryBtn, { borderColor: '#fecaca', backgroundColor: '#fef2f2' }]}
                >
                  <Text style={[styles.secondaryBtnText, { color: '#991b1b' }]}>Çıkış Yap</Text>
                </Pressable>
              </View>
            </View>

            {/* Admin Tabs */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {[
                { id: 'overview', label: 'Genel Bakış' },
                { id: 'citizenship', label: `Vatandaşlık (${pendingCzCount})` },
                { id: 'renewals', label: `Kimlik Yenileme (${pendingRnCount})` },
                { id: 'registry', label: `Nüfus Kütüğü (${state.citizens.length})` },
                { id: 'chat', label: 'Yetkili Sohbet' },
                { id: 'settings', label: 'Ülke Ayarları' },
              ].map((t) => {
                const active = adminTab === t.id;
                return (
                  <Pressable
                    key={t.id}
                    onPress={() => setAdminTab(t.id as AdminTab)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{t.label}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Overview Tab */}
            {adminTab === 'overview' && (
              <View style={{ gap: 16 }}>
                <View style={[styles.gridRow, isWide && styles.gridRowWide]}>
                  <View style={[styles.card, { flex: 1 }]}>
                    <Text style={styles.kpiLabel}>Toplam Vatandaş</Text>
                    <Text style={styles.kpiValue}>{state.citizens.length}</Text>
                  </View>
                  <View style={[styles.card, { flex: 1 }]}>
                    <Text style={styles.kpiLabel}>Bekleyen Vatandaşlık</Text>
                    <Text style={styles.kpiValue}>{pendingCzCount}</Text>
                  </View>
                  <View style={[styles.card, { flex: 1 }]}>
                    <Text style={styles.kpiLabel}>Bekleyen Yenileme</Text>
                    <Text style={styles.kpiValue}>{pendingRnCount}</Text>
                  </View>
                  <View style={[styles.card, { flex: 1 }]}>
                    <Text style={styles.kpiLabel}>Hazine</Text>
                    <Text style={styles.kpiValue}>
                      {state.settings.budget} {currencyLabel}
                    </Text>
                  </View>
                </View>

                <View style={styles.card}>
                  <Text style={styles.cardTitle}>İşlem Günlüğü</Text>
                  {state.auditLog.length === 0 ? (
                    <Text style={styles.emptyHint}>Henüz işlem kaydı bulunmamaktadır.</Text>
                  ) : (
                    <View style={{ gap: 8, marginTop: 10 }}>
                      {state.auditLog.slice(0, 15).map((log) => (
                        <View key={log.id} style={styles.listItemCol}>
                          <View style={styles.rowBetween}>
                            <Text style={styles.listItemTitle}>{log.actor}</Text>
                            <Text style={styles.listItemSub}>{log.time}</Text>
                          </View>
                          <Text style={styles.listItemSub}>{log.text}</Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              </View>
            )}

            {/* Citizenship Queue Tab */}
            {adminTab === 'citizenship' && (
              <View style={[styles.card, { gap: 12 }]}>
                <View style={styles.chipWrap}>
                  {(['all', 'pending', 'approved', 'rejected'] as const).map((f) => (
                    <Pressable
                      key={f}
                      onPress={() => setCzFilter(f)}
                      style={[styles.chip, czFilter === f && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, czFilter === f && styles.chipTextActive]}>
                        {f === 'all'
                          ? 'Tümü'
                          : f === 'pending'
                          ? 'Beklemede'
                          : f === 'approved'
                          ? 'Onaylandı'
                          : 'Reddedildi'}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                {state.citizenshipApps.filter((a) => czFilter === 'all' || a.status === czFilter)
                  .length === 0 ? (
                  <Text style={styles.emptyHint}>Bu filtrede vatandaşlık başvurusu yok.</Text>
                ) : (
                  state.citizenshipApps
                    .filter((a) => czFilter === 'all' || a.status === czFilter)
                    .map((a) => (
                      <View key={a.ref} style={styles.listItemCol}>
                        <View style={styles.rowBetween}>
                          <Text style={styles.codeTag}>{a.ref}</Text>
                          {renderStatusBadge(a.status)}
                        </View>
                        <Text style={styles.listItemTitle}>{a.fullName}</Text>
                        <Text style={styles.listItemSub}>
                          {a.region} • {a.createdAt}
                        </Text>
                        <Text style={styles.bodyTextSmall}>{a.statement}</Text>
                        {a.status === 'pending' && (
                          <View style={{ gap: 8, marginTop: 8 }}>
                            <View>
                              <Text style={styles.label}>Verilecek Kimlik No (eyaletKodu|numara) *</Text>
                              <TextInput
                                style={styles.input}
                                value={approvalAckns[a.ref] || ''}
                                onChangeText={(val) =>
                                  setApprovalAckns((prev) => ({
                                    ...prev,
                                    [a.ref]: val,
                                  }))
                                }
                                placeholder="Kimlik numarası girin"
                                placeholderTextColor="#94a3b8"
                                autoCapitalize="characters"
                              />
                            </View>
                            <View>
                              <Text style={styles.label}>Verilecek Seri No *</Text>
                              <TextInput
                                style={styles.input}
                                value={approvalSerials[a.ref] || ''}
                                onChangeText={(val) =>
                                  setApprovalSerials((prev) => ({
                                    ...prev,
                                    [a.ref]: val,
                                  }))
                                }
                                placeholder="Seri numarası girin"
                                placeholderTextColor="#94a3b8"
                                autoCapitalize="characters"
                              />
                            </View>
                            <View style={{ flexDirection: 'row', gap: 8 }}>
                              <Pressable
                                onPress={() => decideCitizenship(a.ref, 'approved')}
                                style={[styles.smallBtn, { backgroundColor: '#166534' }]}
                              >
                                <Text style={styles.smallBtnText}>Onayla</Text>
                              </Pressable>
                              <Pressable
                                onPress={() => decideCitizenship(a.ref, 'rejected')}
                                style={[styles.smallBtn, { backgroundColor: '#b91c1c' }]}
                              >
                                <Text style={styles.smallBtnText}>Reddet</Text>
                              </Pressable>
                            </View>
                          </View>
                        )}
                        {a.status === 'approved' && (() => {
                          const stageIdx = getCitizenshipStageIndex(a.status, a.decisionNote);
                          return (
                            <View style={{ gap: 6, marginTop: 8 }}>
                              <Text style={styles.listItemSub}>
                                Mevcut hareket: {CITIZENSHIP_STEPS[stageIdx]}
                              </Text>
                              <View style={styles.chipWrap}>
                                {[1, 2, 3].map((idx) => {
                                  const label =
                                    idx === 1
                                      ? 'Onaylandı'
                                      : idx === 2
                                      ? 'Kimlik basılıyor'
                                      : 'Basım tamamlandı';
                                  const active = stageIdx === idx;
                                  return (
                                    <Pressable
                                      key={idx}
                                      onPress={() => handleUpdateCitizenshipStage(a.ref, a.fullName, idx)}
                                      style={[styles.chip, active && styles.chipActive]}
                                    >
                                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                                        {label}
                                      </Text>
                                    </Pressable>
                                  );
                                })}
                              </View>
                            </View>
                          );
                        })()}
                        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 8 }}>
                          <Pressable
                            onPress={() => handleDeleteCitizenshipApp(a)}
                            style={[styles.smallBtn, { backgroundColor: '#7f1d1d', flexDirection: 'row', alignItems: 'center', gap: 4 }]}
                          >
                            <Ionicons name="trash-outline" size={14} color="#fff" />
                            <Text style={styles.smallBtnText}>Kaydı Sil</Text>
                          </Pressable>
                        </View>
                      </View>
                    ))
                )}
              </View>
            )}

            {/* Renewal Queue Tab */}
            {adminTab === 'renewals' && (
              <View style={[styles.card, { gap: 12 }]}>
                <View style={styles.chipWrap}>
                  {(['all', 'pending', 'approved', 'rejected'] as const).map((f) => (
                    <Pressable
                      key={f}
                      onPress={() => setRnFilter(f)}
                      style={[styles.chip, rnFilter === f && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, rnFilter === f && styles.chipTextActive]}>
                        {f === 'all'
                          ? 'Tümü'
                          : f === 'pending'
                          ? 'Beklemede'
                          : f === 'approved'
                          ? 'Onaylandı'
                          : 'Reddedildi'}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                {state.renewalRequests.filter((r) => rnFilter === 'all' || r.status === rnFilter)
                  .length === 0 ? (
                  <Text style={styles.emptyHint}>Bu filtrede kimlik yenileme talebi yok.</Text>
                ) : (
                  state.renewalRequests
                    .filter((r) => rnFilter === 'all' || r.status === rnFilter)
                    .map((r) => (
                      <View key={r.ref} style={styles.listItemCol}>
                        <View style={styles.rowBetween}>
                          <Text style={[styles.codeTag, { color: '#b91c1c', backgroundColor: '#fef2f2' }]}>
                            {r.ref}
                          </Text>
                          {renderStatusBadge(r.status)}
                        </View>
                        <Text style={styles.listItemTitle}>
                          {r.fullName} ({r.ackn})
                        </Text>
                        <Text style={styles.listItemSub}>
                          {r.delivery} • {r.createdAt}
                        </Text>
                        {r.status === 'pending' && (
                          <View style={{ gap: 8, marginTop: 8 }}>
                            <View>
                              <Text style={styles.label}>Yeni Seri No *</Text>
                              <TextInput
                                style={styles.input}
                                value={renewalSerials[r.ref] || ''}
                                onChangeText={(val) =>
                                  setRenewalSerials((prev) => ({
                                    ...prev,
                                    [r.ref]: val,
                                  }))
                                }
                                placeholder="Yeni seri numarası girin"
                                placeholderTextColor="#94a3b8"
                                autoCapitalize="characters"
                              />
                            </View>
                            <View style={{ flexDirection: 'row', gap: 8 }}>
                              <Pressable
                                onPress={() => decideRenewal(r.ref, 'approved')}
                                style={[styles.smallBtn, { backgroundColor: '#166534' }]}
                              >
                                <Text style={styles.smallBtnText}>Onayla</Text>
                              </Pressable>
                              <Pressable
                                onPress={() => decideRenewal(r.ref, 'rejected')}
                                style={[styles.smallBtn, { backgroundColor: '#b91c1c' }]}
                              >
                                <Text style={styles.smallBtnText}>Reddet</Text>
                              </Pressable>
                            </View>
                          </View>
                        )}
                      </View>
                    ))
                )}
              </View>
            )}

            {/* Registry Tab */}
            {adminTab === 'registry' && (
              <View style={[styles.card, { gap: 12 }]}>
                <TextInput
                  style={styles.input}
                  value={registrySearch}
                  onChangeText={setRegistrySearch}
                  placeholder="Ad, kimlik no veya bölge ara..."
                  placeholderTextColor="#94a3b8"
                />
                {state.citizens.filter((c) =>
                  `${c.ackn} ${c.fullName} ${c.region}`
                    .toLowerCase()
                    .includes(registrySearch.trim().toLowerCase())
                ).length === 0 ? (
                  <Text style={styles.emptyHint}>Kayıtlı vatandaş bulunmuyor.</Text>
                ) : (
                  state.citizens
                    .filter((c) =>
                      `${c.ackn} ${c.fullName} ${c.region}`
                        .toLowerCase()
                        .includes(registrySearch.trim().toLowerCase())
                    )
                    .map((c) => (
                      <View key={c.ackn} style={styles.listItem}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.listItemTitle}>{c.fullName}</Text>
                          <Text style={styles.listItemSub}>
                            {c.ackn} • {c.region} • {c.serial}
                          </Text>
                        </View>
                        <View style={{ flexDirection: 'row', gap: 6 }}>
                          <Pressable
                            onPress={() => handleIssueOneTimePassword(c)}
                            style={[styles.secondaryBtn, { backgroundColor: '#fffbeb', borderColor: '#fcd34d' }]}
                          >
                            <Text style={[styles.secondaryBtnText, { color: '#92400e' }]}>Şifre Ver</Text>
                          </Pressable>
                          <Pressable
                            onPress={() =>
                              setModalContent({
                                title: `Vatandaş Detayı • ${c.fullName}`,
                                body: (
                                  <View style={{ gap: 6 }}>
                                    <Text style={styles.bodyText}><Text style={styles.bold}>Kimlik No:</Text> {c.ackn}</Text>
                                    <Text style={styles.bodyText}><Text style={styles.bold}>Anne / Baba Adı:</Text> {c.motherName || '—'} / {c.fatherName || '—'}</Text>
                                    <Text style={styles.bodyText}><Text style={styles.bold}>Doğum Yeri:</Text> {c.birthPlace || '—'}</Text>
                                    <Text style={styles.bodyText}><Text style={styles.bold}>Bölge / Eyalet:</Text> {c.region}</Text>
                                    <Text style={styles.bodyText}><Text style={styles.bold}>Seri No:</Text> {c.serial}</Text>
                                    <Text style={styles.bodyText}><Text style={styles.bold}>Meslek:</Text> {c.profession}</Text>
                                    <Text style={styles.bodyText}><Text style={styles.bold}>Düzenleme:</Text> {c.issueDate}</Text>
                                    <Text style={styles.bodyText}><Text style={styles.bold}>Son Geçerlilik:</Text> {c.expiryDate}</Text>
                                    <Text style={styles.bodyText}><Text style={styles.bold}>Şifre Durumu:</Text> {c.mustChangePassword && c.oneTimePassword ? `Tek seferlik şifre aktif (${c.oneTimePassword})` : c.password ? 'Kalıcı şifre tanımlı' : 'Tanımsız'}</Text>
                                  </View>
                                ),
                              })
                            }
                            style={styles.secondaryBtn}
                          >
                            <Text style={styles.secondaryBtnText}>Detay</Text>
                          </Pressable>
                          <Pressable
                            onPress={() => handleDeleteCitizen(c)}
                            style={[styles.smallBtn, { backgroundColor: '#b91c1c' }]}
                          >
                            <Text style={styles.smallBtnText}>Sil</Text>
                          </Pressable>
                        </View>
                        <View style={[styles.fieldRow, isWide && { flexDirection: 'row' }, { marginTop: 8 }]}>
                          <TextInput
                            style={[styles.input, { flex: 1 }]}
                            value={promoteCitizenRoles[c.ackn] || ''}
                            onChangeText={(val) =>
                              setPromoteCitizenRoles((prev) => ({ ...prev, [c.ackn]: val }))
                            }
                            placeholder="Yetkili rolü / görev unvanı"
                            placeholderTextColor="#94a3b8"
                          />
                          <Pressable
                            onPress={() => handlePromoteCitizenToAdmin(c)}
                            style={[styles.smallBtn, { backgroundColor: '#0c2340', justifyContent: 'center' }]}
                          >
                            <Text style={styles.smallBtnText}>Yetkili Yap</Text>
                          </Pressable>
                        </View>
                        <View style={[styles.fieldRow, isWide && { flexDirection: 'row' }, { marginTop: 8 }]}>
                          <TextInput
                            style={[styles.input, { flex: 1 }]}
                            value={editCitizenExpiries[c.ackn] || ''}
                            onChangeText={(val) =>
                              setEditCitizenExpiries((prev) => ({ ...prev, [c.ackn]: val }))
                            }
                            placeholder={`Son geçerlilik (${c.expiryDate})`}
                            placeholderTextColor="#94a3b8"
                          />
                          <Pressable
                            onPress={() => handleUpdateCitizenExpiry(c)}
                            style={[styles.smallBtn, { backgroundColor: '#166534', justifyContent: 'center' }]}
                          >
                            <Text style={styles.smallBtnText}>Tarihi Güncelle</Text>
                          </Pressable>
                        </View>
                      </View>
                    ))
                )}
              </View>
            )}

            {/* Admin Chat Tab */}
            {adminTab === 'chat' && (
              <View style={[styles.card, { gap: 12 }]}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>Yetkili Üyeler Sohbeti</Text>
                    <Text style={styles.listItemSub}>
                      Yalnızca giriş yapmış yetkili üyeler görebilir. 5 saniyede bir otomatik yenilenir.
                    </Text>
                  </View>
                  <Pressable onPress={handleRefreshChat} style={styles.secondaryBtn}>
                    <Text style={styles.secondaryBtnText}>Yenile</Text>
                  </Pressable>
                </View>

                <View style={{ gap: 8, maxHeight: 420 }}>
                  <ScrollView contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
                    {state.adminMessages.length === 0 ? (
                      <Text style={styles.emptyHint}>Henüz yetkili sohbet mesajı yok.</Text>
                    ) : (
                      state.adminMessages.map((m) => {
                        const isMine = m.senderId === currentUser?.id;
                        return (
                          <View
                            key={m.id}
                            style={{
                              alignSelf: isMine ? 'flex-end' : 'flex-start',
                              maxWidth: '88%',
                              backgroundColor: isMine ? '#0c2340' : '#f1f5f9',
                              borderColor: isMine ? '#0c2340' : '#cbd5e1',
                              borderWidth: 1,
                              borderRadius: 10,
                              paddingHorizontal: 12,
                              paddingVertical: 8,
                              gap: 4,
                            }}
                          >
                            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                              <Text
                                style={{
                                  fontSize: 11,
                                  fontWeight: '700',
                                  color: isMine ? '#fbbf24' : '#0c2340',
                                }}
                              >
                                {m.senderName} • {m.senderRole}
                              </Text>
                              {isMine && (
                                <Pressable onPress={() => handleDeleteChatMessage(m.id)} hitSlop={6}>
                                  <Ionicons name="trash-outline" size={14} color="#fca5a5" />
                                </Pressable>
                              )}
                            </View>
                            <Text
                              style={{
                                fontSize: 14,
                                color: isMine ? '#ffffff' : '#0f172a',
                                lineHeight: 20,
                              }}
                            >
                              {m.content}
                            </Text>
                            <Text
                              style={{
                                fontSize: 10,
                                color: isMine ? '#cbd5e1' : '#64748b',
                                alignSelf: 'flex-end',
                              }}
                            >
                              {m.createdAt}
                            </Text>
                          </View>
                        );
                      })
                    )}
                  </ScrollView>
                </View>

                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
                  <TextInput
                    style={[styles.input, { flex: 1, minHeight: 44, maxHeight: 110 }]}
                    value={chatDraft}
                    onChangeText={setChatDraft}
                    placeholder="Yetkililere mesaj yazın..."
                    placeholderTextColor="#94a3b8"
                    multiline
                    onSubmitEditing={handleSendChatMessage}
                  />
                  <Pressable
                    onPress={handleSendChatMessage}
                    disabled={chatSending}
                    style={[styles.inlineBtn, { opacity: chatSending ? 0.6 : 1 }]}
                  >
                    <Text style={styles.primaryBtnText}>Gönder</Text>
                  </Pressable>
                </View>
              </View>
            )}

            {/* Settings / Governance Tab */}
            {adminTab === 'settings' && (
              <View style={{ gap: 16 }}>
                {/* Country Identity & Economy */}
                <View style={[styles.card, styles.formStack]}>
                  <Text style={styles.cardTitle}>Ülke Bilgileri, Başkent ve Para Birimi</Text>
                  <View style={[styles.fieldRow, isWide && { flexDirection: 'row' }]}>
                    <View style={styles.fieldCol}>
                      <Text style={styles.label}>Ülke Adı</Text>
                      <TextInput
                        style={styles.input}
                        value={setCountryName}
                        onChangeText={setSetCountryName}
                      />
                    </View>
                    <View style={styles.fieldCol}>
                      <Text style={styles.label}>Yönetim Şekli</Text>
                      <TextInput
                        style={styles.input}
                        value={setGovType}
                        onChangeText={setSetGovType}
                      />
                    </View>
                  </View>

                  <View style={[styles.fieldRow, isWide && { flexDirection: 'row' }]}>
                    <View style={styles.fieldCol}>
                      <Text style={styles.label}>Başkent</Text>
                      <TextInput
                        style={styles.input}
                        value={setCapital}
                        onChangeText={setSetCapital}
                        placeholder="Başkent adını girin"
                        placeholderTextColor="#94a3b8"
                      />
                    </View>
                    <View style={styles.fieldCol}>
                      <Text style={styles.label}>Para Birimi Adı</Text>
                      <TextInput
                        style={styles.input}
                        value={setCurrencyName}
                        onChangeText={setSetCurrencyName}
                        placeholder="Para birimi adı"
                        placeholderTextColor="#94a3b8"
                      />
                    </View>
                    <View style={styles.fieldCol}>
                      <Text style={styles.label}>Kod</Text>
                      <TextInput
                        style={styles.input}
                        value={setCurrencyCode}
                        onChangeText={setSetCurrencyCode}
                        autoCapitalize="characters"
                        placeholder="KOD"
                        placeholderTextColor="#94a3b8"
                      />
                    </View>
                  </View>

                  <View>
                    <Text style={styles.label}>Resmi Slogan</Text>
                    <TextInput
                      style={styles.input}
                      value={setMotto}
                      onChangeText={setSetMotto}
                      placeholder="Ülke sloganı"
                      placeholderTextColor="#94a3b8"
                    />
                  </View>

                  <View>
                    <Text style={styles.label}>Ana Sayfa Resmi Duyurusu</Text>
                    <TextInput
                      style={[styles.input, styles.textarea]}
                      value={setAnnouncement}
                      onChangeText={setSetAnnouncement}
                      multiline
                      placeholder="Portalda görünecek resmi duyuru..."
                      placeholderTextColor="#94a3b8"
                    />
                  </View>

                  <View style={[styles.fieldRow, { flexDirection: 'row' }]}>
                    <View style={styles.fieldCol}>
                      <Text style={styles.label}>Vergi (%)</Text>
                      <TextInput
                        style={styles.input}
                        value={setTaxRate}
                        onChangeText={setSetTaxRate}
                        keyboardType="numeric"
                      />
                    </View>
                    <View style={styles.fieldCol}>
                      <Text style={styles.label}>Kimlik (Yıl)</Text>
                      <TextInput
                        style={styles.input}
                        value={setValidity}
                        onChangeText={setSetValidity}
                        keyboardType="numeric"
                      />
                    </View>
                  </View>

                  <Pressable onPress={handleSaveSettings} style={styles.primaryBtn}>
                    <Ionicons name="save-outline" size={16} color="#fff" />
                    <Text style={styles.primaryBtnText}>Ülke Ayarlarını Kaydet</Text>
                  </Pressable>
                </View>

                {/* Regions Management */}
                <View style={[styles.card, styles.formStack]}>
                  <Text style={styles.cardTitle}>Bölgeler / Eyaletler Yönetimi</Text>
                  <View style={[styles.fieldRow, isWide && { flexDirection: 'row' }]}>
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      value={newRegionName}
                      onChangeText={setNewRegionName}
                      placeholder="Bölge / eyalet adı"
                      placeholderTextColor="#94a3b8"
                    />
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      value={newRegionCenter}
                      onChangeText={setNewRegionCenter}
                      placeholder="Merkez şehir (isteğe bağlı)"
                      placeholderTextColor="#94a3b8"
                    />
                    <Pressable onPress={handleAddRegion} style={styles.inlineBtn}>
                      <Text style={styles.primaryBtnText}>Ekle</Text>
                    </Pressable>
                  </View>
                  {state.regions.map((r) => (
                    <View key={r.id} style={styles.listItemCol}>
                      {editingRegionId === r.id ? (
                        <View style={{ gap: 8 }}>
                          <View style={[styles.fieldRow, isWide && { flexDirection: 'row' }]}>
                            <TextInput
                              style={[styles.input, { flex: 1 }]}
                              value={editRegionName}
                              onChangeText={setEditRegionName}
                              placeholder="Bölge / eyalet adı"
                              placeholderTextColor="#94a3b8"
                            />
                            <TextInput
                              style={[styles.input, { flex: 1 }]}
                              value={editRegionCenter}
                              onChangeText={setEditRegionCenter}
                              placeholder="Merkez şehir (isteğe bağlı)"
                              placeholderTextColor="#94a3b8"
                            />
                          </View>
                          <View style={{ flexDirection: 'row', gap: 8 }}>
                            <Pressable onPress={handleUpdateRegion} style={[styles.smallBtn, { backgroundColor: '#166534' }]}>
                              <Text style={styles.smallBtnText}>Kaydet</Text>
                            </Pressable>
                            <Pressable onPress={() => setEditingRegionId(null)} style={styles.secondaryBtn}>
                              <Text style={styles.secondaryBtnText}>İptal</Text>
                            </Pressable>
                          </View>
                        </View>
                      ) : (
                        <View style={styles.rowBetween}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.listItemTitle}>{r.name}</Text>
                            {!!r.center && <Text style={styles.listItemSub}>Merkez: {r.center}</Text>}
                          </View>
                          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                            <Pressable onPress={() => handleStartEditRegion(r)}>
                              <Ionicons name="create-outline" size={18} color="#0c2340" />
                            </Pressable>
                            <Pressable onPress={() => handleDeleteRegion(r.id, r.name)}>
                              <Ionicons name="trash-outline" size={18} color="#b91c1c" />
                            </Pressable>
                          </View>
                        </View>
                      )}
                    </View>
                  ))}
                </View>

                {/* Decrees Management */}
                <View style={[styles.card, styles.formStack]}>
                  <Text style={styles.cardTitle}>Resmi Kararname Yayınla</Text>
                  <TextInput
                    style={styles.input}
                    value={newDecreeTitle}
                    onChangeText={setNewDecreeTitle}
                    placeholder="Kararname başlığı"
                    placeholderTextColor="#94a3b8"
                  />
                  <TextInput
                    style={[styles.input, styles.textarea]}
                    value={newDecreeSummary}
                    onChangeText={setNewDecreeSummary}
                    multiline
                    placeholder="Kararname içeriği..."
                    placeholderTextColor="#94a3b8"
                  />
                  <Pressable
                    onPress={handlePublishDecree}
                    style={[styles.primaryBtn, { backgroundColor: '#166534' }]}
                  >
                    <Ionicons name="document-text-outline" size={16} color="#fff" />
                    <Text style={styles.primaryBtnText}>Kararname Yayınla</Text>
                  </Pressable>
                  {state.decrees.map((d) => (
                    <View key={d.id} style={styles.listItem}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.listItemTitle}>
                          {d.id} • {d.title}
                        </Text>
                        <Text style={styles.listItemSub}>{d.date}</Text>
                      </View>
                      <Pressable onPress={() => handleDeleteDecree(d.id)}>
                        <Ionicons name="trash-outline" size={18} color="#b91c1c" />
                      </Pressable>
                    </View>
                  ))}
                </View>

                {/* Additional Admin Accounts */}
                <View style={[styles.card, styles.formStack]}>
                  <Text style={styles.cardTitle}>Yetkili Hesaplar</Text>
                  <View style={[styles.fieldRow, isWide && { flexDirection: 'row' }]}>
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      value={newAdminName}
                      onChangeText={setNewAdminName}
                      placeholder="Ad Soyad"
                      placeholderTextColor="#94a3b8"
                    />
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      value={newAdminAckn}
                      onChangeText={setNewAdminAckn}
                      autoCapitalize="characters"
                      placeholder="eyaletKodu|numara"
                      placeholderTextColor="#94a3b8"
                    />
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      value={newAdminSerial}
                      onChangeText={setNewAdminSerial}
                      autoCapitalize="characters"
                      placeholder="Seri No"
                      placeholderTextColor="#94a3b8"
                    />
                  </View>
                  <View style={[styles.fieldRow, isWide && { flexDirection: 'row' }]}>
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      value={newAdminRole}
                      onChangeText={setNewAdminRole}
                      placeholder="Rol / görev unvanı"
                      placeholderTextColor="#94a3b8"
                    />
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      value={newAdminPass}
                      onChangeText={setNewAdminPass}
                      secureTextEntry
                      placeholder="Şifre (min. 4)"
                      placeholderTextColor="#94a3b8"
                    />
                    <Pressable onPress={handleAddAdmin} style={styles.inlineBtn}>
                      <Text style={styles.primaryBtnText}>Hesap Ekle</Text>
                    </Pressable>
                  </View>
                  {state.admins.map((a) => (
                    <View key={a.id} style={styles.listItemCol}>
                      <View>
                        <Text style={styles.listItemTitle}>{a.displayName}</Text>
                        <Text style={styles.listItemSub}>
                          {a.ackn ? `${a.ackn} • ` : ''}{a.roleTitle}
                        </Text>
                      </View>
                      {state.admins.length > 1 && (
                        <View style={[styles.fieldRow, isWide && { flexDirection: 'row' }, { marginTop: 6 }]}>
                          <TextInput
                            style={[styles.input, { flex: 1 }]}
                            value={convertAdminAckns[a.id] || ''}
                            onChangeText={(val) =>
                              setConvertAdminAckns((prev) => ({ ...prev, [a.id]: val }))
                            }
                            autoCapitalize="characters"
                            placeholder="eyaletKodu|numara"
                            placeholderTextColor="#94a3b8"
                          />
                          <TextInput
                            style={[styles.input, { flex: 1 }]}
                            value={convertAdminSerials[a.id] || ''}
                            onChangeText={(val) =>
                              setConvertAdminSerials((prev) => ({ ...prev, [a.id]: val }))
                            }
                            autoCapitalize="characters"
                            placeholder="Seri No"
                            placeholderTextColor="#94a3b8"
                          />
                          <Pressable
                            onPress={() => handleConvertAdminToCitizen(a)}
                            style={[styles.smallBtn, { backgroundColor: '#b45309', justifyContent: 'center' }]}
                          >
                            <Text style={styles.smallBtnText}>Vatandaşa Çevir</Text>
                          </Pressable>
                        </View>
                      )}
                    </View>
                  ))}
                  <Pressable
                    onPress={handleDeleteAllAdmins}
                    style={[styles.primaryBtn, { backgroundColor: '#b91c1c', marginTop: 6 }]}
                  >
                    <Ionicons name="trash-outline" size={16} color="#fff" />
                    <Text style={styles.primaryBtnText}>Tüm Yetkili Hesapları Sil</Text>
                  </Pressable>
                </View>

                {/* Admin Password Change */}
                <View style={[styles.card, styles.formStack]}>
                  <Text style={styles.cardTitle}>Şifremi Değiştir</Text>
                  <TextInput
                    style={styles.input}
                    value={adminCurrentPass}
                    onChangeText={setAdminCurrentPass}
                    secureTextEntry
                    placeholder="Mevcut parolanız"
                    placeholderTextColor="#94a3b8"
                  />
                  <TextInput
                    style={styles.input}
                    value={adminNewPass}
                    onChangeText={setAdminNewPass}
                    secureTextEntry
                    placeholder="Yeni parolanız (en az 4 karakter)"
                    placeholderTextColor="#94a3b8"
                  />
                  <Pressable onPress={handleChangeAdminPassword} style={styles.primaryBtn}>
                    <Ionicons name="key-outline" size={16} color="#fff" />
                    <Text style={styles.primaryBtnText}>Parolamı Güncelle</Text>
                  </Pressable>
                </View>
              </View>
            )}
          </View>
        )}
      </ScrollView>

      {/* Generic Modal */}
      <Modal
        visible={!!modalContent}
        transparent
        animationType="fade"
        onRequestClose={() => setModalContent(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{modalContent?.title}</Text>
              <Pressable onPress={() => setModalContent(null)}>
                <Ionicons name="close" size={20} color="#475569" />
              </Pressable>
            </View>
            <View style={{ padding: 18 }}>{modalContent?.body}</View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#f1f5f9',
  },
  loadingScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f1f5f9',
  },
  containerWide: {
    width: '100%',
    maxWidth: 1120,
    alignSelf: 'center',
  },
  header: {
    backgroundColor: '#0c2340',
    paddingTop: Platform.OS === 'android' ? 10 : 6,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.12)',
  },
  headerInner: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  brandBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  brandIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
  },
  brandSubtitle: {
    color: '#cbd5e1',
    fontSize: 11,
    marginTop: 1,
  },
  adminHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ffffff',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  adminHeaderBtnActive: {
    backgroundColor: '#fef3c7',
  },
  adminHeaderBtnText: {
    color: '#0c2340',
    fontSize: 12,
    fontWeight: '700',
  },
  navRow: {
    paddingHorizontal: 16,
    paddingBottom: 10,
    gap: 8,
    flexDirection: 'row',
  },
  navPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 99,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  navPillActive: {
    backgroundColor: '#b91c1c',
  },
  navPillText: {
    color: '#e2e8f0',
    fontSize: 12,
    fontWeight: '600',
  },
  navPillTextActive: {
    color: '#ffffff',
  },
  toast: {
    marginHorizontal: 16,
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  toastText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  mainScroll: {
    flex: 1,
  },
  mainContent: {
    padding: 16,
    paddingBottom: 40,
  },
  heroCard: {
    backgroundColor: '#0c2340',
    borderRadius: 18,
    padding: 22,
    gap: 10,
  },
  heroTag: {
    color: '#fde68a',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  heroTitle: {
    color: '#ffffff',
    fontSize: 28,
    fontWeight: '800',
  },
  heroDesc: {
    color: '#cbd5e1',
    fontSize: 13,
    lineHeight: 20,
    maxWidth: 720,
  },
  statsGrid: {
    marginTop: 8,
    gap: 10,
  },
  statBox: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 12,
    padding: 12,
  },
  statNumber: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '800',
  },
  statLabel: {
    color: '#cbd5e1',
    fontSize: 11,
    marginTop: 2,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  cardTitle: {
    color: '#0f172a',
    fontSize: 15,
    fontWeight: '700',
  },
  pageHeading: {
    color: '#0f172a',
    fontSize: 20,
    fontWeight: '800',
  },
  pageSub: {
    color: '#64748b',
    fontSize: 12,
    marginTop: 3,
  },
  bodyText: {
    color: '#334155',
    fontSize: 13,
    lineHeight: 19,
  },
  bodyTextSmall: {
    color: '#475569',
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  emptyHint: {
    color: '#94a3b8',
    fontSize: 12,
    marginTop: 8,
    fontStyle: 'italic',
  },
  gridRow: {
    gap: 12,
  },
  gridRowWide: {
    flexDirection: 'row',
  },
  serviceCard: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 6,
  },
  serviceIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  serviceTitle: {
    color: '#0f172a',
    fontSize: 15,
    fontWeight: '700',
  },
  serviceDesc: {
    color: '#64748b',
    fontSize: 12,
    lineHeight: 17,
  },
  formStack: {
    gap: 12,
    marginTop: 14,
  },
  fieldRow: {
    gap: 10,
  },
  fieldCol: {
    flex: 1,
  },
  label: {
    color: '#334155',
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 5,
  },
  input: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: '#0f172a',
  },
  textarea: {
    minHeight: 78,
    textAlignVertical: 'top',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 99,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  chipActive: {
    backgroundColor: '#0c2340',
    borderColor: '#0c2340',
  },
  chipActiveCrimson: {
    backgroundColor: '#b91c1c',
    borderColor: '#b91c1c',
  },
  chipText: {
    color: '#334155',
    fontSize: 12,
    fontWeight: '600',
  },
  chipTextActive: {
    color: '#ffffff',
  },
  primaryBtn: {
    backgroundColor: '#0c2340',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  inlineBtn: {
    backgroundColor: '#0c2340',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  secondaryBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
  },
  secondaryBtnText: {
    color: '#334155',
    fontSize: 12,
    fontWeight: '600',
  },
  smallBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  smallBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  sectionMiniTitle: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 10,
  },
  listItemCol: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 4,
  },
  listItemTitle: {
    color: '#0f172a',
    fontSize: 13,
    fontWeight: '700',
  },
  listItemSub: {
    color: '#64748b',
    fontSize: 11,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  pillInfo: {
    backgroundColor: '#e2e8f0',
    color: '#0c2340',
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
  },
  codeTag: {
    color: '#0c2340',
    backgroundColor: '#e0e7ff',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    fontSize: 11,
    fontWeight: '700',
  },
  codeTitle: {
    color: '#0c2340',
    fontSize: 18,
    fontWeight: '800',
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 99,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  noteBox: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 10,
    borderRadius: 10,
    color: '#334155',
    fontSize: 12,
  },
  kpiLabel: {
    color: '#64748b',
    fontSize: 12,
    fontWeight: '600',
  },
  kpiValue: {
    color: '#0f172a',
    fontSize: 24,
    fontWeight: '800',
    marginTop: 6,
  },
  bold: {
    fontWeight: '700',
    color: '#0f172a',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: '#ffffff',
    borderRadius: 18,
    overflow: 'hidden',
  },
  modalHeader: {
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    color: '#0f172a',
    fontSize: 15,
    fontWeight: '700',
  },
  modalTextCenter: {
    textAlign: 'center',
    color: '#334155',
    fontSize: 13,
  },
  refBox: {
    width: '100%',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
  },
  refBoxLabel: {
    color: '#64748b',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  refBoxCode: {
    color: '#0c2340',
    fontSize: 20,
    fontWeight: '800',
    marginTop: 2,
  },
  mutedSmall: {
    color: '#64748b',
    fontSize: 11,
    textAlign: 'center',
  },
});
