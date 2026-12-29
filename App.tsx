import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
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
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createEmptyState } from './src/storage';

const REMEMBER_KEY = 'ealp_remember_login';
import {
  dbAddRegion,
  dbApproveCitizenship,
  dbApproveRenewal,
  dbConvertAdminToCitizen,
  dbCreateAdmin,
  dbCreateNotification,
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
  dbSubmitSiteFeedback,
  dbTestConnection,
  dbUpdateAdminMinistry,
  dbUpdateAdminPassword,
  dbUpdateCitizenshipStage,
  dbUpdateSiteFeedback,
  dbDeleteAdminMessage,
  dbLoadAdminMessages,
  dbLoadNotifications,
  dbSendAdminMessage,
  dbUpdateRegion,
} from './src/db';
import { ensurePhoneNotificationPermission, sendLocalPhoneNotification } from './src/notify';
import { APK_DOWNLOAD_URL, downloadAndInstallAndroidApk, UpdateStage } from './src/updater';
import {
  AdminAccount,
  AdminMessage,
  AdminTab,
  AppNotification,
  AppState,
  AppView,
  Citizen,
  CitizenshipApp,
  RenewalRequest,
  RequestStatus,
  SiteFeedback,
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
const UPDATE_URL = APK_DOWNLOAD_URL;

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

const MINISTRY_PRESETS = ['Teknoloji Bakanlığı', 'Dışişleri Bakanlığı', 'Cumhurbaşkanlığı'];

function parseMinistries(raw?: string): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const key = trimmed.toLocaleLowerCase('tr-TR');
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

function hasMinistry(raw: string | undefined, target: string): boolean {
  const key = target.trim().toLocaleLowerCase('tr-TR');
  return parseMinistries(raw).some((m) => m.toLocaleLowerCase('tr-TR') === key);
}

function toggleMinistry(raw: string, target: string): string {
  const list = parseMinistries(raw);
  const key = target.trim().toLocaleLowerCase('tr-TR');
  const exists = list.some((m) => m.toLocaleLowerCase('tr-TR') === key);
  const next = exists
    ? list.filter((m) => m.toLocaleLowerCase('tr-TR') !== key)
    : [...list, target.trim()];
  return next.join(', ');
}

function CountryFlag({ width = 38, borderColor = 'rgba(255,255,255,0.28)' }: { width?: number; borderColor?: string }) {
  const height = Math.round(width * (559 / 788));
  const stripeHeight = height / 3;
  const crescentSize = Math.max(6, Math.round(stripeHeight * 0.68));
  const innerSize = Math.round(crescentSize * 0.84);
  const innerOffset = Math.max(2, Math.round(crescentSize * 0.28));
  return (
    <View
      accessibilityLabel="Ülke Bayrağı"
      style={{
        width,
        height,
        borderRadius: Math.max(4, Math.round(height * 0.14)),
        overflow: 'hidden',
        borderWidth: 1,
        borderColor,
        backgroundColor: '#5555FF',
      }}
    >
      <View style={{ flex: 1, backgroundColor: '#5555FF' }} />
      <View style={{ flex: 1, backgroundColor: '#E1AD01', alignItems: 'center', justifyContent: 'center' }}>
        <View
          style={{
            width: crescentSize,
            height: crescentSize,
            borderRadius: crescentSize / 2,
            backgroundColor: '#00FFFF',
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              position: 'absolute',
              width: innerSize,
              height: innerSize,
              borderRadius: innerSize / 2,
              backgroundColor: '#E1AD01',
              left: innerOffset,
              top: (crescentSize - innerSize) / 2,
            }}
          />
        </View>
      </View>
      <View style={{ flex: 1, backgroundColor: '#5555FF' }} />
    </View>
  );
}

function TechMinistryLogo({ size = 40 }: { size?: number }) {
  const stroke = Math.max(2, Math.round(size * 0.085));
  const innerStroke = Math.max(1.5, Math.round(size * 0.07));
  const ellipseBorder = Math.max(2.5, Math.round(innerStroke * 1.75));
  return (
    <View
      accessibilityLabel="Teknoloji Bakanlığı Logosu"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        overflow: 'hidden',
        backgroundColor: '#555FFF',
      }}
    >
      <View style={{ flex: 1, backgroundColor: '#555FFF' }} />
      <View
        style={{
          flex: 1,
          backgroundColor: '#FFC90E',
          borderTopWidth: innerStroke,
          borderBottomWidth: innerStroke,
          borderColor: '#000000',
        }}
      />
      <View style={{ flex: 1, backgroundColor: '#555FFF' }} />
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: (size - innerStroke) / 2,
          width: innerStroke,
          backgroundColor: '#000000',
        }}
      />
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: ellipseBorder,
          borderColor: '#000000',
          backgroundColor: 'transparent',
          transform: [{ scaleX: 0.48 }],
        }}
      />
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          borderRadius: size / 2,
          borderWidth: stroke,
          borderColor: '#000000',
        }}
      />
    </View>
  );
}

