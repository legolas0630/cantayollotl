import { toUtcDateKey } from './progressStats.ts';

export const DAILY_HYDRATION_GOAL = 8;

export interface HydrationState {
  dateKey: string;
  glasses: number;
}

export function createFreshHydrationState(nowDate = new Date()): HydrationState {
  return {
    dateKey: toUtcDateKey(nowDate),
    glasses: 0,
  };
}

/**
 * Ensures hydration count resets automatically when a new calendar day starts.
 */
export function normalizeHydrationState(
  stored: Partial<HydrationState> | null | undefined,
  nowDate = new Date()
): HydrationState {
  const todayKey = toUtcDateKey(nowDate);
  if (!stored || stored.dateKey !== todayKey) {
    return { dateKey: todayKey, glasses: 0 };
  }
  const safeGlasses =
    typeof stored.glasses === 'number' && Number.isFinite(stored.glasses)
      ? Math.max(0, Math.min(16, Math.round(stored.glasses)))
      : 0;
  return { dateKey: todayKey, glasses: safeGlasses };
}

export function adjustHydrationGlasses(
  current: HydrationState,
  delta: number,
  nowDate = new Date()
): HydrationState {
  const normalized = normalizeHydrationState(current, nowDate);
  return {
    dateKey: normalized.dateKey,
    glasses: Math.max(0, Math.min(16, normalized.glasses + Math.round(delta))),
  };
}

export function hydrationProgressPct(glasses: number): number {
  return Math.min(100, Math.max(0, Math.round((glasses / DAILY_HYDRATION_GOAL) * 100)));
}
