export type ExerciseDifficulty = 'foundation' | 'intermediate' | 'advanced';

export interface VocalExercise {
  id: string;
  order: number;
  loteriaNumeral: string;
  loteriaTitle: { en: string; es: string };
  title: { en: string; es: string };
  subtitle: { en: string; es: string };
  accent: string;
  difficulty: ExerciseDifficulty;
  isPro: boolean;
  bpm: number;
  countInBeats: number;
  beatsPerNote: number;
  /** Relative semitone offsets from the singer's calibrated comfort root (default C4 = 60). */
  semitoneOffsets: number[];
}

export const VOCAL_EXERCISES: ReadonlyArray<VocalExercise> = [
  {
    id: 'pitch-breath-center-01',
    order: 1,
    loteriaNumeral: 'I',
    loteriaTitle: { en: 'The Breath', es: 'El Aliento' },
    title: { en: 'Breath & Center Tone', es: 'Respiración y Tono Central' },
    subtitle: {
      en: 'Warm up gently on a steady root tone with relaxed jaw.',
      es: 'Calienta suavemente en tu nota base con la mandíbula relajada.',
    },
    accent: '#4ade80',
    difficulty: 'foundation',
    isPro: false,
    bpm: 60,
    countInBeats: 4,
    beatsPerNote: 4,
    semitoneOffsets: [0, 0],
  },
  {
    id: 'pitch-hummingbird-02',
    order: 2,
    loteriaNumeral: 'II',
    loteriaTitle: { en: 'The Hummingbird', es: 'El Colibrí' },
    title: { en: 'Resonant Hum Steps', es: 'Pasos de Resonancia' },
    subtitle: {
      en: 'Glide smoothly up a whole step and return without tension.',
      es: 'Desliza suavemente un tono arriba y regresa sin tensión.',
    },
    accent: '#38bdf8',
    difficulty: 'foundation',
    isPro: false,
    bpm: 68,
    countInBeats: 4,
    beatsPerNote: 3,
    semitoneOffsets: [0, 2, 0],
  },
  {
    id: 'pitch-stairway-03',
    order: 3,
    loteriaNumeral: 'III',
    loteriaTitle: { en: 'The Stairway', es: 'La Escalera' },
    title: { en: 'Major Third Lift', es: 'Ascenso de Tercera Mayor' },
    subtitle: {
      en: 'Lock clean intonation across root, major third, and fifth.',
      es: 'Afina con precisión la tónica, tercera mayor y quinta.',
    },
    accent: '#fbbf24',
    difficulty: 'foundation',
    isPro: false,
    bpm: 72,
    countInBeats: 4,
    beatsPerNote: 2,
    semitoneOffsets: [0, 4, 7, 4, 0],
  },
  {
    id: 'pitch-single-note-04',
    order: 4,
    loteriaNumeral: 'IV',
    loteriaTitle: { en: 'The Heart', es: 'El Corazón (Yollotl)' },
    title: { en: 'Single-Note Anchor', es: 'Ancla de Nota Única' },
    subtitle: {
      en: 'Core pitch stability drill: 4-beat count-in, then hold center pitch.',
      es: 'Ejercicio central de estabilidad: conteo de 4 tiempos y sostén la nota.',
    },
    accent: '#4ade80',
    difficulty: 'foundation',
    isPro: false,
    bpm: 60,
    countInBeats: 4,
    beatsPerNote: 4,
    semitoneOffsets: [0],
  },
  {
    id: 'pitch-sun-scale-05',
    order: 5,
    loteriaNumeral: 'V',
    loteriaTitle: { en: 'The Sun', es: 'El Sol (Tonatiuh)' },
    title: { en: 'Five-Tone Sun Scale', es: 'Escala Solar de 5 Notas' },
    subtitle: {
      en: 'Ascend and descend five degrees with even breath support.',
      es: 'Sube y baja cinco grados manteniendo apoyo constante.',
    },
    accent: '#fbbf24',
    difficulty: 'intermediate',
    isPro: true,
    bpm: 76,
    countInBeats: 4,
    beatsPerNote: 2,
    semitoneOffsets: [0, 2, 4, 5, 7, 5, 4, 2, 0],
  },
  {
    id: 'pitch-pyramid-06',
    order: 6,
    loteriaNumeral: 'VI',
    loteriaTitle: { en: 'The Pyramid', es: 'La Pirámide' },
    title: { en: 'Octave Triad Arpeggio', es: 'Arpegio de Tríada a Octava' },
    subtitle: {
      en: 'Navigate chest-to-head transitions cleanly across an octave.',
      es: 'Conecta voz de pecho y cabeza limpiamente a lo largo de la octava.',
    },
    accent: '#38bdf8',
    difficulty: 'intermediate',
    isPro: true,
    bpm: 76,
    countInBeats: 4,
    beatsPerNote: 2,
    semitoneOffsets: [0, 4, 7, 12, 7, 4, 0],
  },
  {
    id: 'pitch-eagle-07',
    order: 7,
    loteriaNumeral: 'VII',
    loteriaTitle: { en: 'The Eagle', es: 'El Águila' },
    title: { en: 'Precision Interval Leaps', es: 'Saltos de Intervalo Precisos' },
    subtitle: {
      en: 'Land fifth and octave jumps cleanly without scooping.',
      es: 'Aterriza saltos de quinta y octava sin arrastrar la nota.',
    },
    accent: '#fb7185',
    difficulty: 'advanced',
    isPro: true,
    bpm: 72,
    countInBeats: 4,
    beatsPerNote: 2,
    semitoneOffsets: [0, 7, 12, 7, 0],
  },
  {
    id: 'pitch-deer-08',
    order: 8,
    loteriaNumeral: 'VIII',
    loteriaTitle: { en: 'The Blue Deer', es: 'El Venado Azul' },
    title: { en: 'Wixarica Agility Run', es: 'Agilidad Wixárika' },
    subtitle: {
      en: 'Pentatonic agility pattern to sharpen pitch lock at tempo.',
      es: 'Patrón pentatónico de agilidad para afinar rápido al pulso.',
    },
    accent: '#4ade80',
    difficulty: 'advanced',
    isPro: true,
    bpm: 84,
    countInBeats: 4,
    beatsPerNote: 2,
    semitoneOffsets: [0, 2, 4, 7, 9, 7, 4, 2, 0],
  },
];

export function getExerciseById(id: string): VocalExercise {
  return (
    VOCAL_EXERCISES.find((ex) => ex.id === id) ??
    VOCAL_EXERCISES.find((ex) => ex.id === 'pitch-single-note-04')!
  );
}

export function isExerciseLockedForTier(exercise: VocalExercise, isPro: boolean): boolean {
  return exercise.order >= 5 && !isPro;
}
