import { midiToNoteName } from './music.ts';

export interface VocalRangeHistoryEntry {
  id: string;
  voice_category: string;
  comfort_root_midi: number;
  safe_min_midi: number;
  safe_max_midi: number;
  is_active: boolean;
  created_at: string;
}

export interface RangeSpanSummary {
  totalCalibrations: number;
  activeRange: VocalRangeHistoryEntry | null;
  activeSpanSemitones: number;
  activeSpanOctavesLabel: string;
  spanDeltaSinceFirst: number;
  lowestEverMidi: number | null;
  highestEverMidi: number | null;
}

export function formatSemitoneSpan(semitones: number): string {
  const safe = Math.max(0, Math.round(semitones));
  const octaves = Math.floor(safe / 12);
  const rem = safe % 12;
  if (octaves === 0) return `${rem} st`;
  if (rem === 0) return `${octaves} oct`;
  return `${octaves} oct + ${rem} st`;
}

export function formatRangeLabel(minMidi: number, maxMidi: number): string {
  return `${midiToNoteName(minMidi)} – ${midiToNoteName(maxMidi)}`;
}

export function computeRangeSpanStats(
  history: ReadonlyArray<VocalRangeHistoryEntry>
): RangeSpanSummary {
  if (history.length === 0) {
    return {
      totalCalibrations: 0,
      activeRange: null,
      activeSpanSemitones: 0,
      activeSpanOctavesLabel: '0 st',
      spanDeltaSinceFirst: 0,
      lowestEverMidi: null,
      highestEverMidi: null,
    };
  }

  const sortedNewestFirst = [...history].sort(
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)
  );
  const activeRange =
    sortedNewestFirst.find((entry) => entry.is_active) ?? sortedNewestFirst[0]!;
  const earliest = sortedNewestFirst[sortedNewestFirst.length - 1]!;

  const activeSpanSemitones = Math.max(
    0,
    activeRange.safe_max_midi - activeRange.safe_min_midi
  );
  const earliestSpan = Math.max(0, earliest.safe_max_midi - earliest.safe_min_midi);

  let lowestEverMidi = Infinity;
  let highestEverMidi = -Infinity;
  for (const row of sortedNewestFirst) {
    if (row.safe_min_midi < lowestEverMidi) lowestEverMidi = row.safe_min_midi;
    if (row.safe_max_midi > highestEverMidi) highestEverMidi = row.safe_max_midi;
  }

  return {
    totalCalibrations: sortedNewestFirst.length,
    activeRange,
    activeSpanSemitones,
    activeSpanOctavesLabel: formatSemitoneSpan(activeSpanSemitones),
    spanDeltaSinceFirst: activeSpanSemitones - earliestSpan,
    lowestEverMidi: Number.isFinite(lowestEverMidi) ? lowestEverMidi : null,
    highestEverMidi: Number.isFinite(highestEverMidi) ? highestEverMidi : null,
  };
}
