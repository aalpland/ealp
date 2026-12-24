import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from './types';

export const STORAGE_KEY = 'alp_ozgur_cumhuriyeti_state_v1';

export function createEmptyState(): AppState {
  return {
    settings: {
      countryName: 'Alp Özgür Cumhuriyeti',
      governmentType: 'Özgür Cumhuriyet',
      capital: '',
      currencyName: '',
      currencyCode: '',
      motto: '',
      announcement: '',
      taxRate: 0,
      citizenshipFee: 0,
      idValidityYears: 10,
      budget: 0,
    },
    regions: [],
    admins: [],
    citizens: [],
    citizenshipApps: [],
    renewalRequests: [],
    decrees: [],
    auditLog: [],
  };
}

export async function loadAppState(): Promise<AppState> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyState();
    const parsed = JSON.parse(raw) as Partial<AppState>;
    const empty = createEmptyState();
    return {
      settings: { ...empty.settings, ...(parsed.settings || {}) },
      regions: Array.isArray(parsed.regions) ? parsed.regions : [],
      admins: Array.isArray(parsed.admins) ? parsed.admins : [],
      citizens: Array.isArray(parsed.citizens) ? parsed.citizens : [],
      citizenshipApps: Array.isArray(parsed.citizenshipApps) ? parsed.citizenshipApps : [],
      renewalRequests: Array.isArray(parsed.renewalRequests) ? parsed.renewalRequests : [],
      decrees: Array.isArray(parsed.decrees) ? parsed.decrees : [],
      auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : [],
    };
  } catch {
    return createEmptyState();
  }
}

export async function saveAppState(state: AppState): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage write errors
  }
}
