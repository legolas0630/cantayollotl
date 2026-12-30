import { toUtcDateKey } from './progressStats.ts';

export const ALLOWED_DAILY_GOALS = [1, 2, 3, 5] as const;
export type DailyGoalTarget = (typeof ALLOWED_DAILY_GOALS)[number];

export interface DailyGoalProgress {
  completedToday: number;
  targetPerDay: number;
  progressPct: number;
  reachedToday: boolean;
  daysMetInLast7: number;
}

export function sanitizeDailyGoal(value: number): DailyGoalTarget {
  if (value === 1 || value === 2 || value === 3 || value === 5) return value;
  return 2;
}

export function evaluateDailyGoal(
  sessionTimestampsIso: ReadonlyArray<string>,
  targetPerDay: number,
  nowDate = new Date()
): DailyGoalProgress {
  const safeTarget = Math.max(1, Math.round(targetPerDay));
  const countsByDay = new Map<string, number>();

  for (const iso of sessionTimestampsIso) {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) continue;
    const key = toUtcDateKey(parsed);
    countsByDay.set(key, (countsByDay.get(key) ?? 0) + 1);
  }

  const todayKey = toUtcDateKey(nowDate);
  const completedToday = countsByDay.get(todayKey) ?? 0;
  const progressPct = Math.min(100, Math.round((completedToday / safeTarget) * 100));

  let daysMetInLast7 = 0;
  for (let offset = -6; offset <= 0; offset++) {
    const d = new Date(
      Date.UTC(
        nowDate.getUTCFullYear(),
        nowDate.getUTCMonth(),
        nowDate.getUTCDate() + offset
      )
    );
    const key = toUtcDateKey(d);
    if ((countsByDay.get(key) ?? 0) >= safeTarget) {
      daysMetInLast7 += 1;
    }
  }

  return {
    completedToday,
    targetPerDay: safeTarget,
    progressPct,
    reachedToday: completedToday >= safeTarget,
    daysMetInLast7,
  };
}
