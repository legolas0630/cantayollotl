import { getExerciseById, isExerciseLockedForTier, type VocalExercise } from './exercises.ts';
import type { VocalSafetyLevel } from './vocalSafety.ts';

export interface VocalRoutine {
  id: string;
  title: { en: string; es: string };
  subtitle: { en: string; es: string };
  durationMinutes: number;
  accent: string;
  isPro: boolean;
  exerciseIds: string[];
}

export const VOCAL_ROUTINES: ReadonlyArray<VocalRoutine> = [
  {
    id: 'routine-gentle-recovery',
    title: { en: 'Gentle Recovery Warm-Up', es: 'Calentamiento Suave de Recuperación' },
    subtitle: {
      en: 'Low-strain breath and soft humming for dry or tired voices.',
      es: 'Respiración suave y resonancia ligera para voces cansadas o secas.',
    },
    durationMinutes: 3,
    accent: '#fbbf24',
    isPro: false,
    exerciseIds: ['pitch-breath-center-01', 'pitch-hummingbird-02'],
  },
  {
    id: 'routine-daily-foundation',
    title: { en: 'Daily Yollotl Foundation', es: 'Base Diaria Yollotl' },
    subtitle: {
      en: 'Core 4-card warm-up: breath, resonant hum, major third, and center anchor.',
      es: 'Rutina de 4 tarjetas: aliento, colibrí, tercera mayor y ancla central.',
    },
    durationMinutes: 5,
    accent: '#4ade80',
    isPro: false,
    exerciseIds: [
      'pitch-breath-center-01',
      'pitch-hummingbird-02',
      'pitch-stairway-03',
      'pitch-single-note-04',
    ],
  },
  {
    id: 'routine-pro-mastery',
    title: { en: 'Full Sun & Agility Circuit', es: 'Circuito Completo de Sol y Agilidad' },
    subtitle: {
      en: 'Extended range, triad octave bridges, precision leaps, and Wixarica agility.',
      es: 'Extensión de rango, arpegios a octava, saltos precisos y agilidad wixárika.',
    },
    durationMinutes: 9,
    accent: '#38bdf8',
    isPro: true,
    exerciseIds: [
      'pitch-breath-center-01',
      'pitch-sun-scale-05',
      'pitch-pyramid-06',
      'pitch-eagle-07',
      'pitch-deer-08',
    ],
  },
];

export function getRoutineById(id: string): VocalRoutine {
  return (
    VOCAL_ROUTINES.find((r) => r.id === id) ??
    VOCAL_ROUTINES.find((r) => r.id === 'routine-daily-foundation')!
  );
}

export function getRoutineExercises(routine: VocalRoutine): VocalExercise[] {
  return routine.exerciseIds.map((id) => getExerciseById(id));
}

export function isRoutineLockedForTier(routine: VocalRoutine, isPro: boolean): boolean {
  if (routine.isPro && !isPro) return true;
  return getRoutineExercises(routine).some((ex) => isExerciseLockedForTier(ex, isPro));
}

export function recommendRoutineForSafety(
  safetyLevel: VocalSafetyLevel,
  isPro: boolean
): VocalRoutine {
  if (safetyLevel === 'rest' || safetyLevel === 'hydrate') {
    return getRoutineById('routine-gentle-recovery');
  }
  return isPro
    ? getRoutineById('routine-pro-mastery')
    : getRoutineById('routine-daily-foundation');
}

/**
 * Builds an array of chromatic MIDI notes centered on the singer's comfort root
 * (e.g. 13 semitones = one full octave) for the interactive warm-up keyboard.
 */
export function buildKeyboardNotes(
  comfortRootMidi = 60,
  safeMinMidi = 48,
  safeMaxMidi = 76
): Array<{ midi: number; isSharp: boolean; inSafeRange: boolean }> {
  const startMidi = Math.max(36, Math.round(comfortRootMidi) - 5);
  const SHARP_OFFSETS = new Set([1, 3, 6, 8, 10]);
  const notes: Array<{ midi: number; isSharp: boolean; inSafeRange: boolean }> = [];

  for (let i = 0; i < 15; i++) {
    const midi = startMidi + i;
    notes.push({
      midi,
      isSharp: SHARP_OFFSETS.has(((midi % 12) + 12) % 12),
      inSafeRange: midi >= safeMinMidi && midi <= safeMaxMidi,
    });
  }

  return notes;
}
