import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import {
  enqueueCheckinItem,
  enqueueSessionItem,
  flushOfflineQueues,
  getOfflineQueueCounts,
  sanitizeCheckinForInsert,
  sanitizeSessionForInsert,
  type FlushResult,
  type KeyValueStorage,
  type QueuedCheckinPayload,
  type QueuedSessionPayload,
} from './offlineQueue';
import { sanitizeDailyGoal, type DailyGoalTarget } from './dailyGoal';
import {
  normalizeHydrationState,
  type HydrationState,
} from './hydration';
import type { SessionHistoryRecord } from './progressStats';
import type { VocalRangeHistoryEntry } from './rangeAnalytics';
import type { CheckinRecord } from './vocalSafety';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

const secureKvStorage: KeyValueStorage = {
  getItem: async (key) => {
    try {
      return await SecureStore.getItemAsync(key);
    } catch {
      return null;
    }
  },
  setItem: async (key, value) => {
    try {
      await SecureStore.setItemAsync(key, value);
    } catch {}
  },
  deleteItem: async (key) => {
    try {
      await SecureStore.deleteItemAsync(key);
    } catch {}
  },
};

export const supabase = createClient(
  supabaseUrl ?? 'https://placeholder.supabase.co',
  supabaseAnonKey ?? 'placeholder-anon-key',
  {
    auth: {
      storage: {
        getItem: (key) => secureKvStorage.getItem(key),
        setItem: (key, value) => secureKvStorage.setItem(key, value),
        removeItem: (key) => secureKvStorage.deleteItem(key),
      },
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  }
);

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

const LOCAL_RANGE_KEY = 'local_active_vocal_range';
const LOCAL_RANGE_HISTORY_KEY = 'local_vocal_ranges_history';
const LOCAL_SESSIONS_HISTORY_KEY = 'local_sessions_history';
const LOCAL_CHECKINS_HISTORY_KEY = 'local_checkins_history';
const DAILY_GOAL_KEY = 'daily_goal_target';
const HYDRATION_STATE_KEY = 'daily_hydration_state';
const MAX_LOCAL_HISTORY = 30;

export async function getDailyGoalTarget(): Promise<DailyGoalTarget> {
  const raw = await secureKvStorage.getItem(DAILY_GOAL_KEY);
  const parsed = raw ? Number(raw) : 2;
  return sanitizeDailyGoal(parsed);
}

export async function setDailyGoalTarget(target: DailyGoalTarget): Promise<void> {
  await secureKvStorage.setItem(DAILY_GOAL_KEY, String(sanitizeDailyGoal(target)));
}

export async function getTodayHydration(): Promise<HydrationState> {
  const raw = await secureKvStorage.getItem(HYDRATION_STATE_KEY);
  if (!raw) return normalizeHydrationState(null);
  try {
    return normalizeHydrationState(JSON.parse(raw) as Partial<HydrationState>);
  } catch {
    return normalizeHydrationState(null);
  }
}

export async function saveTodayHydration(state: HydrationState): Promise<void> {
  await secureKvStorage.setItem(
    HYDRATION_STATE_KEY,
    JSON.stringify(normalizeHydrationState(state))
  );
}

async function appendLocalHistory<T>(key: string, entry: T): Promise<void> {
  try {
    const raw = await secureKvStorage.getItem(key);
    const list: T[] = raw ? (JSON.parse(raw) as T[]) : [];
    const next = [entry, ...(Array.isArray(list) ? list : [])].slice(0, MAX_LOCAL_HISTORY);
    await secureKvStorage.setItem(key, JSON.stringify(next));
  } catch {}
}

async function readLocalHistory<T>(key: string): Promise<T[]> {
  try {
    const raw = await secureKvStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export async function saveLocalVocalRange(
  range: Omit<VocalRange, 'id' | 'user_id' | 'is_active'>
): Promise<void> {
  await secureKvStorage.setItem(LOCAL_RANGE_KEY, JSON.stringify(range));
  const existing = await readLocalHistory<VocalRangeHistoryEntry>(LOCAL_RANGE_HISTORY_KEY);
  const deactivated = existing.map((entry) => ({ ...entry, is_active: false }));
  const nextEntry: VocalRangeHistoryEntry = {
    id: `local-range-${Date.now()}`,
    ...range,
    is_active: true,
    created_at: new Date().toISOString(),
  };
  await secureKvStorage.setItem(
    LOCAL_RANGE_HISTORY_KEY,
    JSON.stringify([nextEntry, ...deactivated].slice(0, 20))
  );
}

export async function getLocalVocalRange(): Promise<Omit<
  VocalRange,
  'id' | 'user_id' | 'is_active'
> | null> {
  const raw = await secureKvStorage.getItem(LOCAL_RANGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Omit<VocalRange, 'id' | 'user_id' | 'is_active'>;
  } catch {
    return null;
  }
}

export async function fetchVocalRangeHistory(): Promise<VocalRangeHistoryEntry[]> {
  try {
    if (isSupabaseConfigured) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const { data } = await supabase
          .from('vocal_ranges')
          .select('id, voice_category, comfort_root_midi, safe_min_midi, safe_max_midi, is_active, created_at')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(20);
        if (Array.isArray(data) && data.length > 0) {
          return data.map((row) => ({
            id: String(row.id),
            voice_category: String(row.voice_category),
            comfort_root_midi: Number(row.comfort_root_midi),
            safe_min_midi: Number(row.safe_min_midi),
            safe_max_midi: Number(row.safe_max_midi),
            is_active: Boolean(row.is_active),
            created_at: String(row.created_at),
          }));
        }
      }
    }
  } catch {
    // Fallback to local calibration history
  }

  const localHistory = await readLocalHistory<VocalRangeHistoryEntry>(LOCAL_RANGE_HISTORY_KEY);
  if (localHistory.length > 0) return localHistory;

  const single = await getLocalVocalRange();
  if (!single) return [];
  return [
    {
      id: 'local-range-active',
      ...single,
      is_active: true,
      created_at: new Date().toISOString(),
    },
  ];
}

export async function queueOfflineSession(
  session: Omit<QueuedSessionPayload, 'queued_at'>
): Promise<number> {
  return enqueueSessionItem(secureKvStorage, session);
}

export async function queueOfflineCheckin(
  checkin: Omit<QueuedCheckinPayload, 'queued_at'>
): Promise<number> {
  return enqueueCheckinItem(secureKvStorage, checkin);
}

export async function getPendingOfflineCounts(): Promise<{ sessions: number; checkins: number }> {
  return getOfflineQueueCounts(secureKvStorage);
}

export async function saveSessionWithOfflineFallback(
  session: Omit<QueuedSessionPayload, 'queued_at'>
): Promise<{ synced: boolean }> {
  const createdAt = new Date().toISOString();
  let synced = false;

  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user && isSupabaseConfigured) {
      const payload = sanitizeSessionForInsert(session, user.id);
      const { error } = await supabase.from('sessions').insert(payload);
      if (!error) {
        synced = true;
      }
    }
  } catch {
    // Offline or network failure -> buffer into SecureStore
  }

  if (!synced) {
    await queueOfflineSession(session);
  }

  await appendLocalHistory<SessionHistoryRecord>(LOCAL_SESSIONS_HISTORY_KEY, {
    id: `local-${Date.now()}`,
    exercise_id: session.exercise_id,
    score: session.score,
    created_at: createdAt,
    synced,
  });

  return { synced };
}

