export interface EarIntervalOption {
  id: string;
  semitones: number;
  label: { en: string; es: string };
}

export const EAR_INTERVALS: ReadonlyArray<EarIntervalOption> = [
  { id: 'unison', semitones: 0, label: { en: 'Unison (Same Note)', es: 'Unísono (Misma Nota)' } },
  { id: 'major-2nd', semitones: 2, label: { en: 'Major 2nd', es: 'Segunda Mayor' } },
  { id: 'minor-3rd', semitones: 3, label: { en: 'Minor 3rd', es: 'Tercera Menor' } },
  { id: 'major-3rd', semitones: 4, label: { en: 'Major 3rd', es: 'Tercera Mayor' } },
  { id: 'perfect-4th', semitones: 5, label: { en: 'Perfect 4th', es: 'Cuarta Justa' } },
  { id: 'perfect-5th', semitones: 7, label: { en: 'Perfect 5th', es: 'Quinta Justa' } },
  { id: 'major-6th', semitones: 9, label: { en: 'Major 6th', es: 'Sexta Mayor' } },
  { id: 'octave', semitones: 12, label: { en: 'Octave', es: 'Octava' } },
];

export interface EarQuestion {
  rootMidi: number;
  targetMidi: number;
  answer: EarIntervalOption;
  choices: EarIntervalOption[];
}

/**
 * Generates an interval ear-training question whose two pitches stay inside
 * the singer's calibrated vocal range. Accepts an optional deterministic seed
 * for unit testing.
 */
export function generateEarQuestion(
  safeMinMidi = 48,
  safeMaxMidi = 76,
  rng: () => number = Math.random
): EarQuestion {
  const maxSpan = Math.max(0, safeMaxMidi - safeMinMidi);
  const eligible = EAR_INTERVALS.filter((opt) => opt.semitones <= maxSpan);
  const pool = eligible.length >= 4 ? eligible : EAR_INTERVALS;

  const pickIndex = Math.floor(rng() * pool.length) % pool.length;
  const answer = pool[pickIndex]!;

  const maxRoot = Math.max(safeMinMidi, safeMaxMidi - answer.semitones);
  const rootRange = Math.max(1, maxRoot - safeMinMidi + 1);
  const rootMidi = safeMinMidi + (Math.floor(rng() * rootRange) % rootRange);
  const targetMidi = rootMidi + answer.semitones;

  // Pick 3 distinct distractors + answer, then shuffle
  const distractors = pool
    .filter((item) => item.id !== answer.id)
    .sort(() => rng() - 0.5)
    .slice(0, 3);

  const choices = [answer, ...distractors].sort(() => rng() - 0.5);

  return {
    rootMidi,
    targetMidi,
    answer,
    choices,
  };
}
