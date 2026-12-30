export type ParsedThroatStatus = 'comfortable' | 'dry' | 'strained' | 'unknown';
export type VocalSafetyLevel = 'clear' | 'hydrate' | 'rest';

export interface CheckinRecord {
  checked_in_at: string;
  notes: string | null;
}

export interface VocalSafetyAssessment {
  level: VocalSafetyLevel;
  recentStrainedCount: number;
  recentDryCount: number;
  recommendedMaxExerciseOrder: number;
  headline: { en: string; es: string };
  guidance: { en: string; es: string };
}

export function parseThroatStatusFromNote(notes: string | null): ParsedThroatStatus {
  if (!notes) return 'unknown';
  const lower = notes.toLowerCase();
  if (lower.startsWith('[strained]') || lower.includes('strained') || lower.includes('cansada')) {
    return 'strained';
  }
  if (lower.startsWith('[dry]') || lower.includes('dry') || lower.includes('seca')) {
    return 'dry';
  }
  if (lower.startsWith('[comfortable]') || lower.includes('comfortable') || lower.includes('cómoda')) {
    return 'comfortable';
  }
  return 'unknown';
}

/**
 * Evaluates recent throat safety check-ins (past 48h) to provide gentle
 * hydration or vocal-rest guidance without blocking user autonomy.
 */
export function assessVocalSafety(
  checkins: ReadonlyArray<CheckinRecord>,
  nowMs = Date.now()
): VocalSafetyAssessment {
  const window48h = 48 * 60 * 60 * 1000;
  const window18h = 18 * 60 * 60 * 1000;

  let recentStrainedCount = 0;
  let veryRecentStrain = false;
  let recentDryCount = 0;

  for (const item of checkins) {
    const ts = Date.parse(item.checked_in_at);
    if (!Number.isFinite(ts)) continue;
    const ageMs = nowMs - ts;
    if (ageMs < 0 || ageMs > window48h) continue;

    const status = parseThroatStatusFromNote(item.notes);
    if (status === 'strained') {
      recentStrainedCount += 1;
      if (ageMs <= window18h) veryRecentStrain = true;
    } else if (status === 'dry') {
      recentDryCount += 1;
    }
  }

  if (veryRecentStrain || recentStrainedCount >= 2) {
    return {
      level: 'rest',
      recentStrainedCount,
      recentDryCount,
      recommendedMaxExerciseOrder: 2,
      headline: {
        en: 'Vocal Rest Recommended',
        es: 'Descanso Vocal Recomendado',
      },
      guidance: {
        en: 'Your recent check-in noted vocal strain. Hydrate, rest your voice, or stick to gentle breath & humming drills (Cards I–II).',
        es: 'Tu chequeo reciente registró fatiga vocal. Hidrátate, descansa tu voz o haz solo respiración y resonancia suave (Tarjetas I–II).',
      },
    };
  }

  if (recentDryCount >= 1) {
    return {
      level: 'hydrate',
      recentStrainedCount,
      recentDryCount,
      recommendedMaxExerciseOrder: 4,
      headline: {
        en: 'Hydrate & Warm Up Gently',
        es: 'Hidrátate y Calienta Suave',
      },
      guidance: {
        en: 'Mild dryness was logged recently. Sip room-temperature water and begin with foundation tone exercises before high leaps.',
        es: 'Registraste ligera sequedad hace poco. Toma agua al tiempo y comienza con ejercicios base antes de saltos agudos.',
      },
    };
  }

  return {
    level: 'clear',
    recentStrainedCount: 0,
    recentDryCount: 0,
    recommendedMaxExerciseOrder: 8,
    headline: {
      en: 'Voice Ready to Train',
      es: 'Voz Lista para Entrenar',
    },
    guidance: {
      en: 'No recent throat fatigue logged. Keep sessions relaxed and log a quick check-in after singing.',
      es: 'Sin fatiga vocal reciente. Mantén tus sesiones relajadas y registra un chequeo breve al terminar.',
    },
  };
}