export async function saveCheckinWithOfflineFallback(
  checkin: Omit<QueuedCheckinPayload, 'queued_at'>
): Promise<{ synced: boolean }> {
  const checkedInAt = new Date().toISOString();
  const formattedNotes = sanitizeCheckinForInsert(checkin, 'local').notes;
  let synced = false;

  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user && isSupabaseConfigured) {
      const payload = sanitizeCheckinForInsert(checkin, user.id);
      const { error } = await supabase.from('safety_checkins').insert(payload);
      if (!error) {
        synced = true;
      }
    }
  } catch {
    // Offline or network failure -> buffer into SecureStore
  }

  if (!synced) {
    await queueOfflineCheckin(checkin);
  }

  await appendLocalHistory<CheckinRecord>(LOCAL_CHECKINS_HISTORY_KEY, {
    checked_in_at: checkedInAt,
    notes: formattedNotes,
  });

  return { synced };
}

export async function fetchCombinedHistory(): Promise<{
  sessions: SessionHistoryRecord[];
  checkins: CheckinRecord[];
}> {
  const [localSessions, localCheckins] = await Promise.all([
    readLocalHistory<SessionHistoryRecord>(LOCAL_SESSIONS_HISTORY_KEY),
    readLocalHistory<CheckinRecord>(LOCAL_CHECKINS_HISTORY_KEY),
  ]);

  let cloudSessions: SessionHistoryRecord[] = [];
  let cloudCheckins: CheckinRecord[] = [];

  try {
    if (isSupabaseConfigured) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const [{ data: sessRows }, { data: checkinRows }] = await Promise.all([
          supabase
            .from('sessions')
            .select('id, exercise_id, score, created_at')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false })
            .limit(40),
          supabase
            .from('safety_checkins')
            .select('checked_in_at, notes')
            .eq('user_id', user.id)
            .order('checked_in_at', { ascending: false })
            .limit(20),
        ]);

        if (Array.isArray(sessRows)) {
          cloudSessions = sessRows.map((row) => ({
            id: String(row.id),
            exercise_id: String(row.exercise_id),
            score: typeof row.score === 'number' ? row.score : null,
            created_at: String(row.created_at),
            synced: true,
          }));
        }

        if (Array.isArray(checkinRows)) {
          cloudCheckins = checkinRows.map((row) => ({
            checked_in_at: String(row.checked_in_at),
            notes: row.notes != null ? String(row.notes) : null,
          }));
        }
      }
    }
  } catch {
    // Offline fallback uses local history
  }

  // Merge cloud + unsynced local entries (preferring cloud when available)
  const mergedSessions =
    cloudSessions.length > 0
      ? [
          ...localSessions.filter((s) => s.synced === false),
          ...cloudSessions,
        ]
      : localSessions;

  const mergedCheckins =
    cloudCheckins.length > 0 ? cloudCheckins : localCheckins;

  mergedSessions.sort(
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)
  );
  mergedCheckins.sort(
    (a, b) => Date.parse(b.checked_in_at) - Date.parse(a.checked_in_at)
  );

  return {
    sessions: mergedSessions.slice(0, 40),
    checkins: mergedCheckins.slice(0, 20),
  };
}

export async function flushOfflineQueue(): Promise<FlushResult> {
  let userId: string | null = null;
  try {
    if (isSupabaseConfigured) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      userId = user?.id ?? null;
    }
  } catch {
    userId = null;
  }

  return flushOfflineQueues(secureKvStorage, userId, {
    insertSession: async (row) => {
      const { error } = await supabase.from('sessions').insert(row);
      return { error };
    },
    insertCheckin: async (row) => {
      const { error } = await supabase.from('safety_checkins').insert(row);
      return { error };
    },
  });
}
