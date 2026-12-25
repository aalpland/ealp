import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';

const FALLBACK_SUPABASE_URL = 'https://qbznclsxkaqvsrmlrqir.supabase.co';
const FALLBACK_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_N_O-3TCVzLHKsmShN2jJGQ_gb5VSF80';

const supabaseUrl = (
  process.env.EXPO_PUBLIC_SUPABASE_URL || FALLBACK_SUPABASE_URL
).trim();
const supabaseKey = (
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
  FALLBACK_SUPABASE_PUBLISHABLE_KEY
).trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    })
  : null;
