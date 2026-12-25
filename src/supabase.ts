import 'react-native-url-polyfill/auto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const FALLBACK_SUPABASE_URL = 'https://qbznclsxkaqvsrmlrqir.supabase.co';
const FALLBACK_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_N_O-3TCVzLHKsmShN2jJGQ_gb5VSF80';

function cleanEnvValue(value: string | undefined): string {
  if (!value) return '';
  return value.trim().replace(/^['"]+|['"]+$/g, '').trim();
}

function resolveSupabaseUrl(): string {
  const candidate = cleanEnvValue(process.env.EXPO_PUBLIC_SUPABASE_URL);
  if (/^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(candidate)) {
    return candidate.replace(/\/+$/, '');
  }
  return FALLBACK_SUPABASE_URL;
}

function resolveSupabaseKey(): string {
  return (
    cleanEnvValue(process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY) ||
    cleanEnvValue(process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY) ||
    FALLBACK_SUPABASE_PUBLISHABLE_KEY
  );
}

const supabaseUrl = resolveSupabaseUrl();
const supabaseKey = resolveSupabaseKey();

function buildSupabaseClient(): SupabaseClient | null {
  try {
    if (!supabaseUrl || !supabaseKey) return null;
    return createClient(supabaseUrl, supabaseKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    });
  } catch (err) {
    console.error('[EAlp] Supabase init failed:', err);
    return null;
  }
}

export const supabase = buildSupabaseClient();
export const isSupabaseConfigured = Boolean(supabase);
