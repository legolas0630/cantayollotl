import { midiToNoteName } from './music.ts';

export type SongFitStatus = 'comfortable' | 'stretch' | 'too-high' | 'too-low' | 'span-too-wide';

export interface SongBenchmark {
  id: string;
  title: string;
  subtitle: { en: string; es: string };
  lowMidi: number;
  highMidi: number;
}

export const CURATED_VOCAL_BENCHMARKS: ReadonlyArray<SongBenchmark> = [
  {
    id: 'las-mananitas',
    title: 'Las Mañanitas',
    subtitle: { en: 'Traditional Mexican classic (9 st span)', es: 'Clásico tradicional mexicano (9 st)' },
    lowMidi: 57, // A3
    highMidi: 66, // F#4
  },
  {
    id: 'cielito-lindo',
    title: 'Cielito Lindo',
    subtitle: { en: 'Mexican folk waltz (12 st span)', es: 'Vals folklórico mexicano (12 st)' },
    lowMidi: 55, // G3
    highMidi: 67, // G4
  },
  {
    id: 'la-llorona',
    title: 'La Llorona',
    subtitle: { en: 'Isthmus sones expressive ballad (14 st)', es: 'Son istmeño expresivo (14 st)' },
    lowMidi: 57, // A3
    highMidi: 71, // B4
  },
  {
    id: 'besame-mucho',
    title: 'Bésame Mucho',
    subtitle: { en: 'Classic bolero phrasing (13 st)', es: 'Bolero clásico (13 st)' },
    lowMidi: 53, // F3
    highMidi: 66, // F#4
  },
  {
    id: 'amazing-grace',
    title: 'Amazing Grace',
    subtitle: { en: 'Pentatonic legato standard (12 st)', es: 'Estándar pentatónico legato (12 st)' },
    lowMidi: 55, // G3
    highMidi: 67, // G4
  },
];

export interface SongFitEvaluation {
  status: SongFitStatus;
  songSpanSemitones: number;
  singerSpanSemitones: number;
  semitonesAboveMax: number;
  semitonesBelowMin: number;
  recommendedShiftSemitones: number;
  transposedLowMidi: number;
  transposedHighMidi: number;
  transposedRangeLabel: string;
}

/**
 * Evaluates whether a song's [songLowMidi, songHighMidi] fits safely inside a
 * singer's calibrated [safeMinMidi, safeMaxMidi] and recommends the optimal
 * semitone transposition to center the song comfortably in their voice.
 */
export function evaluateSongFit(
  songLowMidi: number,
  songHighMidi: number,
  safeMinMidi: number,
  safeMaxMidi: number
): SongFitEvaluation {
  const low = Math.min(songLowMidi, songHighMidi);
  const high = Math.max(songLowMidi, songHighMidi);
  const min = Math.min(safeMinMidi, safeMaxMidi);
  const max = Math.max(safeMinMidi, safeMaxMidi);

  const songSpanSemitones = high - low;
  const singerSpanSemitones = max - min;
  const semitonesAboveMax = Math.max(0, high - max);
  const semitonesBelowMin = Math.max(0, min - low);

  const songCenter = (low + high) / 2;
  const singerCenter = (min + max) / 2;
  const rawShift = Math.round(singerCenter - songCenter);

  let status: SongFitStatus;
  let recommendedShiftSemitones = 0;

  if (songSpanSemitones > singerSpanSemitones) {
    status = 'span-too-wide';
    recommendedShiftSemitones = rawShift;
  } else if (semitonesAboveMax === 0 && semitonesBelowMin === 0) {
    status = 'comfortable';
    recommendedShiftSemitones = 0;
  } else if (semitonesAboveMax <= 2 && semitonesBelowMin <= 2) {
    status = 'stretch';
    recommendedShiftSemitones =
      semitonesAboveMax > semitonesBelowMin ? -semitonesAboveMax : semitonesBelowMin;
  } else if (semitonesAboveMax > semitonesBelowMin) {
    status = 'too-high';
    recommendedShiftSemitones = Math.min(-semitonesAboveMax, rawShift);
    // Keep transposed low inside safeMin when possible
    if (low + recommendedShiftSemitones < min) {
      recommendedShiftSemitones = -semitonesAboveMax;
    }
  } else {
    status = 'too-low';
    recommendedShiftSemitones = Math.max(semitonesBelowMin, rawShift);
    if (high + recommendedShiftSemitones > max) {
      recommendedShiftSemitones = semitonesBelowMin;
    }
  }

  const transposedLowMidi = low + recommendedShiftSemitones;
  const transposedHighMidi = high + recommendedShiftSemitones;

  return {
    status,
    songSpanSemitones,
    singerSpanSemitones,
    semitonesAboveMax,
    semitonesBelowMin,
    recommendedShiftSemitones,
    transposedLowMidi,
    transposedHighMidi,
    transposedRangeLabel: `${midiToNoteName(transposedLowMidi)} – ${midiToNoteName(transposedHighMidi)}`,
  };
}
