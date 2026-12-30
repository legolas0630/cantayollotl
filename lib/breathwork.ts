export type BreathPhaseKind = 'inhale' | 'hold' | 'exhale' | 'rest';

export interface BreathPhase {
  kind: BreathPhaseKind;
  seconds: number;
}

export interface BreathPattern {
  id: string;
  title: { en: string; es: string };
  subtitle: { en: string; es: string };
  accent: string;
  recommendedCycles: number;
  phases: ReadonlyArray<BreathPhase>;
}

export const BREATH_PATTERNS: ReadonlyArray<BreathPattern> = [
  {
    id: 'breath-singers-hiss',
    title: { en: "Singer's Controlled Hiss", es: 'Siseo Controlado de Cantante' },
    subtitle: {
      en: 'Inhale 4s, gentle suspend 2s, steady "sss" exhale 8s for rib-cage support.',
      es: 'Inhala 4s, suspende suave 2s, exhala en "sss" constante 8s para apoyo costal.',
    },
    accent: '#4ade80',
    recommendedCycles: 4,
    phases: [
      { kind: 'inhale', seconds: 4 },
      { kind: 'hold', seconds: 2 },
      { kind: 'exhale', seconds: 8 },
    ],
  },
  {
    id: 'breath-box-balance',
    title: { en: 'Wixarica Four-Directions Box', es: 'Respiración Cuadrada (4 Rumbos)' },
    subtitle: {
      en: 'Balanced 4-4-4-4 cadence to calm nerves before singing or performing.',
      es: 'Ritmo equilibrado 4-4-4-4 para calmar nervios antes de cantar o presentarte.',
    },
    accent: '#38bdf8',
    recommendedCycles: 4,
    phases: [
      { kind: 'inhale', seconds: 4 },
      { kind: 'hold', seconds: 4 },
      { kind: 'exhale', seconds: 4 },
      { kind: 'rest', seconds: 4 },
    ],
  },
  {
    id: 'breath-vocal-recovery',
    title: { en: 'Silent Vocal Recovery', es: 'Recuperación Vocal Silenciosa' },
    subtitle: {
      en: 'Zero-phonation 4-7-8 parasympathetic exhale for tired or dry voices.',
      es: 'Exhalación 4-7-8 sin fonación ideal para días de descanso vocal.',
    },
    accent: '#fbbf24',
    recommendedCycles: 3,
    phases: [
      { kind: 'inhale', seconds: 4 },
      { kind: 'hold', seconds: 7 },
      { kind: 'exhale', seconds: 8 },
    ],
  },
];

export function getBreathPatternById(id: string): BreathPattern {
  return BREATH_PATTERNS.find((p) => p.id === id) ?? BREATH_PATTERNS[0]!;
}

export function getCycleDurationSeconds(pattern: BreathPattern): number {
  return pattern.phases.reduce((sum, phase) => sum + phase.seconds, 0);
}

export interface BreathStepSnapshot {
  cycleIndex: number;
  phaseIndex: number;
  phase: BreathPhase;
  phaseProgress: number; // 0..1 within current phase
  remainingSecondsInPhase: number;
  completed: boolean;
}

/**
 * Pure deterministic mapper from elapsed seconds to the active breath phase.
 */
export function resolveBreathStateAtSecond(
  pattern: BreathPattern,
  elapsedSeconds: number
): BreathStepSnapshot {
  const cycleSeconds = Math.max(1, getCycleDurationSeconds(pattern));
  const totalSeconds = cycleSeconds * pattern.recommendedCycles;

  if (elapsedSeconds >= totalSeconds) {
    const lastPhase = pattern.phases[pattern.phases.length - 1] ?? {
      kind: 'exhale' as const,
      seconds: 4,
    };
    return {
      cycleIndex: pattern.recommendedCycles,
      phaseIndex: pattern.phases.length - 1,
      phase: lastPhase,
      phaseProgress: 1,
      remainingSecondsInPhase: 0,
      completed: true,
    };
  }

  const safeElapsed = Math.max(0, elapsedSeconds);
  const cycleIndex = Math.floor(safeElapsed / cycleSeconds);
  let withinCycle = safeElapsed - cycleIndex * cycleSeconds;

  for (let i = 0; i < pattern.phases.length; i++) {
    const phase = pattern.phases[i]!;
    if (withinCycle < phase.seconds || i === pattern.phases.length - 1) {
      const progress = Math.min(1, Math.max(0, withinCycle / Math.max(1, phase.seconds)));
      return {
        cycleIndex,
        phaseIndex: i,
        phase,
        phaseProgress: progress,
        remainingSecondsInPhase: Math.max(0, Math.ceil(phase.seconds - withinCycle)),
        completed: false,
      };
    }
    withinCycle -= phase.seconds;
  }

  const fallback = pattern.phases[0]!;
  return {
    cycleIndex: 0,
    phaseIndex: 0,
    phase: fallback,
    phaseProgress: 0,
    remainingSecondsInPhase: fallback.seconds,
    completed: false,
  };
}
