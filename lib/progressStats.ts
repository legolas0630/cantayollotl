export interface SessionHistoryRecord {
  id: string;
  exercise_id: string;
  score: number | null;
  created_at: string;
  synced?: boolean;
}

export interface DayBucket {
  dateKey: string;
  dayShort: string;
  count: number;
}

export interface StreakStats {
  currentStreakDays: number;
  longestStreakDays: number;
  practicedToday: boolean;
  last7Days: DayBucket[];
}

export type MasteryLevel = 'new' | 'learning' | 'steady' | 'mastered';

export interface ExerciseMastery {
  exerciseId: string;
  attempts: number;
  bestScore: number | null;
  latestScore: number | null;
  level: MasteryLevel;
}

export interface AggregateSessionStats {
  totalSessions: number;
  averageScore: number | null;
  bestScore: number | null;
  recentScores: Array<{ exerciseId: string; score: number; createdAt: string }>;
}

const DAY_NAMES_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function toUtcDateKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addUtcDays(date: Date, deltaDays: number): Date {
  const next = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  next.setUTCDate(next.getUTCDate() + deltaDays);
  return next;
}

export function computeStreakStats(
  timestampsIso: ReadonlyArray<string>,
  nowDate = new Date()
): StreakStats {
  const countsByDay = new Map<string, number>();

  for (const iso of timestampsIso) {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) continue;
    const key = toUtcDateKey(parsed);
    countsByDay.set(key, (countsByDay.get(key) ?? 0) + 1);
  }

  const todayKey = toUtcDateKey(nowDate);
  const yesterdayKey = toUtcDateKey(addUtcDays(nowDate, -1));
  const practicedToday = countsByDay.has(todayKey);

  // Current streak: count backwards from today (or yesterday if not yet practiced today)
  let currentStreakDays = 0;
  if (practicedToday || countsByDay.has(yesterdayKey)) {
    let cursor = practicedToday ? nowDate : addUtcDays(nowDate, -1);
    while (countsByDay.has(toUtcDateKey(cursor))) {
      currentStreakDays += 1;
      cursor = addUtcDays(cursor, -1);
    }
  }

  // Longest streak across all distinct sorted dates
  const sortedKeys = Array.from(countsByDay.keys()).sort();
  let longestStreakDays = 0;
  let run = 0;
  let prevDayMs: number | null = null;
  const ONE_DAY_MS = 24 * 60 * 60 * 1000;

  for (const key of sortedKeys) {
    const dayMs = Date.parse(`${key}T00:00:00Z`);
    if (prevDayMs !== null && dayMs - prevDayMs === ONE_DAY_MS) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreakDays) longestStreakDays = run;
    prevDayMs = dayMs;
  }

  // Last 7 days (oldest -> today)
  const last7Days: DayBucket[] = [];
  for (let offset = -6; offset <= 0; offset++) {
    const d = addUtcDays(nowDate, offset);
    const dateKey = toUtcDateKey(d);
    last7Days.push({
      dateKey,
      dayShort: DAY_NAMES_SHORT[d.getUTCDay()] ?? 'Day',
      count: countsByDay.get(dateKey) ?? 0,
    });
  }

  return {
    currentStreakDays,
    longestStreakDays,
    practicedToday,
    last7Days,
  };
}

export function computeExerciseMastery(
  sessions: ReadonlyArray<Pick<SessionHistoryRecord, 'exercise_id' | 'score' | 'created_at'>>
): Record<string, ExerciseMastery> {
  const byExercise = new Map<
    string,
    Array<{ score: number | null; createdAtMs: number }>
  >();

  for (const s of sessions) {
    const list = byExercise.get(s.exercise_id) ?? [];
    const ms = Date.parse(s.created_at);
    list.push({ score: s.score, createdAtMs: Number.isFinite(ms) ? ms : 0 });
    byExercise.set(s.exercise_id, list);
  }

  const result: Record<string, ExerciseMastery> = {};
  for (const [exerciseId, list] of byExercise.entries()) {
    list.sort((a, b) => b.createdAtMs - a.createdAtMs);
    const validScores = list
      .map((item) => item.score)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    const bestScore = validScores.length > 0 ? Math.max(...validScores) : null;
    const latestScore = validScores[0] ?? null;

    let level: MasteryLevel = 'learning';
    if (bestScore !== null && bestScore >= 90 && list.length >= 2) {
      level = 'mastered';
    } else if (bestScore !== null && bestScore >= 75) {
      level = 'steady';
    }

    result[exerciseId] = {
      exerciseId,
      attempts: list.length,
      bestScore,
      latestScore,
      level,
    };
  }

  return result;
}

export function aggregateSessionStats(
  sessions: ReadonlyArray<Pick<SessionHistoryRecord, 'exercise_id' | 'score' | 'created_at'>>
): AggregateSessionStats {
  const sorted = [...sessions].sort(
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)
  );
  const scored = sorted.filter(
    (s): s is { exercise_id: string; score: number; created_at: string } =>
      typeof s.score === 'number' && Number.isFinite(s.score)
  );

  const totalSessions = sorted.length;
  const averageScore =
    scored.length > 0
      ? Math.round(scored.reduce((acc, s) => acc + s.score, 0) / scored.length)
      : null;
  const bestScore =
    scored.length > 0 ? Math.max(...scored.map((s) => s.score)) : null;

  const recentScores = scored.slice(0, 8).reverse().map((s) => ({
    exerciseId: s.exercise_id,
    score: s.score,
    createdAt: s.created_at,
  }));

  return {
    totalSessions,
    averageScore,
    bestScore,
    recentScores,
  };
}