export default function App() {
  const { width } = useWindowDimensions();
  const isWide = width >= 860;

  const [state, setState] = useState<AppState>(createEmptyState);
  const [hydrated, setHydrated] = useState(false);
  const [supabaseErrorCode, setSupabaseErrorCode] = useState<string | null>(null);
  const [updateRequiredVersion, setUpdateRequiredVersion] = useState<string | null>(null);
  const [updateStage, setUpdateStage] = useState<UpdateStage>('idle');
  const [updateError, setUpdateError] = useState<string | null>(null);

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
  const [trackResult, setTrackResult] = useState<{
    kind: 'citizenship' | 'renewal' | 'citizen' | 'feedback' | 'none';
    cz?: CitizenshipApp;
    rn?: RenewalRequest;
    ct?: Citizen;
    fb?: SiteFeedback;
    query?: string;
  } | null>(null);

  // Admin Login / First-time Setup
  const [setupRef, setSetupRef] = useState('');
  const [setupAckn, setSetupAckn] = useState('');
  const [setupSerial, setSetupSerial] = useState('');
  const [setupRole, setSetupRole] = useState('');
  const [setupMinistry, setSetupMinistry] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [loginId, setLoginId] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);

  // Teknoloji Bakanligi / Site Geri Bildirimi
  const [citizenSearch, setCitizenSearch] = useState('');
  const [fbSubject, setFbSubject] = useState('');
  const [fbMessage, setFbMessage] = useState('');
  const [fbCommentDrafts, setFbCommentDrafts] = useState<Record<string, string>>({});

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

  // Admin-Only Test Lab
  const [testDbChecking, setTestDbChecking] = useState(false);
  const [testDbHealth, setTestDbHealth] = useState<{ ok: boolean; latencyMs: number; errorCode?: string; appVersion?: string; checkedAt: string } | null>(null);
  const [testIdInput, setTestIdInput] = useState('');
  const [testNotifTarget, setTestNotifTarget] = useState('');
  const [testNotifTitle, setTestNotifTitle] = useState('Alpland Test Bildirimi');
  const [testNotifBody, setTestNotifBody] = useState('Yetkili test laboratuvarından gönderilen doğrulama bildirimi.');
  const [testRememberInfo, setTestRememberInfo] = useState<string | null>(null);
  const [testVerCurrent, setTestVerCurrent] = useState(APP_VERSION);
  const [testVerLatest, setTestVerLatest] = useState(APP_VERSION);
  const [testGeneratedRefs, setTestGeneratedRefs] = useState<{ alp: string; ynl: string } | null>(null);

  // Add Additional Admin
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminAckn, setNewAdminAckn] = useState('');
  const [newAdminSerial, setNewAdminSerial] = useState('');
  const [newAdminRole, setNewAdminRole] = useState('');
  const [newAdminMinistry, setNewAdminMinistry] = useState('');
  const [newAdminPass, setNewAdminPass] = useState('');
  const [promoteCitizenRoles, setPromoteCitizenRoles] = useState<Record<string, string>>({});
  const [promoteCitizenMinistries, setPromoteCitizenMinistries] = useState<Record<string, string>>({});
  const [editAdminMinistries, setEditAdminMinistries] = useState<Record<string, string>>({});
  const [editCitizenExpiries, setEditCitizenExpiries] = useState<Record<string, string>>({});
  const [chatDraft, setChatDraft] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  async function handlePullToRefresh() {
    if (refreshing) return;
    setRefreshing(true);
    try {
      const fresh = await dbLoadAllData();
      setState(fresh);
      syncSettingsDraft(fresh);
      showToast('Veriler güncellendi.', 'success');
    } catch (e: any) {
      showToast(`Yenileme hatası: ${e?.message || e}`, 'error');
    } finally {
      setRefreshing(false);
    }
  }

  async function handleAutoUpdateAndroid() {
    if (Platform.OS !== 'android') return;
    setUpdateError(null);
    setUpdateStage('downloading');
    await downloadAndInstallAndroidApk((stage, detail) => {
      setUpdateStage(stage);
      if (stage === 'error') {
        setUpdateError(detail || 'Güncelleme indirilemedi.');
      }
    });
  }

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
      handleAutoUpdateAndroid();
      return;
    }
    try {
      const all = await dbLoadAllData();
      setState(all);
      syncSettingsDraft(all);
      try {
        const raw = await AsyncStorage.getItem(REMEMBER_KEY);
        if (raw) {
          const saved = JSON.parse(raw) as { kind?: string; id?: string; password?: string };
          if (saved.kind === 'admin' && saved.id && saved.password) {
            const acc = all.admins.find(
              (a) => (a.ackn === saved.id || a.displayName === saved.id) && a.password === saved.password
            );
            if (acc) {
              const matchedCt = acc.ackn ? all.citizens.find((c) => c.ackn === acc.ackn) || null : null;
              setCurrentUser(acc);
              setCurrentCitizen(matchedCt);
              setAdminViewAsCitizen(false);
            } else {
              await AsyncStorage.removeItem(REMEMBER_KEY);
            }
          } else if (saved.kind === 'citizen' && saved.id && saved.password) {
            const ct = all.citizens.find((c) => c.ackn === saved.id && c.password === saved.password);
            if (ct) {
              setCurrentUser(null);
              setCurrentCitizen(ct);
            } else {
              await AsyncStorage.removeItem(REMEMBER_KEY);
            }
          }
        }
      } catch {
        // Sessizce yoksay
      }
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

  // Apply crisp Civic base styles and visible keyboard focus ring on web
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const styleId = 'ealp-civic-styles';
    if (document.getElementById(styleId)) return;
    const styleEl = document.createElement('style');
    styleEl.id = styleId;
    styleEl.textContent =
      'body { background-color: #F9FAFB; font-family: "Public Sans", "Segoe UI", system-ui, -apple-system, sans-serif; color: #111827; -webkit-font-smoothing: antialiased; } input:focus, textarea:focus, button:focus-visible { outline: 2px solid #1D4ED8; outline-offset: 2px; }';
    document.head.appendChild(styleEl);
  }, []);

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
    if (!czFirstName.trim() || !czLastName.trim() || !czStatement.trim()) {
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
      email: '',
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

    const ct = state.citizens.find((c) => c.ackn === q);
    if (ct) {
      setTrackResult({ kind: 'citizen', ct, query: q });
      if (currentUser || currentCitizen) {
        dbLoadNotifications([ct.ackn]).then(setTrackNotifications).catch(() => {});
      }
      return;
    }

    const fb = state.siteFeedbacks.find((f) => f.ref.toUpperCase() === q);
    if (fb) {
      setTrackResult({ kind: 'feedback', fb, query: q });
      const keys = currentUser || currentCitizen ? [fb.ref, fb.senderAckn || ''] : [fb.ref];
      dbLoadNotifications(keys).then(setTrackNotifications).catch(() => {});
      return;
    }

    setTrackResult({ kind: 'none', query: q });
  }

  function handleSubmitSiteFeedback() {
    if (!currentUser && !currentCitizen) {
      showToast('Geri bildirim göndermek için lütfen önce giriş yapın.', 'error');
      return;
    }
    const subject = fbSubject.trim();
    const message = fbMessage.trim();
    if (!subject || !message) {
      showToast('Lütfen konu ve geri bildirim mesajı girin.', 'error');
      return;
    }
    const ref = generateRef('GBD');
    const now = nowStamp();
    const fb: SiteFeedback = {
      ref,
      senderAckn: currentCitizen?.ackn || currentUser?.ackn || '',
      senderName: currentCitizen?.fullName || currentUser?.displayName || 'Vatandaş',
      subject,
      message,
      status: 'pending',
      adminComment: '',
      createdAt: now,
      updatedAt: now,
    };
    setState((prev) => ({
      ...prev,
      siteFeedbacks: [fb, ...prev.siteFeedbacks],
      auditLog: appendAudit(prev, fb.senderName, `${ref} site geri bildirimi oluşturuldu (Teknoloji Bakanlığı).`),
    }));
    setFbSubject('');
    setFbMessage('');
    dbSubmitSiteFeedback(fb).catch((e: any) =>
      showToast(`Supabase kayıt hatası: ${e?.message || e}`, 'error')
    );
    dbCreateNotification(
      ref,
      'Site Geri Bildirimi Alındı',
      `${ref} takip kodlu "${subject}" geri bildiriminiz Teknoloji Bakanlığı'na iletildi.`
    ).catch(() => {});
    if (fb.senderAckn) {
      dbCreateNotification(
        fb.senderAckn,
        'Site Geri Bildirimi Alındı',
        `${ref} takip kodlu geri bildiriminiz Teknoloji Bakanlığı'na iletildi.`
      ).catch(() => {});
    }
    setModalContent({
      title: 'Site Geri Bildirimi Alındı',
      body: (
        <View style={{ gap: 10, alignItems: 'center' }}>
          <Text style={[styles.bodyText, { textAlign: 'center' }]}>
            Geri bildiriminiz <Text style={styles.bold}>Teknoloji Bakanlığı</Text>'na iletildi. Takip koduyla durumunu ve yetkili yorumunu sorgulayabilirsiniz.
          </Text>
          <View style={styles.refBox}>
            <Text style={styles.refBoxLabel}>GERİ BİLDİRİM TAKİP KODUNUZ</Text>
            <Text style={styles.refBoxCode}>{ref}</Text>
          </View>
        </View>
      ),
    });
    showToast(`Geri bildirim alındı: ${ref}`, 'success');
  }

  function handleUpdateSiteFeedback(fb: SiteFeedback, nextStatus: RequestStatus) {
    if (!currentUser) return;
    const isTech = (currentUser.ministry || '').trim().toLocaleLowerCase('tr-TR') === 'teknoloji bakanlığı';
    if (!isTech) {
      showToast('Bu işlemi yalnızca Teknoloji Bakanlığı yetkilileri yapabilir.', 'error');
      return;
    }
    const comment = (fbCommentDrafts[fb.ref] ?? fb.adminComment).trim();
    const now = nowStamp();
    setState((prev) => ({
      ...prev,
      siteFeedbacks: prev.siteFeedbacks.map((item) =>
        item.ref === fb.ref
          ? { ...item, status: nextStatus, adminComment: comment, updatedAt: now }
          : item
      ),
      auditLog: appendAudit(
        prev,
        currentUser.displayName,
        `${fb.ref} geri bildirimi güncellendi (${nextStatus}).`
      ),
    }));
    dbUpdateSiteFeedback(fb.ref, nextStatus, comment, currentUser.displayName).catch((e: any) =>
      showToast(`Supabase güncelleme hatası: ${e?.message || e}`, 'error')
    );
    const statusLabel =
      nextStatus === 'approved' ? 'Onaylandı / Çözüldü' : nextStatus === 'rejected' ? 'Reddedildi' : 'Beklemede';
    const notePart = comment ? ` Yorum: ${comment}` : '';
    dbCreateNotification(
      fb.ref,
      'Geri Bildirim Güncellendi',
      `${fb.ref} geri bildiriminizin durumu: ${statusLabel}.${notePart}`
    ).catch(() => {});
    if (fb.senderAckn) {
      dbCreateNotification(
        fb.senderAckn,
        'Geri Bildirim Güncellendi',
        `${fb.ref} geri bildiriminizin durumu: ${statusLabel}.${notePart}`
      ).catch(() => {});
    }
    showToast(`${fb.ref} güncellendi (${statusLabel}).`, 'success');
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
      ministry: setupMinistry.trim(),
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
    setSetupMinistry('');
    setSetupPassword('');
    showToast('Başvuru onaylandı; yetkili hesap ve vatandaşlık kaydı oluşturuldu.', 'success');
  }

  // Unified Alpland Girişi (yetkili ise Ülke Yönetim Panelini, vatandaş ise Vatandaş Hesabını açar)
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
      if (rememberMe) {
        AsyncStorage.setItem(
          REMEMBER_KEY,
          JSON.stringify({ kind: 'admin', id: idInput, password: passInput })
        ).catch(() => {});
      } else {
        AsyncStorage.removeItem(REMEMBER_KEY).catch(() => {});
      }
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
        if (rememberMe) {
          AsyncStorage.setItem(
            REMEMBER_KEY,
            JSON.stringify({ kind: 'citizen', id: ct.ackn, password: passInput })
          ).catch(() => {});
        } else {
          AsyncStorage.removeItem(REMEMBER_KEY).catch(() => {});
        }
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
      ministry: newAdminMinistry.trim(),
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
      auditLog: appendAudit(
        prev,
        currentUser.displayName,
        `Yeni yetkili hesap eklendi: ${acc.displayName} (${acc.ackn})${acc.ministry ? ` • ${acc.ministry}` : ''}`
      ),
    }));
    setNewAdminName('');
    setNewAdminAckn('');
    setNewAdminSerial('');
    setNewAdminRole('');
    setNewAdminMinistry('');
    setNewAdminPass('');
    dbCreateAdmin(acc, currentUser.displayName, citizen).catch((e: any) => showToast(`Supabase kayıt hatası: ${e?.message || e}`, 'error'));
    showToast(`Yetkili ve vatandaşlık kaydı eklendi: ${acc.displayName}`, 'success');
  }

  // Promote Citizen to Admin with Role & Ministry
  function handlePromoteCitizenToAdmin(citizen: Citizen) {
    if (!currentUser) return;
    const role = (promoteCitizenRoles[citizen.ackn] || '').trim();
    const ministry = (promoteCitizenMinistries[citizen.ackn] || '').trim();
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
      ministry,
      password: citizenPass,
      isSuperAdmin: false,
    };
    setState((prev) => ({
      ...prev,
      admins: [...prev.admins, acc],
      auditLog: appendAudit(
        prev,
        currentUser.displayName,
        `${citizen.fullName} (${citizen.ackn}) "${role}"${ministry ? ` (${ministry})` : ''} rolüyle yetkili yapıldı.`
      ),
    }));
    setPromoteCitizenRoles((prev) => {
      const next = { ...prev };
      delete next[citizen.ackn];
      return next;
    });
    setPromoteCitizenMinistries((prev) => {
      const next = { ...prev };
      delete next[citizen.ackn];
      return next;
    });
    dbPromoteCitizenToAdmin(citizen.ackn, acc, currentUser.displayName).catch((e: any) => showToast(`Supabase hatası: ${e?.message || e}`, 'error'));
    showToast(`${citizen.fullName} yetkili yapıldı (${role}${ministry ? ` • ${ministry}` : ''}).`, 'success');
  }

  function handleUpdateAdminMinistry(admin: AdminAccount) {
    if (!currentUser) return;
    const raw =
      editAdminMinistries[admin.id] !== undefined
        ? editAdminMinistries[admin.id]
        : admin.ministry || '';
    const nextMinistry = raw.trim();
    setState((prev) => ({
      ...prev,
      admins: prev.admins.map((a) =>
        a.id === admin.id ? { ...a, ministry: nextMinistry } : a
      ),
      auditLog: appendAudit(
        prev,
        currentUser.displayName,
        nextMinistry
          ? `${admin.displayName} yetkilisi "${nextMinistry}" bakanlığına atandı.`
          : `${admin.displayName} yetkilisinin bakanlık ataması kaldırıldı.`
      ),
    }));
    if (currentUser.id === admin.id) {
      setCurrentUser((prev) => (prev ? { ...prev, ministry: nextMinistry } : prev));
    }
    dbUpdateAdminMinistry(admin.id, nextMinistry, currentUser.displayName, admin.displayName).catch(
      (e: any) => showToast(`Supabase hatası: ${e?.message || e}`, 'error')
    );
    showToast(
      nextMinistry
        ? `${admin.displayName} → ${nextMinistry} olarak güncellendi.`
        : `${admin.displayName} bakanlık ataması kaldırıldı.`,
      'success'
    );
  }

  // Admin-Only Test Lab Handlers
  async function handleRunHealthCheck() {
    setTestDbChecking(true);
    const start = Date.now();
    try {
      const res = await dbTestConnection();
      const latencyMs = Date.now() - start;
      setTestDbHealth({
        ok: res.ok,
        latencyMs,
        errorCode: res.errorCode,
        appVersion: res.appVersion,
        checkedAt: nowStamp(),
      });
      showToast(res.ok ? `Bağlantı başarılı (${latencyMs} ms).` : `Bağlantı hatası: ${res.errorCode || 'Bilinmiyor'}`, res.ok ? 'success' : 'error');
    } catch (e: any) {
      setTestDbHealth({
        ok: false,
        latencyMs: Date.now() - start,
        errorCode: e?.message || 'Hata',
        checkedAt: nowStamp(),
      });
      showToast('Sağlık kontrolü başarısız.', 'error');
    } finally {
      setTestDbChecking(false);
    }
  }

  async function handleReloadAllFromSupabase() {
    const start = Date.now();
    try {
      const fresh = await dbLoadAllData();
      setState(fresh);
      showToast(`Veriler yenilendi (${Date.now() - start} ms).`, 'success');
    } catch (e: any) {
      showToast(`Yenileme hatası: ${e?.message || e}`, 'error');
    }
  }

  async function handleInspectRememberStorage() {
    try {
      const raw = await AsyncStorage.getItem(REMEMBER_KEY);
      if (!raw) {
        setTestRememberInfo('Kayıtlı oturum bulunmuyor.');
        return;
      }
      const parsed = JSON.parse(raw);
      const masked = {
        ...parsed,
        password: parsed?.password ? '*** (gizli)' : '(boş)',
      };
      setTestRememberInfo(JSON.stringify(masked, null, 2));
    } catch (e: any) {
      setTestRememberInfo(`Okuma hatası: ${e?.message || e}`);
    }
  }

  async function handleClearRememberStorage() {
    try {
      await AsyncStorage.removeItem(REMEMBER_KEY);
      setTestRememberInfo('Kayıtlı Beni Hatırla verisi temizlendi.');
      showToast('Beni Hatırla verisi silindi.', 'info');
    } catch (e: any) {
      showToast(`Temizleme hatası: ${e?.message || e}`, 'error');
    }
  }

  async function handleTestPhoneNotification() {
    const title = testNotifTitle.trim() || 'EAlp Test Bildirimi';
    const body = testNotifBody.trim() || 'Yerel telefon bildirimi testi.';
    try {
      const sent = await sendLocalPhoneNotification(title, body);
      if (sent) {
        showToast(Platform.OS === 'web' ? 'Tarayıcı bildirimi gönderildi.' : 'Yerel telefon bildirimi tetiklendi.', 'success');
      } else {
        showToast(
          Platform.OS === 'web'
            ? 'Tarayıcı bildirim izni verilmedi veya bu tarayıcı desteklemiyor.'
            : 'Bildirim izni verilmedi veya gönderilemedi.',
          'error'
        );
      }
    } catch (e: any) {
      showToast(`Bildirim hatası: ${e?.message || e}`, 'error');
    }
  }

  async function handleTestSupabaseNotification() {
    const target = (testNotifTarget.trim() || currentUser?.ackn || '').trim();
    if (!target) {
      showToast('Hedef kimlik no veya takip kodu girin.', 'error');
      return;
    }
    const title = testNotifTitle.trim() || 'EAlp Test Bildirimi';
    const body = testNotifBody.trim() || 'Supabase bildirim hattı testi.';
    try {
      await dbCreateNotification(target, title, body);
      showToast(`Supabase bildirimi gönderildi (${target}).`, 'success');
    } catch (e: any) {
      showToast(`Supabase bildirim hatası: ${e?.message || e}`, 'error');
    }
  }

  function handleGenerateTestRefs() {
    setTestGeneratedRefs({
      alp: generateRef('ALP'),
      ynl: generateRef('YNL'),
    });
    showToast('Örnek takip kodları üretildi.', 'info');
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
        ? { bg: '#ECFDF5', text: '#059669', border: '#A7F3D0', label: 'Onaylandı' }
        : status === 'rejected'
        ? { bg: '#FEF2F2', text: '#DC2626', border: '#FECACA', label: 'Reddedildi' }
        : { bg: '#FFFBEB', text: '#D97706', border: '#FDE68A', label: 'Beklemede' };
    return (
      <View
        style={[
          styles.statusBadge,
          { backgroundColor: cfg.bg, borderWidth: 1, borderColor: cfg.border },
        ]}
      >
        <Text style={[styles.statusBadgeText, { color: cfg.text }]}>{cfg.label}</Text>
      </View>
    );
  }

  if (!hydrated) {
    return (
      <SafeAreaView style={styles.loadingScreen}>
        <ActivityIndicator size="large" color="#1D4ED8" />
        <Text style={{ marginTop: 14, color: '#111827', fontWeight: '600', fontSize: 14 }}>
          Alpland yükleniyor...
        </Text>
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
          <Ionicons name="arrow-up-circle-outline" size={44} color="#1D4ED8" />
          <Text
            style={{
              fontSize: 16,
              fontWeight: '700',
              color: '#111827',
              textAlign: 'center',
              lineHeight: 24,
            }}
          >
            {updateStage === 'downloading'
              ? 'Yeni sürüm indiriliyor...'
              : updateStage === 'installing'
              ? 'Kurulum ekranı açılıyor...'
              : 'Yeni bir Alpland sürümü mevcut. Güncelleme otomatik indirilip kuruluma hazırlanıyor.'}
          </Text>
          <View
            style={{
              backgroundColor: '#EFF6FF',
              borderColor: '#BFDBFE',
              borderWidth: 1,
              borderRadius: 10,
              paddingHorizontal: 14,
              paddingVertical: 8,
            }}
          >
            <Text style={{ color: '#1E3A8A', fontWeight: '700', fontSize: 13, fontFamily: MONO_FONT }}>
              Mevcut: v{APP_VERSION} • Güncel: v{updateRequiredVersion}
            </Text>
          </View>
          {(updateStage === 'downloading' || updateStage === 'installing') && (
            <ActivityIndicator size="small" color="#1D4ED8" />
          )}
          {updateError && (
            <Text style={{ color: '#DC2626', fontSize: 13, textAlign: 'center' }}>
              {updateError}
            </Text>
          )}
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
            <Pressable
              onPress={handleAutoUpdateAndroid}
              disabled={updateStage === 'downloading'}
              style={styles.primaryBtn}
            >
              <Ionicons name="download-outline" size={16} color="#fff" />
              <Text style={styles.primaryBtnText}>
                {updateStage === 'downloading' ? 'İndiriliyor...' : 'Otomatik İndir ve Kur'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => Linking.openURL(UPDATE_URL)}
              style={styles.secondaryBtn}
            >
              <Ionicons name="open-outline" size={16} color="#1D4ED8" />
              <Text style={styles.secondaryBtnText}>Tarayıcıda İndir</Text>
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
              <CountryFlag width={38} />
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
            <Ionicons name="shield-checkmark" size={14} color="#0c2340" />
            <Text style={styles.adminHeaderBtnText}>
              {currentUser
                ? 'Yönetim Paneli'
                : currentCitizen
                ? currentCitizen.fullName
                : 'Alpland Girişi'}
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
            ...(currentUser || currentCitizen
              ? [{ id: 'renewal', label: 'Kimlik Yenileme', icon: 'card-outline' }]
              : []),
            { id: 'admin', label: 'Alpland Girişi', icon: 'log-in-outline' },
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
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handlePullToRefresh}
            colors={['#1D4ED8']}
            tintColor="#1D4ED8"
          />
        }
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
                  ...(currentUser || currentCitizen
                    ? [
                        { id: 'renewal' as AppView, label: 'Kimlik Yenileme', desc: 'Yeni seri no ile kimlik yenileme talebi' },
                        { id: 'tech_ministry' as AppView, label: 'Teknoloji Bakanlığı', desc: 'Site Geri Bildirimi ve bakanlık hizmetleri' },
                        { id: 'foreign_ministry' as AppView, label: 'Dışişleri Bakanlığı', desc: 'Dışişleri bakanlık hizmetleri' },
                        { id: 'presidency' as AppView, label: 'Cumhurbaşkanlığı', desc: 'Cumhurbaşkanlığı hizmetleri ve duyuruları' },
                      ]
                    : []),
                  { id: 'admin' as AppView, label: 'Alpland Girişi', desc: 'Vatandaş ve yetkili hesap girişi' },
                ].filter((s) => {
                  const hay = `${s.label} ${s.desc}`.toLocaleLowerCase('tr-TR');
                  const needle = q.toLocaleLowerCase('tr-TR');
                  return (
                    hay.includes(needle) ||
                    (s.id === 'foreign_ministry' && 'disisleri bakanligi'.includes(needle)) ||
                    (s.id === 'presidency' &&
                      ('cumhurbaskanligi'.includes(needle) || 'cumhurbaskani'.includes(needle) || 'cumhurbaşkanı'.includes(needle)))
                  );
                });
                const decreeHits = state.decrees.filter(
                  (d) => d.title.toLowerCase().includes(q) || d.summary.toLowerCase().includes(q)
                );
                const regionHits = state.regions.filter(
                  (r) => r.name.toLowerCase().includes(q) || r.center.toLowerCase().includes(q)
                );
                const total = services.length + decreeHits.length + regionHits.length;
                return (
                  <View style={{ gap: 8 }}>
                    {services.map((s) => {
                      const isMinistry =
                        s.id === 'tech_ministry' || s.id === 'foreign_ministry' || s.id === 'presidency';
                      return (
                        <Pressable
                          key={s.id}
                          onPress={() => setView(s.id)}
                          style={[
                            styles.listItemCol,
                            isMinistry
                              ? { flexDirection: 'row', alignItems: 'center', gap: 10 }
                              : { gap: 2 },
                          ]}
                        >
                          {s.id === 'tech_ministry' && <TechMinistryLogo size={28} />}
                          {s.id === 'foreign_ministry' && (
                            <View
                              style={{
                                width: 28,
                                height: 28,
                                borderRadius: 14,
                                backgroundColor: '#EFF6FF',
                                borderWidth: 1,
                                borderColor: '#BFDBFE',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <Ionicons name="globe-outline" size={16} color="#1D4ED8" />
                            </View>
                          )}
                          {s.id === 'presidency' && (
                            <View
                              style={{
                                width: 28,
                                height: 28,
                                borderRadius: 14,
                                backgroundColor: '#FEF3C7',
                                borderWidth: 1,
                                borderColor: '#FDE68A',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <Ionicons name="business-outline" size={16} color="#92400E" />
                            </View>
                          )}
                          <View style={{ flex: isMinistry ? 1 : undefined, gap: 2 }}>
                            <Text style={[styles.listItemTitle, { fontSize: 13 }]}>{s.label}</Text>
                            <Text style={styles.bodyTextSmall}>{s.desc}</Text>
                          </View>
                        </Pressable>
                      );
                    })}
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
                <Text style={[styles.serviceTitle, { color: '#fff' }]}>Alpland Girişi</Text>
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
                    <Text style={styles.cardTitle}>Alpland Android Uygulaması (v{APP_VERSION})</Text>
                    <Text style={styles.listItemSub}>
                      Resmi Android APK dosyasını indirip cihazınıza doğrudan kurabilirsiniz.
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
                  <Text style={styles.primaryBtnText}>APK İndir (v{APP_VERSION})</Text>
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

              <View>
                <Text style={styles.label}>Meslek</Text>
                <TextInput
                  style={styles.input}
                  value={czProfession}
                  onChangeText={setCzProfession}
                  placeholder="Mesleğiniz"
                  placeholderTextColor="#94a3b8"
                />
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

            {trackResult?.kind === 'feedback' && trackResult.fb && (
              <View style={[styles.card, { gap: 12 }]}>
                <View style={styles.rowBetween}>
                  <Text style={styles.codeTitle}>{trackResult.fb.ref}</Text>
                  {renderStatusBadge(trackResult.fb.status)}
                </View>
                <Text style={styles.listItemTitle}>{trackResult.fb.subject}</Text>
                <Text style={styles.bodyText}>{trackResult.fb.message}</Text>
                <Text style={styles.listItemSub}>
                  Teknoloji Bakanlığı • Site Geri Bildirimi • {trackResult.fb.createdAt}
                </Text>
                <View style={[styles.listItemCol, { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE', gap: 4 }]}>
                  <Text style={[styles.listItemTitle, { color: '#1E3A8A', fontSize: 13 }]}>
                    Yetkili Yorumu
                  </Text>
                  <Text style={styles.bodyTextSmall}>
                    {trackResult.fb.adminComment
                      ? trackResult.fb.adminComment
                      : 'Henüz yetkili yorumu eklenmedi.'}
                  </Text>
                </View>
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

        {/* ==================== TEKNOLOJİ BAKANLIĞI ==================== */}
        {view === 'tech_ministry' && (
          <View style={{ gap: 16 }}>
            <View style={[styles.card, { gap: 12 }]}>
              <View style={styles.rowBetween}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
                  <TechMinistryLogo size={44} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.pageHeading}>Teknoloji Bakanlığı</Text>
                    <Text style={styles.pageSub}>
                      Bakanlık hizmetleri ve dijital geri bildirim işlemleri
                    </Text>
                  </View>
                </View>
                <Pressable onPress={() => setView('home')} style={styles.secondaryBtn}>
                  <Text style={styles.secondaryBtnText}>Ana Sayfa</Text>
                </Pressable>
              </View>
              {!currentUser && !currentCitizen ? (
                <View style={styles.noteBox}>
                  <Text style={{ fontSize: 13, lineHeight: 19, color: '#1E3A8A' }}>
                    Teknoloji Bakanlığı hizmetlerini kullanmak için lütfen önce Alpland Girişi yapın.
                  </Text>
                </View>
              ) : (
                <View style={styles.formStack}>
                  <View style={styles.listItemCol}>
                    <Text style={styles.listItemTitle}>Site Geri Bildirimi</Text>
                    <Text style={styles.bodyTextSmall}>
                      Öneri, hata bildirimi veya iyileştirme taleplerinizi buradan Teknoloji Bakanlığı'na iletebilirsiniz. Size verilen takip koduyla durumu ve yetkili yorumunu Başvuru Sorgulama bölümünden takip edebilirsiniz.
                    </Text>
                  </View>
                  <View>
                    <Text style={styles.label}>Konu *</Text>
                    <TextInput
                      style={styles.input}
                      value={fbSubject}
                      onChangeText={setFbSubject}
                      placeholder="Örn: Tasarım önerisi, giriş hatası"
                      placeholderTextColor="#94a3b8"
                    />
                  </View>
                  <View>
                    <Text style={styles.label}>Geri Bildirim Mesajı *</Text>
                    <TextInput
                      style={[styles.input, { minHeight: 110, textAlignVertical: 'top' }]}
                      value={fbMessage}
                      onChangeText={setFbMessage}
                      multiline
                      placeholder="Detaylı geri bildiriminizi yazın..."
                      placeholderTextColor="#94a3b8"
                    />
                  </View>
                  <Pressable onPress={handleSubmitSiteFeedback} style={styles.primaryBtn}>
                    <Ionicons name="paper-plane-outline" size={16} color="#fff" />
                    <Text style={styles.primaryBtnText}>Geri Bildirimi Gönder</Text>
                  </Pressable>
                </View>
              )}
            </View>
          </View>
        )}

        {/* ==================== DIŞİŞLERİ BAKANLIĞI ==================== */}
        {view === 'foreign_ministry' && (
          <View style={{ gap: 16 }}>
            <View style={[styles.card, { gap: 12 }]}>
              <View style={styles.rowBetween}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
                  <View
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 22,
                      backgroundColor: '#EFF6FF',
                      borderWidth: 1,
                      borderColor: '#BFDBFE',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name="globe-outline" size={24} color="#1D4ED8" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.pageHeading}>Dışişleri Bakanlığı</Text>
                    <Text style={styles.pageSub}>
                      Dışişleri bakanlık hizmetleri ve duyuruları
                    </Text>
                  </View>
                </View>
                <Pressable onPress={() => setView('home')} style={styles.secondaryBtn}>
                  <Text style={styles.secondaryBtnText}>Ana Sayfa</Text>
                </Pressable>
              </View>
              {!currentUser && !currentCitizen ? (
                <View style={styles.noteBox}>
                  <Text style={{ fontSize: 13, lineHeight: 19, color: '#1E3A8A' }}>
                    Dışişleri Bakanlığı hizmetlerini kullanmak için lütfen önce Alpland Girişi yapın.
                  </Text>
                </View>
              ) : (
                <View style={styles.listItemCol}>
                  <Text style={styles.listItemTitle}>Bakanlık Hizmetleri</Text>
                  <Text style={styles.bodyTextSmall}>
                    Bu bakanlık için henüz aktif bir çevrimiçi hizmet tanımlanmadı.
                  </Text>
                </View>
              )}
            </View>
          </View>
        )}

        {/* ==================== CUMHURBAŞKANLIĞI ==================== */}
        {view === 'presidency' && (
          <View style={{ gap: 16 }}>
            <View style={[styles.card, { gap: 12 }]}>
              <View style={styles.rowBetween}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
                  <View
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 22,
                      backgroundColor: '#FEF3C7',
                      borderWidth: 1,
                      borderColor: '#FDE68A',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name="business-outline" size={24} color="#92400E" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.pageHeading}>Cumhurbaşkanlığı</Text>
                    <Text style={styles.pageSub}>
                      Cumhurbaşkanlığı hizmetleri ve duyuruları
                    </Text>
                  </View>
                </View>
                <Pressable onPress={() => setView('home')} style={styles.secondaryBtn}>
                  <Text style={styles.secondaryBtnText}>Ana Sayfa</Text>
                </Pressable>
              </View>
              {!currentUser && !currentCitizen ? (
                <View style={styles.noteBox}>
                  <Text style={{ fontSize: 13, lineHeight: 19, color: '#1E3A8A' }}>
                    Cumhurbaşkanlığı hizmetlerini kullanmak için lütfen önce Alpland Girişi yapın.
                  </Text>
                </View>
              ) : (
                <View style={styles.listItemCol}>
                  <Text style={styles.listItemTitle}>Kurum Hizmetleri</Text>
                  <Text style={styles.bodyTextSmall}>
                    Bu kurum için henüz aktif bir çevrimiçi hizmet tanımlanmadı.
                  </Text>
                </View>
              )}
            </View>
          </View>
        )}

        {/* ==================== ALPLAND GİRİŞİ / HESAP ==================== */}
        {view === 'admin' && currentCitizen && (!currentUser || adminViewAsCitizen) && (
          <View style={[styles.card, { gap: 14 }]}>
            <View style={styles.rowBetween}>
              <View>
                <Text style={styles.pageHeading}>Alpland Vatandaş Hesabı</Text>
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
                    AsyncStorage.removeItem(REMEMBER_KEY).catch(() => {});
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
            <View style={[styles.listItemCol, { gap: 8 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="search-outline" size={18} color="#0c2340" />
                <Text style={styles.listItemTitle}>Kurum ve Hizmet Ara</Text>
              </View>
              <TextInput
                style={styles.input}
                value={citizenSearch}
                onChangeText={setCitizenSearch}
                placeholder="Örn: Teknoloji Bakanlığı, Dışişleri, Cumhurbaşkanlığı..."
                placeholderTextColor="#94a3b8"
              />
              {(() => {
                const q = citizenSearch.trim().toLocaleLowerCase('tr-TR');
                if (!q) return null;
                const techMatch =
                  'teknoloji bakanlığı'.includes(q) ||
                  'teknoloji'.includes(q) ||
                  'bakanlık'.includes(q) ||
                  'site geri bildirimi'.includes(q) ||
                  'geri bildirim'.includes(q);
                const foreignMatch =
                  'dışişleri bakanlığı'.includes(q) ||
                  'dışişleri'.includes(q) ||
                  'disisleri bakanligi'.includes(q) ||
                  'disisleri'.includes(q) ||
                  'bakanlık'.includes(q);
                const presidencyMatch =
                  'cumhurbaşkanlığı'.includes(q) ||
                  'cumhurbaşkanı'.includes(q) ||
                  'cumhurbaskanligi'.includes(q) ||
                  'cumhurbaskani'.includes(q) ||
                  'kurum'.includes(q);
                if (!techMatch && !foreignMatch && !presidencyMatch) {
                  return <Text style={styles.bodyTextSmall}>Eşleşen kurum veya hizmet bulunamadı.</Text>;
                }
                return (
                  <View style={{ gap: 8 }}>
                    {presidencyMatch && (
                      <Pressable
                        onPress={() => setView('presidency')}
                        style={[
                          styles.listItemCol,
                          {
                            flexDirection: 'row',
                            alignItems: 'center',
                            backgroundColor: '#FFFBEB',
                            borderColor: '#FDE68A',
                            gap: 10,
                          },
                        ]}
                      >
                        <View
                          style={{
                            width: 32,
                            height: 32,
                            borderRadius: 16,
                            backgroundColor: '#FFFFFF',
                            borderWidth: 1,
                            borderColor: '#FDE68A',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Ionicons name="business-outline" size={18} color="#92400E" />
                        </View>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={[styles.listItemTitle, { color: '#92400E' }]}>Cumhurbaşkanlığı</Text>
                          <Text style={styles.bodyTextSmall}>Cumhurbaşkanlığı hizmetleri ve duyuruları</Text>
                        </View>
                      </Pressable>
                    )}
                    {techMatch && (
                      <Pressable
                        onPress={() => setView('tech_ministry')}
                        style={[
                          styles.listItemCol,
                          {
                            flexDirection: 'row',
                            alignItems: 'center',
                            backgroundColor: '#EFF6FF',
                            borderColor: '#BFDBFE',
                            gap: 10,
                          },
                        ]}
                      >
                        <TechMinistryLogo size={32} />
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={[styles.listItemTitle, { color: '#1D4ED8' }]}>Teknoloji Bakanlığı</Text>
                          <Text style={styles.bodyTextSmall}>Hizmetler: Site Geri Bildirimi</Text>
                        </View>
                      </Pressable>
                    )}
                    {foreignMatch && (
                      <Pressable
                        onPress={() => setView('foreign_ministry')}
                        style={[
                          styles.listItemCol,
                          {
                            flexDirection: 'row',
                            alignItems: 'center',
                            backgroundColor: '#EFF6FF',
                            borderColor: '#BFDBFE',
                            gap: 10,
                          },
                        ]}
                      >
                        <View
                          style={{
                            width: 32,
                            height: 32,
                            borderRadius: 16,
                            backgroundColor: '#FFFFFF',
                            borderWidth: 1,
                            borderColor: '#BFDBFE',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Ionicons name="globe-outline" size={18} color="#1D4ED8" />
                        </View>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={[styles.listItemTitle, { color: '#1D4ED8' }]}>Dışişleri Bakanlığı</Text>
                          <Text style={styles.bodyTextSmall}>Dışişleri bakanlık hizmetleri</Text>
                        </View>
                      </Pressable>
                    )}
                  </View>
                );
              })()}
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
                  <CountryFlag width={68} borderColor="rgba(15,23,42,0.14)" />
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
                <View style={{ gap: 6 }}>
                  <Text style={styles.label}>Bağlı Olduğu Bakanlık (opsiyonel)</Text>
                  <TextInput
                    style={styles.input}
                    value={setupMinistry}
                    onChangeText={setSetupMinistry}
                    placeholder="Örn: Teknoloji Bakanlığı"
                    placeholderTextColor="#94a3b8"
                  />
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    <Pressable
                      onPress={() => setSetupMinistry('Teknoloji Bakanlığı')}
                      style={[styles.chip, setupMinistry.trim() === 'Teknoloji Bakanlığı' && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, setupMinistry.trim() === 'Teknoloji Bakanlığı' && styles.chipTextActive]}>
                        Teknoloji Bakanlığı
                      </Text>
                    </Pressable>
                  </View>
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
                  <Ionicons name="shield-checkmark" size={36} color="#0c2340" />
                  <Text style={[styles.pageHeading, { textAlign: 'center', marginTop: 8 }]}>
                    Alpland Girişi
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
                <Pressable
                  onPress={() => setRememberMe((v) => !v)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 2 }}
                >
                  <Ionicons
                    name={rememberMe ? 'checkbox' : 'square-outline'}
                    size={20}
                    color={rememberMe ? '#0c2340' : '#64748b'}
                  />
                  <Text style={styles.bodyTextSmall}>Beni Hatırla</Text>
                </Pressable>
                <Pressable onPress={handleEAlpLogin} style={styles.primaryBtn}>
                  <Ionicons name="log-in" size={16} color="#fff" />
                  <Text style={styles.primaryBtnText}>Alpland Girişi Yap</Text>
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
                  {currentUser.ministry ? ` • ${currentUser.ministry}` : ''}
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
                  <Text style={[styles.secondaryBtnText, { color: '#0c2340' }]}>Vatandaş Alpland Panelim</Text>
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
                    AsyncStorage.removeItem(REMEMBER_KEY).catch(() => {});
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
                { id: 'ministry', label: 'Bakanlığımın Hizmetleri' },
                { id: 'chat', label: 'Yetkili Sohbet' },
                { id: 'settings', label: 'Ülke Ayarları' },
                { id: 'test', label: 'Test Lab' },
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
                          <TextInput
                            style={[styles.input, { flex: 1 }]}
                            value={promoteCitizenMinistries[c.ackn] || ''}
                            onChangeText={(val) =>
                              setPromoteCitizenMinistries((prev) => ({ ...prev, [c.ackn]: val }))
                            }
                            placeholder="Bakanlık (örn. Teknoloji Bakanlığı)"
                            placeholderTextColor="#94a3b8"
                          />
                          <Pressable
                            onPress={() => handlePromoteCitizenToAdmin(c)}
                            style={[styles.smallBtn, { backgroundColor: '#0c2340', justifyContent: 'center' }]}
                          >
                            <Text style={styles.smallBtnText}>Yetkili Yap</Text>
                          </Pressable>
                        </View>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                          {MINISTRY_PRESETS.map((mName) => {
                            const selected = hasMinistry(promoteCitizenMinistries[c.ackn], mName);
                            return (
                              <Pressable
                                key={mName}
                                onPress={() =>
                                  setPromoteCitizenMinistries((prev) => ({
                                    ...prev,
                                    [c.ackn]: toggleMinistry(prev[c.ackn] || '', mName),
                                  }))
                                }
                                style={[styles.chip, selected && styles.chipActive]}
                              >
                                <Text style={[styles.chipText, selected && styles.chipTextActive]}>
                                  {selected ? `✓ ${mName}` : mName}
                                </Text>
                              </Pressable>
                            );
                          })}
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
                      value={newAdminMinistry}
                      onChangeText={setNewAdminMinistry}
                      placeholder="Bağlı olduğu bakanlıklar (virgülle ayırın)"
                      placeholderTextColor="#94a3b8"
                    />
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {MINISTRY_PRESETS.map((mName) => {
                      const selected = hasMinistry(newAdminMinistry, mName);
                      return (
                        <Pressable
                          key={mName}
                          onPress={() => setNewAdminMinistry((prev) => toggleMinistry(prev, mName))}
                          style={[styles.chip, selected && styles.chipActive]}
                        >
                          <Text style={[styles.chipText, selected && styles.chipTextActive]}>
                            {selected ? `✓ ${mName}` : mName}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <View style={[styles.fieldRow, isWide && { flexDirection: 'row' }]}>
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
                  {state.admins.map((a) => {
                    const draftMinistry =
                      editAdminMinistries[a.id] !== undefined
                        ? editAdminMinistries[a.id]
                        : a.ministry || '';
                    const assignedList = parseMinistries(a.ministry);
                    return (
                    <View key={a.id} style={styles.listItemCol}>
                      <View>
                        <Text style={styles.listItemTitle}>{a.displayName}</Text>
                        <Text style={styles.listItemSub}>
                          {a.ackn ? `${a.ackn} • ` : ''}{a.roleTitle}
                          {assignedList.length > 0 ? ` • ${assignedList.join(', ')}` : ''}
                        </Text>
                      </View>
                      <View style={{ gap: 6, marginTop: 8 }}>
                        <View style={[styles.fieldRow, isWide && { flexDirection: 'row' }]}>
                          <TextInput
                            style={[styles.input, { flex: 1 }]}
                            value={draftMinistry}
                            onChangeText={(val) =>
                              setEditAdminMinistries((prev) => ({ ...prev, [a.id]: val }))
                            }
                            placeholder="Bağlı olduğu bakanlıklar (virgülle ayırın)"
                            placeholderTextColor="#94a3b8"
                          />
                          <Pressable
                            onPress={() => handleUpdateAdminMinistry(a)}
                            style={[styles.smallBtn, { backgroundColor: '#1D4ED8', justifyContent: 'center' }]}
                          >
                            <Text style={styles.smallBtnText}>Kaydet</Text>
                          </Pressable>
                        </View>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                          {MINISTRY_PRESETS.map((mName) => {
                            const selected = hasMinistry(draftMinistry, mName);
                            return (
                              <Pressable
                                key={mName}
                                onPress={() =>
                                  setEditAdminMinistries((prev) => ({
                                    ...prev,
                                    [a.id]: toggleMinistry(
                                      prev[a.id] !== undefined ? prev[a.id] : a.ministry || '',
                                      mName
                                    ),
                                  }))
                                }
                                style={[styles.chip, selected && styles.chipActive]}
                              >
                                <Text style={[styles.chipText, selected && styles.chipTextActive]}>
                                  {selected ? `✓ ${mName}` : mName}
                                </Text>
                              </Pressable>
                            );
                          })}
                          {Boolean(draftMinistry.trim()) && (
                            <Pressable
                              onPress={() =>
                                setEditAdminMinistries((prev) => ({ ...prev, [a.id]: '' }))
                              }
                              style={[styles.chip, { borderColor: '#fecaca', backgroundColor: '#fef2f2' }]}
                            >
                              <Text style={[styles.chipText, { color: '#991b1b' }]}>Tümünü Kaldır</Text>
                            </Pressable>
                          )}
                        </View>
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
                    );
                  })}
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

            {/* Admin-Only Test Lab Tab */}
            {adminTab === 'test' && (
              <View style={{ gap: 16 }}>
                <View style={styles.noteBox}>
                  <Text style={{ fontSize: 13, lineHeight: 19, color: '#1E3A8A' }}>
                    Bu bölüm yalnızca giriş yapmış yetkililer içindir. Canlı veritabanına sahte vatandaş veya sahte başvuru kaydı eklemeden sistem sağlığını, regex doğrulamasını, bildirim hattını, yerel depolamayı ve arayüz bileşenlerini test edebilirsiniz.
                  </Text>
                </View>

                <View style={[styles.card, styles.formStack]}>
                  <Text style={styles.cardTitle}>1. Sistem ve Supabase Sağlık Kontrolü</Text>
                  <View style={[styles.fieldRow, isWide && { flexDirection: 'row' }]}>
                    <View style={[styles.statBox, { flex: 1 }]}>
                      <Text style={styles.statLabel}>Uygulama Sürümü</Text>
                      <Text style={styles.statNumber}>{APP_VERSION}</Text>
                    </View>
                    <View style={[styles.statBox, { flex: 1 }]}>
                      <Text style={styles.statLabel}>Platform</Text>
                      <Text style={styles.statNumber}>{Platform.OS.toUpperCase()}</Text>
                    </View>
                    <View style={[styles.statBox, { flex: 1 }]}>
                      <Text style={styles.statLabel}>Bağlantı Gecikmesi</Text>
                      <Text style={styles.statNumber}>
                        {testDbHealth ? `${testDbHealth.latencyMs} ms` : '—'}
                      </Text>
                    </View>
                  </View>
                  {testDbHealth && (
                    <View style={styles.listItem}>
                      <Text style={styles.listItemTitle}>
                        Durum: {testDbHealth.ok ? 'Bağlı' : `Hata (${testDbHealth.errorCode || 'Bilinmiyor'})`}
                      </Text>
                      <Text style={styles.listItemSub}>
                        Sunucu sürümü: {testDbHealth.appVersion || 'Tanımlı değil'} • Son kontrol: {testDbHealth.checkedAt}
                      </Text>
                    </View>
                  )}
                  <View style={[styles.fieldRow, isWide && { flexDirection: 'row' }]}>
                    <Pressable
                      onPress={handleRunHealthCheck}
                      disabled={testDbChecking}
                      style={[styles.primaryBtn, { flex: 1 }]}
                    >
                      <Ionicons name="pulse-outline" size={16} color="#fff" />
                      <Text style={styles.primaryBtnText}>
                        {testDbChecking ? 'Kontrol Ediliyor...' : 'Sağlık Kontrolünü Çalıştır'}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={handleReloadAllFromSupabase}
                      style={[styles.secondaryBtn, { flex: 1, justifyContent: 'center' }]}
                    >
                      <Ionicons name="refresh-outline" size={16} color="#1D4ED8" />
                      <Text style={styles.secondaryBtnText}>Verileri Yeniden Yükle</Text>
                    </Pressable>
                  </View>
                </View>

                <View style={[styles.card, styles.formStack]}>
                  <Text style={styles.cardTitle}>2. Canlı Tablo ve Kayıt Özeti</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                    {[
                      { label: 'Vatandaş', value: state.citizens.length },
                      { label: 'Vatandaşlık Başv.', value: state.citizenshipApps.length },
                      { label: 'Bekleyen Vat.', value: pendingCzCount },
                      { label: 'Kimlik Yenileme', value: state.renewalRequests.length },
                      { label: 'Yetkili', value: state.admins.length },
                      { label: 'Eyalet', value: state.regions.length },
                      { label: 'Kararname', value: state.decrees.length },
                      { label: 'Denetim Kaydı', value: state.auditLog.length },
                    ].map((kpi) => (
                      <View key={kpi.label} style={[styles.statBox, { minWidth: 120, flexGrow: 1 }]}>
                        <Text style={styles.statLabel}>{kpi.label}</Text>
                        <Text style={styles.statNumber}>{kpi.value}</Text>
                      </View>
                    ))}
                  </View>
                </View>

                <View style={[styles.card, styles.formStack]}>
                  <Text style={styles.cardTitle}>3. Kimlik No ve Format Doğrulayıcı</Text>
                  <Text style={styles.pageSub}>
                    Kural: eyaletKodu(harf)|kimlikNumarası(rakam)
                  </Text>
                  <TextInput
                    style={styles.input}
                    value={testIdInput}
                    onChangeText={setTestIdInput}
                    autoCapitalize="characters"
                    placeholder="Örn: ALP|1001"
                    placeholderTextColor="#94a3b8"
                  />
                  {testIdInput.trim().length > 0 && (() => {
                    const trimmed = testIdInput.trim();
                    const matches = ID_NUMBER_REGEX.test(trimmed);
                    const inCitizens = state.citizens.some((c) => c.ackn === trimmed);
                    const inAdmins = state.admins.some((a) => a.ackn === trimmed);
                    return (
                      <View style={styles.listItem}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 1, backgroundColor: matches ? '#ECFDF5' : '#FEF2F2', borderColor: matches ? '#A7F3D0' : '#FECACA' }}>
                            <Text style={{ fontSize: 12, fontWeight: '700', color: matches ? '#059669' : '#DC2626' }}>
                              {matches ? 'Format Geçerli' : 'Format Geçersiz'}
                            </Text>
                          </View>
                          <Text style={styles.codeTag}>{trimmed}</Text>
                        </View>
                        <Text style={styles.listItemSub}>
                          Vatandaş kütüğünde: {inCitizens ? 'Kayıtlı' : 'Yok'} • Yetkili listesinde: {inAdmins ? 'Kayıtlı' : 'Yok'}
                        </Text>
                      </View>
                    );
                  })()}
                </View>

                <View style={[styles.card, styles.formStack]}>
                  <Text style={styles.cardTitle}>4. Bildirim ve Toast Test Merkezi</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    <Pressable
                      onPress={() => showToast('Bilgi toast testi başarılı.', 'info')}
                      style={styles.secondaryBtn}
                    >
                      <Text style={styles.secondaryBtnText}>Toast: Bilgi</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => showToast('Başarı toast testi başarılı.', 'success')}
                      style={[styles.secondaryBtn, { borderColor: '#A7F3D0', backgroundColor: '#ECFDF5' }]}
                    >
                      <Text style={[styles.secondaryBtnText, { color: '#059669' }]}>Toast: Başarı</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => showToast('Hata toast testi başarılı.', 'error')}
                      style={[styles.secondaryBtn, { borderColor: '#FECACA', backgroundColor: '#FEF2F2' }]}
                    >
                      <Text style={[styles.secondaryBtnText, { color: '#DC2626' }]}>Toast: Hata</Text>
                    </Pressable>
                  </View>
                  <TextInput
                    style={styles.input}
                    value={testNotifTarget}
                    onChangeText={setTestNotifTarget}
                    autoCapitalize="characters"
                    placeholder={`Hedef kimlik no / takip kodu (boşsa: ${currentUser.ackn || 'kendi kodunuz'})`}
                    placeholderTextColor="#94a3b8"
                  />
                  <TextInput
                    style={styles.input}
                    value={testNotifTitle}
                    onChangeText={setTestNotifTitle}
                    placeholder="Bildirim başlığı"
                    placeholderTextColor="#94a3b8"
                  />
                  <TextInput
                    style={styles.input}
                    value={testNotifBody}
                    onChangeText={setTestNotifBody}
                    placeholder="Bildirim içeriği"
                    placeholderTextColor="#94a3b8"
                  />
                  <View style={[styles.fieldRow, isWide && { flexDirection: 'row' }]}>
                    <Pressable onPress={handleTestPhoneNotification} style={[styles.secondaryBtn, { flex: 1, justifyContent: 'center' }]}>
                      <Ionicons name="notifications-outline" size={16} color="#1D4ED8" />
                      <Text style={styles.secondaryBtnText}>Telefon Bildirimi Test Et</Text>
                    </Pressable>
                    <Pressable onPress={handleTestSupabaseNotification} style={[styles.primaryBtn, { flex: 1 }]}>
                      <Ionicons name="paper-plane-outline" size={16} color="#fff" />
                      <Text style={styles.primaryBtnText}>Supabase Bildirimi Gönder</Text>
                    </Pressable>
                  </View>
                </View>

                <View style={[styles.card, styles.formStack]}>
                  <Text style={styles.cardTitle}>5. Beni Hatırla (AsyncStorage) Denetimi</Text>
                  <View style={[styles.fieldRow, isWide && { flexDirection: 'row' }]}>
                    <Pressable onPress={handleInspectRememberStorage} style={[styles.secondaryBtn, { flex: 1, justifyContent: 'center' }]}>
                      <Ionicons name="search-outline" size={16} color="#1D4ED8" />
                      <Text style={styles.secondaryBtnText}>Kaydı Oku</Text>
                    </Pressable>
                    <Pressable
                      onPress={handleClearRememberStorage}
                      style={[styles.secondaryBtn, { flex: 1, justifyContent: 'center', borderColor: '#FECACA', backgroundColor: '#FEF2F2' }]}
                    >
                      <Ionicons name="trash-outline" size={16} color="#DC2626" />
                      <Text style={[styles.secondaryBtnText, { color: '#DC2626' }]}>Kaydı Temizle</Text>
                    </Pressable>
                  </View>
                  {testRememberInfo && (
                    <View style={styles.refBox}>
                      <Text style={[styles.listItemSub, { fontFamily: MONO_FONT }]}>{testRememberInfo}</Text>
                    </View>
                  )}
                </View>

                <View style={[styles.card, styles.formStack]}>
                  <Text style={styles.cardTitle}>6. Sürüm Karşılaştırma ve Takip Kodu Üreteci</Text>
                  <View style={[styles.fieldRow, isWide && { flexDirection: 'row' }]}>
                    <View style={styles.fieldCol}>
                      <Text style={styles.label}>Mevcut Sürüm</Text>
                      <TextInput
                        style={styles.input}
                        value={testVerCurrent}
                        onChangeText={setTestVerCurrent}
                        placeholder="1.3.1"
                        placeholderTextColor="#94a3b8"
                      />
                    </View>
                    <View style={styles.fieldCol}>
                      <Text style={styles.label}>Sunucu Sürümü</Text>
                      <TextInput
                        style={styles.input}
                        value={testVerLatest}
                        onChangeText={setTestVerLatest}
                        placeholder="1.3.2"
                        placeholderTextColor="#94a3b8"
                      />
                    </View>
                  </View>
                  {(() => {
                    const outdated = isVersionOlder(testVerCurrent.trim() || '0.0.0', testVerLatest.trim() || '0.0.0');
                    return (
                      <View style={{ alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 1, backgroundColor: outdated ? '#FFFBEB' : '#ECFDF5', borderColor: outdated ? '#FDE68A' : '#A7F3D0' }}>
                        <Text style={{ fontSize: 12, fontWeight: '700', color: outdated ? '#D97706' : '#059669' }}>
                          {outdated ? 'Güncelleme Gerekli (Uyarı Çıkar)' : 'Güncel (Uyarı Çıkmaz)'}
                        </Text>
                      </View>
                    );
                  })()}
                  <Pressable onPress={handleGenerateTestRefs} style={[styles.secondaryBtn, { alignSelf: 'flex-start' }]}>
                    <Ionicons name="barcode-outline" size={16} color="#1D4ED8" />
                    <Text style={styles.secondaryBtnText}>Örnek Takip Kodları Üret</Text>
                  </Pressable>
                  {testGeneratedRefs && (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                      <Text style={styles.codeTag}>Vatandaşlık: {testGeneratedRefs.alp}</Text>
                      <Text style={styles.codeTag}>Yenileme: {testGeneratedRefs.ynl}</Text>
                    </View>
                  )}
                </View>

                <View style={[styles.card, styles.formStack]}>
                  <Text style={styles.cardTitle}>7. Bayrak ve Durum Rozeti Önizleme</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
                    {[24, 38, 68, 96].map((w) => (
                      <View key={w} style={{ alignItems: 'center', gap: 4 }}>
                        <CountryFlag width={w} borderColor="rgba(15,23,42,0.14)" />
                        <Text style={styles.statLabel}>{w}px</Text>
                      </View>
                    ))}
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                    {renderStatusBadge('approved')}
                    {renderStatusBadge('pending')}
                    {renderStatusBadge('rejected')}
                  </View>
                </View>
              </View>
            )}

            {/* Bakanlığımın Hizmetleri Tab */}
            {adminTab === 'ministry' && (() => {
              const ministryList = parseMinistries(currentUser.ministry);
              const normalizedList = ministryList.map((m) => m.toLocaleLowerCase('tr-TR'));
              const isTechAdmin = normalizedList.some((m) => m === 'teknoloji bakanlığı');
              const isForeignAdmin = normalizedList.some(
                (m) => m === 'dışişleri bakanlığı' || m === 'disisleri bakanligi' || m === 'dışişleri'
              );
              const isPresidencyAdmin = normalizedList.some(
                (m) =>
                  m === 'cumhurbaşkanlığı' ||
                  m === 'cumhurbaskanligi' ||
                  m === 'cumhurbaşkanı' ||
                  m === 'cumhurbaskani'
              );
              return (
                <View style={{ gap: 16 }}>
                  <View style={styles.noteBox}>
                    <Text style={{ fontSize: 13, lineHeight: 19, color: '#1E3A8A' }}>
                      Bağlı Olduğunuz Kurumlar: {ministryList.length > 0 ? ministryList.join(', ') : 'Atanmamış'}.{' '}
                      {isTechAdmin
                        ? 'Site Geri Bildirimi kayıtlarını görüntüleyebilir, yanıt/yorum ekleyebilir ve durumlarını güncelleyebilirsiniz.'
                        : isForeignAdmin || isPresidencyAdmin
                        ? 'Bağlı olduğunuz kurumlar için çevrimiçi hizmet tanımlandığında burada görüntülenecektir.'
                        : 'Site Geri Bildirimi kayıtları yalnızca Teknoloji Bakanlığı\'na bağlı yetkililere gösterilir.'}
                    </Text>
                  </View>

                  {isPresidencyAdmin && (
                    <View style={[styles.card, { gap: 12 }]}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <View
                          style={{
                            width: 32,
                            height: 32,
                            borderRadius: 16,
                            backgroundColor: '#FEF3C7',
                            borderWidth: 1,
                            borderColor: '#FDE68A',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Ionicons name="business-outline" size={18} color="#92400E" />
                        </View>
                        <Text style={[styles.cardTitle, { flex: 1 }]}>
                          Cumhurbaşkanlığı — Kurum Hizmetleri
                        </Text>
                      </View>
                      <Text style={styles.emptyHint}>
                        Bu kurum için henüz aktif bir çevrimiçi hizmet tanımlanmadı.
                      </Text>
                    </View>
                  )}

                  {isForeignAdmin && (
                    <View style={[styles.card, { gap: 12 }]}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <View
                          style={{
                            width: 32,
                            height: 32,
                            borderRadius: 16,
                            backgroundColor: '#EFF6FF',
                            borderWidth: 1,
                            borderColor: '#BFDBFE',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Ionicons name="globe-outline" size={18} color="#1D4ED8" />
                        </View>
                        <Text style={[styles.cardTitle, { flex: 1 }]}>
                          Dışişleri Bakanlığı — Bakanlık Hizmetleri
                        </Text>
                      </View>
                      <Text style={styles.emptyHint}>
                        Bu bakanlık için henüz aktif bir çevrimiçi hizmet tanımlanmadı.
                      </Text>
                    </View>
                  )}

                  {isTechAdmin && (
                    <View style={[styles.card, { gap: 12 }]}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <TechMinistryLogo size={32} />
                        <Text style={[styles.cardTitle, { flex: 1 }]}>
                          Teknoloji Bakanlığı — Site Geri Bildirimi ({state.siteFeedbacks.length})
                        </Text>
                      </View>
                      {state.siteFeedbacks.length === 0 ? (
                        <Text style={styles.emptyHint}>Henüz site geri bildirimi gönderilmemiş.</Text>
                      ) : (
                        state.siteFeedbacks.map((fb) => (
                          <View key={fb.ref} style={[styles.listItemCol, { gap: 8 }]}>
                            <View style={styles.rowBetween}>
                              <Text style={styles.codeTag}>{fb.ref}</Text>
                              {renderStatusBadge(fb.status)}
                            </View>
                            <Text style={styles.listItemTitle}>{fb.subject}</Text>
                            <Text style={styles.bodyText}>{fb.message}</Text>
                            <Text style={styles.listItemSub}>
                              Gönderen: {fb.senderName}
                              {fb.senderAckn ? ` (${fb.senderAckn})` : ''} • {fb.createdAt}
                            </Text>
                            <TextInput
                              style={[styles.input, { minHeight: 68, textAlignVertical: 'top' }]}
                              value={fbCommentDrafts[fb.ref] ?? fb.adminComment}
                              onChangeText={(val) =>
                                setFbCommentDrafts((prev) => ({ ...prev, [fb.ref]: val }))
                              }
                              multiline
                              placeholder="Yetkili yorumu / yanıtınız..."
                              placeholderTextColor="#94a3b8"
                            />
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                              <Pressable
                                onPress={() => handleUpdateSiteFeedback(fb, 'approved')}
                                style={[styles.smallBtn, { backgroundColor: '#059669' }]}
                              >
                                <Text style={styles.smallBtnText}>Onayla / Yorumu Kaydet</Text>
                              </Pressable>
                              <Pressable
                                onPress={() => handleUpdateSiteFeedback(fb, 'pending')}
                                style={[styles.smallBtn, { backgroundColor: '#D97706' }]}
                              >
                                <Text style={styles.smallBtnText}>Beklemede</Text>
                              </Pressable>
                              <Pressable
                                onPress={() => handleUpdateSiteFeedback(fb, 'rejected')}
                                style={[styles.smallBtn, { backgroundColor: '#DC2626' }]}
                              >
                                <Text style={styles.smallBtnText}>Reddet</Text>
                              </Pressable>
                            </View>
                          </View>
                        ))
                      )}
                    </View>
                  )}
                </View>
              );
            })()}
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

const CIVIC_FONT = Platform.select({
  web: '"Public Sans", "Segoe UI", system-ui, -apple-system, sans-serif',
  default: undefined,
});

const MONO_FONT = Platform.select({
  web: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  android: 'monospace',
  ios: 'Menlo',
  default: undefined,
});

const CARD_SHADOW = Platform.select({
  web: {
    boxShadow: '0 1px 2px rgba(15,23,42,0.04), 0 8px 24px rgba(15,23,42,0.05)',
  } as any,
  default: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
  },
});

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F9FAFB',
  },
  loadingScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F9FAFB',
  },
  containerWide: {
    width: '100%',
    maxWidth: 1120,
    alignSelf: 'center',
  },
  header: {
    backgroundColor: '#0F172A',
    paddingTop: Platform.OS === 'android' ? 12 : 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(148,163,184,0.18)',
  },
  headerInner: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  brandBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  brandIcon: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: {
    color: '#F9FAFB',
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.3,
    fontFamily: CIVIC_FONT,
  },
  brandSubtitle: {
    color: '#CBD5E1',
    fontSize: 12,
    marginTop: 1,
    fontFamily: CIVIC_FONT,
  },
  adminHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  adminHeaderBtnActive: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  adminHeaderBtnText: {
    color: '#0F172A',
    fontSize: 12,
    fontWeight: '700',
    fontFamily: CIVIC_FONT,
  },
  navRow: {
    paddingHorizontal: 18,
    paddingBottom: 12,
    gap: 8,
    flexDirection: 'row',
  },
  navPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  navPillActive: {
    backgroundColor: '#1D4ED8',
    borderColor: '#3B82F6',
  },
  navPillText: {
    color: '#E2E8F0',
    fontSize: 13,
    fontWeight: '600',
    fontFamily: CIVIC_FONT,
  },
  navPillTextActive: {
    color: '#FFFFFF',
  },
  toast: {
    marginHorizontal: 16,
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    ...CARD_SHADOW,
  },
  toastText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
    fontFamily: CIVIC_FONT,
  },
  mainScroll: {
    flex: 1,
  },
  mainContent: {
    padding: 18,
    paddingBottom: 48,
  },
  heroCard: {
    backgroundColor: '#0F172A',
    borderRadius: 20,
    padding: 26,
    gap: 12,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.16)',
    ...CARD_SHADOW,
  },
  heroTag: {
    color: '#93C5FD',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1.0,
    fontFamily: CIVIC_FONT,
  },
  heroTitle: {
    color: '#F9FAFB',
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '800',
    letterSpacing: -0.6,
    fontFamily: CIVIC_FONT,
  },
  heroDesc: {
    color: '#CBD5E1',
    fontSize: 15,
    lineHeight: 23,
    maxWidth: 720,
    fontFamily: CIVIC_FONT,
  },
  statsGrid: {
    marginTop: 10,
    gap: 12,
  },
  statBox: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  statNumber: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '700',
    fontFamily: MONO_FONT,
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    color: '#CBD5E1',
    fontSize: 12,
    marginTop: 3,
    fontFamily: CIVIC_FONT,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    ...CARD_SHADOW,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  cardTitle: {
    color: '#111827',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.2,
    fontFamily: CIVIC_FONT,
  },
  pageHeading: {
    color: '#111827',
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '800',
    letterSpacing: -0.4,
    fontFamily: CIVIC_FONT,
  },
  pageSub: {
    color: '#4B5563',
    fontSize: 14,
    lineHeight: 20,
    marginTop: 4,
    fontFamily: CIVIC_FONT,
  },
  bodyText: {
    color: '#374151',
    fontSize: 14,
    lineHeight: 22,
    fontFamily: CIVIC_FONT,
  },
  bodyTextSmall: {
    color: '#4B5563',
    fontSize: 13,
    lineHeight: 19,
    marginTop: 2,
    fontFamily: CIVIC_FONT,
  },
  emptyHint: {
    color: '#6B7280',
    fontSize: 13,
    marginTop: 8,
    fontStyle: 'italic',
    fontFamily: CIVIC_FONT,
  },
  gridRow: {
    gap: 14,
  },
  gridRowWide: {
    flexDirection: 'row',
  },
  serviceCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    gap: 8,
    ...CARD_SHADOW,
  },
  serviceIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  serviceTitle: {
    color: '#111827',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.2,
    fontFamily: CIVIC_FONT,
  },
  serviceDesc: {
    color: '#4B5563',
    fontSize: 13,
    lineHeight: 19,
    fontFamily: CIVIC_FONT,
  },
  formStack: {
    gap: 14,
    marginTop: 16,
  },
  fieldRow: {
    gap: 12,
  },
  fieldCol: {
    flex: 1,
  },
  label: {
    color: '#111827',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
    fontFamily: CIVIC_FONT,
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: '#111827',
    fontFamily: CIVIC_FONT,
  },
  textarea: {
    minHeight: 88,
    textAlignVertical: 'top',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  chipActive: {
    backgroundColor: '#1D4ED8',
    borderColor: '#1D4ED8',
  },
  chipActiveCrimson: {
    backgroundColor: '#DC2626',
    borderColor: '#DC2626',
  },
  chipText: {
    color: '#374151',
    fontSize: 13,
    fontWeight: '600',
    fontFamily: CIVIC_FONT,
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  primaryBtn: {
    backgroundColor: '#1D4ED8',
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  inlineBtn: {
    backgroundColor: '#1D4ED8',
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    fontFamily: CIVIC_FONT,
  },
  secondaryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  secondaryBtnText: {
    color: '#111827',
    fontSize: 13,
    fontWeight: '600',
    fontFamily: CIVIC_FONT,
  },
  smallBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  smallBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    fontFamily: CIVIC_FONT,
  },
  sectionMiniTitle: {
    color: '#4B5563',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    fontFamily: CIVIC_FONT,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    gap: 12,
  },
  listItemCol: {
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    gap: 6,
  },
  listItemTitle: {
    color: '#111827',
    fontSize: 14,
    fontWeight: '700',
    fontFamily: CIVIC_FONT,
  },
  listItemSub: {
    color: '#4B5563',
    fontSize: 12,
    fontFamily: CIVIC_FONT,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  pillInfo: {
    backgroundColor: '#EFF6FF',
    color: '#1D4ED8',
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    fontFamily: CIVIC_FONT,
  },
  codeTag: {
    color: '#1D4ED8',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    fontSize: 12,
    fontWeight: '700',
    fontFamily: MONO_FONT,
    fontVariant: ['tabular-nums'],
  },
  codeTitle: {
    color: '#1D4ED8',
    fontSize: 20,
    fontWeight: '700',
    fontFamily: MONO_FONT,
    fontVariant: ['tabular-nums'],
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    fontFamily: CIVIC_FONT,
  },
  noteBox: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    padding: 12,
    borderRadius: 12,
    color: '#1E3A8A',
    fontSize: 13,
    lineHeight: 19,
    fontFamily: CIVIC_FONT,
  },
  kpiLabel: {
    color: '#4B5563',
    fontSize: 13,
    fontWeight: '600',
    fontFamily: CIVIC_FONT,
  },
  kpiValue: {
    color: '#111827',
    fontSize: 28,
    fontWeight: '700',
    marginTop: 6,
    fontFamily: MONO_FONT,
    fontVariant: ['tabular-nums'],
  },
  bold: {
    fontWeight: '700',
    color: '#111827',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    ...CARD_SHADOW,
  },
  modalHeader: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    color: '#111827',
    fontSize: 16,
    fontWeight: '700',
    fontFamily: CIVIC_FONT,
  },
  modalTextCenter: {
    textAlign: 'center',
    color: '#374151',
    fontSize: 14,
    lineHeight: 20,
    fontFamily: CIVIC_FONT,
  },
  refBox: {
    width: '100%',
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
  },
  refBoxLabel: {
    color: '#4B5563',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    fontFamily: CIVIC_FONT,
  },
  refBoxCode: {
    color: '#1D4ED8',
    fontSize: 22,
    fontWeight: '700',
    marginTop: 4,
    fontFamily: MONO_FONT,
    fontVariant: ['tabular-nums'],
  },
  mutedSmall: {
    color: '#4B5563',
    fontSize: 12,
    textAlign: 'center',
    fontFamily: CIVIC_FONT,
  },
});
