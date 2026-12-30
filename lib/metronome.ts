export const MIN_BPM = 40;
export const MAX_BPM = 180;

export const TIME_SIGNATURES = [
  { id: '2/4', beatsPerMeasure: 2 },
  { id: '3/4', beatsPerMeasure: 3 },
  { id: '4/4', beatsPerMeasure: 4 },
  { id: '6/8', beatsPerMeasure: 6 },
] as const;

export type TimeSignatureId = (typeof TIME_SIGNATURES)[number]['id'];

export function clampBpm(bpm: number): number {
  if (!Number.isFinite(bpm)) return 80;
  return Math.max(MIN_BPM, Math.min(MAX_BPM, Math.round(bpm)));
}

export function bpmToIntervalMs(bpm: number): number {
  return Math.round(60000 / clampBpm(bpm));
}

/**
 * Computes BPM from a list of recent tap timestamps (ms).
 * Ignores stale taps separated by > 2.5 seconds and returns null if < 2 valid taps.
 */
export function computeTapTempoBpm(tapTimestampsMs: ReadonlyArray<number>): number | null {
  if (tapTimestampsMs.length < 2) return null;

  const intervals: number[] = [];
  for (let i = 1; i < tapTimestampsMs.length; i++) {
    const prev = tapTimestampsMs[i - 1]!;
    const curr = tapTimestampsMs[i]!;
    const delta = curr - prev;
    if (delta >= 250 && delta <= 2500) {
      intervals.push(delta);
    }
  }

  if (intervals.length === 0) return null;
  const avgMs = intervals.reduce((sum, v) => sum + v, 0) / intervals.length;
  return clampBpm(60000 / avgMs);
}
