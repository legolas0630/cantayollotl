export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  deleteItem(key: string): Promise<void>;
}

export interface QueuedSessionPayload {
  user_id?: string;
  exercise_id: string;
  score: number | null;
  scored_frames?: number;
  avg_abs_cents?: number;
  queued_at?: number;
}

export interface QueuedCheckinPayload {
  user_id?: string;
  throat_status?: 'comfortable' | 'dry' | 'strained';
  notes: string | null;
  queued_at?: number;
}

export interface FlushResult {
  flushedSessions: number;
  flushedCheckins: number;
  remainingSessions: number;
  remainingCheckins: number;
}

export const OFFLINE_SESSIONS_KEY = 'offline_sessions';
export const OFFLINE_CHECKINS_KEY = 'offline_checkins';

async function readQueue<T>(storage: KeyValueStorage, key: string): Promise<T[]> {
  try {
    const raw = await storage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

async function writeQueue<T>(storage: KeyValueStorage, key: string, items: T[]): Promise<void> {
  if (items.length === 0) {
    await storage.deleteItem(key);
  } else {
    await storage.setItem(key, JSON.stringify(items));
  }
}

export async function enqueueSessionItem(
  storage: KeyValueStorage,
  session: Omit<QueuedSessionPayload, 'queued_at'>
): Promise<number> {
  const queue = await readQueue<QueuedSessionPayload>(storage, OFFLINE_SESSIONS_KEY);
  queue.push({ ...session, queued_at: Date.now() });
  await writeQueue(storage, OFFLINE_SESSIONS_KEY, queue);
  return queue.length;
}

export async function enqueueCheckinItem(
  storage: KeyValueStorage,
  checkin: Omit<QueuedCheckinPayload, 'queued_at'>
): Promise<number> {
  const queue = await readQueue<QueuedCheckinPayload>(storage, OFFLINE_CHECKINS_KEY);
  queue.push({ ...checkin, queued_at: Date.now() });
  await writeQueue(storage, OFFLINE_CHECKINS_KEY, queue);
  return queue.length;
}

export async function getOfflineQueueCounts(
  storage: KeyValueStorage
): Promise<{ sessions: number; checkins: number }> {
  const [sessions, checkins] = await Promise.all([
    readQueue<QueuedSessionPayload>(storage, OFFLINE_SESSIONS_KEY),
    readQueue<QueuedCheckinPayload>(storage, OFFLINE_CHECKINS_KEY),
  ]);
  return { sessions: sessions.length, checkins: checkins.length };
}

export function sanitizeSessionForInsert(
  item: QueuedSessionPayload,
  userId: string
): { exercise_id: string; score: number | null; user_id: string } {
  return {
    user_id: userId,
    exercise_id: item.exercise_id,
    score: typeof item.score === 'number' && Number.isFinite(item.score) ? item.score : null,
  };
}

export function sanitizeCheckinForInsert(
  item: QueuedCheckinPayload,
  userId: string
): { user_id: string; notes: string | null } {
  const prefix = item.throat_status ? `[${item.throat_status}] ` : '';
  const body = (item.notes ?? '').trim();
  const combined = `${prefix}${body}`.trim();
  return {
    user_id: userId,
    notes: combined.length > 0 ? combined : null,
  };
}

export async function flushOfflineQueues(
  storage: KeyValueStorage,
  userId: string | null,
  inserters: {
    insertSession: (row: {
      user_id: string;
      exercise_id: string;
      score: number | null;
    }) => Promise<{ error: unknown | null }>;
    insertCheckin: (row: {
      user_id: string;
      notes: string | null;
    }) => Promise<{ error: unknown | null }>;
  }
): Promise<FlushResult> {
  const sessions = await readQueue<QueuedSessionPayload>(storage, OFFLINE_SESSIONS_KEY);
  const checkins = await readQueue<QueuedCheckinPayload>(storage, OFFLINE_CHECKINS_KEY);

  if (!userId || (sessions.length === 0 && checkins.length === 0)) {
    return {
      flushedSessions: 0,
      flushedCheckins: 0,
      remainingSessions: sessions.length,
      remainingCheckins: checkins.length,
    };
  }

  const remainingSessions: QueuedSessionPayload[] = [];
  let flushedSessions = 0;

  for (const item of sessions) {
    try {
      const { error } = await inserters.insertSession(sanitizeSessionForInsert(item, userId));
      if (error) {
        remainingSessions.push(item);
      } else {
        flushedSessions += 1;
      }
    } catch {
      remainingSessions.push(item);
    }
  }

  const remainingCheckins: QueuedCheckinPayload[] = [];
  let flushedCheckins = 0;

  for (const item of checkins) {
    try {
      const { error } = await inserters.insertCheckin(sanitizeCheckinForInsert(item, userId));
      if (error) {
        remainingCheckins.push(item);
      } else {
        flushedCheckins += 1;
      }
    } catch {
      remainingCheckins.push(item);
    }
  }

  await writeQueue(storage, OFFLINE_SESSIONS_KEY, remainingSessions);
  await writeQueue(storage, OFFLINE_CHECKINS_KEY, remainingCheckins);

  return {
    flushedSessions,
    flushedCheckins,
    remainingSessions: remainingSessions.length,
    remainingCheckins: remainingCheckins.length,
  };
}
