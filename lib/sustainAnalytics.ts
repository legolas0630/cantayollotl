import { midiToCentsOffset } from './music.ts';

export interface SustainFrame {
  timestampMs: number;
  detectedMidi: number | null;
  targetMidi: number;
}

export interface SustainAnalysis {
  durationMs: number;
  longestSteadyMs: number;
  stabilityPercent: number;
  meanCentsOffset: number;
  stdDevCents: number;
  voicedFrames: number;
}

export interface VowelCue {
  id: 'ah' | 'ee' | 'oo' | 'mm';
  symbol: string;
  tip: { en: string; es: string };
}

export const VOWEL_CUES: ReadonlyArray<VowelCue> = [
  {
    id: 'ah',
    symbol: 'AH',
    tip: {
      en: 'Drop the jaw softly; keep tongue tip resting behind lower teeth.',
      es: 'Relaja la mandíbula; mantén la punta de la lengua tras los dientes inferiores.',
    },
  },
  {
    id: 'ee',
    symbol: 'EE',
    tip: {
      en: 'Focus bright forward resonance without spreading lips tightly.',
      es: 'Busca resonancia frontal brillante sin tensar ni estirar demasiado los labios.',
    },
  },
  {
    id: 'oo',
    symbol: 'OO',
    tip: {
      en: 'Round the lips gently like drinking through a straw; warm centered tone.',
      es: 'Redondea suavemente los labios como con un popote; tono cálido y centrado.',
    },
  },
  {
    id: 'mm',
    symbol: 'MM',
    tip: {
      en: 'Light lip closure with buzzing mask vibration; zero throat pressure.',
      es: 'Cierre labial ligero con vibración en la máscara facial; cero presión en garganta.',
    },
  },
];

/**
 * Computes pitch steadiness, longest continuous in-tune hold, mean offset,
 * and cents standard deviation for long-tone vocal sustain drills.
 */
export function analyzeSustainFrames(
  frames: ReadonlyArray<SustainFrame>,
  toleranceCents = 25
): SustainAnalysis {
  if (frames.length === 0) {
    return {
      durationMs: 0,
      longestSteadyMs: 0,
      stabilityPercent: 0,
      meanCentsOffset: 0,
      stdDevCents: 0,
      voicedFrames: 0,
    };
  }

  const firstTs = frames[0]!.timestampMs;
  const lastTs = frames[frames.length - 1]!.timestampMs;
  const durationMs = Math.max(0, lastTs - firstTs);

  const offsets: number[] = [];
  let steadyFrames = 0;
  let longestSteadyMs = 0;
  let steadyRunStart: number | null = null;

  for (const frame of frames) {
    if (frame.detectedMidi == null || !Number.isFinite(frame.detectedMidi)) {
      steadyRunStart = null;
      continue;
    }

    const cents = midiToCentsOffset(frame.detectedMidi, frame.targetMidi);
    offsets.push(cents);

    if (Math.abs(cents) <= toleranceCents) {
      steadyFrames += 1;
      if (steadyRunStart === null) {
        steadyRunStart = frame.timestampMs;
      } else {
        const span = frame.timestampMs - steadyRunStart;
        if (span > longestSteadyMs) longestSteadyMs = span;
      }
    } else {
      steadyRunStart = null;
    }
  }

  if (offsets.length === 0) {
    return {
      durationMs,
      longestSteadyMs: 0,
      stabilityPercent: 0,
      meanCentsOffset: 0,
      stdDevCents: 0,
      voicedFrames: 0,
    };
  }

  const mean = offsets.reduce((sum, v) => sum + v, 0) / offsets.length;
  const variance =
    offsets.reduce((sum, v) => sum + (v - mean) * (v - mean), 0) / offsets.length;

  return {
    durationMs,
    longestSteadyMs,
    stabilityPercent: Math.round((steadyFrames / offsets.length) * 100),
    meanCentsOffset: Math.round(mean),
    stdDevCents: Math.round(Math.sqrt(variance)),
    voicedFrames: offsets.length,
  };
}
