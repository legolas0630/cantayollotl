import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const supabase = createClient(supabaseUrl ?? '', supabaseAnonKey ?? '', {
  auth: {
    storage: {
      getItem: async (key) => {
        try { return await SecureStore.getItemAsync(key); } catch { return null; }
      },
      setItem: async (key, value) => {
        try { await SecureStore.setItemAsync(key, value); } catch {}
      },
      removeItem: async (key) => {
        try { await SecureStore.deleteItemAsync(key); } catch {}
      },
    },
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

export type Profile = {
  id: string;
  display_name: string | null;
  preferred_locale: 'en' | 'es';
  subscription_tier: 'free' | 'pro';
  subscription_expires_at: string | null;
  current_streak_days: number;
  longest_streak_days: number;
};

export type VocalRange = {
  id: string;
  user_id: string;
  voice_category: string;
  comfort_root_midi: number;
  safe_min_midi: number;
  safe_max_midi: number;
  is_active: boolean;
};

export type Session = {
  id: string;
  user_id: string;
  exercise_id: string;
  score: number | null;
  created_at: string;
};

export type SafetyCheckin = {
  id: string;
  user_id: string;
  checked_in_at: string;
  notes: string | null;
};

const OFFLINE_SESSIONS_KEY = 'offline_sessions';
const OFFLINE_CHECKINS_KEY = 'offline_checkins';

export async function queueOfflineSession(session: Omit<Session, 'id' | 'created_at'>) {
  try {
    const raw = await SecureStore.getItemAsync(OFFLINE_SESSIONS_KEY);
    const queue: unknown[] = raw ? JSON.parse(raw) : [];
    queue.push({ ...session, queued_at: Date.now() });
    await SecureStore.setItemAsync(OFFLINE_SESSIONS_KEY, JSON.stringify(queue));
  } catch {}
}

export async function queueOfflineCheckin(checkin: Omit<SafetyCheckin, 'id' | 'checked_in_at'>) {
  try {
    const raw = await SecureStore.getItemAsync(OFFLINE_CHECKINS_KEY);
    const queue: unknown[] = raw ? JSON.parse(raw) : [];
    queue.push({ ...checkin, queued_at: Date.now() });
    await SecureStore.setItemAsync(OFFLINE_CHECKINS_KEY, JSON.stringify(queue));
  } catch {}
}

export async function flushOfflineQueue() {
  try {
    const sessionsRaw = await SecureStore.getItemAsync(OFFLINE_SESSIONS_KEY);
    const checkinsRaw = await SecureStore.getItemAsync(OFFLINE_CHECKINS_KEY);
    const sessions: unknown[] = sessionsRaw ? JSON.parse(sessionsRaw) : [];
    const checkins: unknown[] = checkinsRaw ? JSON.parse(checkinsRaw) : [];
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    for (const s of sessions) {
      await supabase.from('sessions').insert({ ...(s as any), user_id: user.id });
    }
    for (const c of checkins) {
      await supabase.from('safety_checkins').insert({ ...(c as any), user_id: user.id });
    }
    await SecureStore.deleteItemAsync(OFFLINE_SESSIONS_KEY);
    await SecureStore.deleteItemAsync(OFFLINE_CHECKINS_KEY);
  } catch {}
}
