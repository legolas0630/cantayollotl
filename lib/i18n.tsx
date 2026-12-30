import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { isSupabaseConfigured, supabase } from './supabase';

export type Locale = 'en' | 'es';

const LOCALE_STORAGE_KEY = 'preferred_locale';

const DICTIONARY = {
  en: {
    appName: 'CantaYollotl - Vocal Trainer',
    tabHome: 'Train',
    tabProgress: 'Progress',
    tabProfile: 'Profile',
    homeEyebrow: 'YOLLOTL STUDIO • VOCAL DECK',
    homeTitle: 'Train Your Voice',
    homeSubtitle: 'Real-time on-device pitch guidance. Zero audio ever leaves your phone.',
    calibratedRange: 'Calibrated range',
    notCalibrated: 'Not calibrated yet — tap to calibrate',
    proBadge: 'PRO',
    freeBadge: 'FREE',
    lockedBadge: 'PRO • UNLOCK',
    pendingSync: 'Pending offline sync',
    syncNow: 'Sync now',
    hearNote: 'Hear Reference Note',
    soundOn: 'Cue Sound On',
    soundOff: 'Cue Sound Muted',
    flatLabel: 'FLAT',
    inTuneLabel: 'IN TUNE',
    sharpLabel: 'SHARP',
    sessionGetReady: 'Get ready — count in',
    sessionSingNow: 'Sing now',
    sessionPaused: 'Session paused',
    sessionComplete: 'Session complete',
    sessionInterruptedHint: 'Audio focus was interrupted. Tap Resume when you are ready to continue.',
    resume: 'Resume',
    restart: 'Restart',
    backHome: 'Back to Home',
    beat: 'Beat',
    pitch: 'Pitch',
    cents: 'Offset',
    framesScored: 'Scored frames',
    sessionScore: 'Accuracy score',
    throatTitle: 'Throat Check-in',
    throatPrompt: 'How does your voice feel right now?',
    throatComfortable: 'Comfortable',
    throatDry: 'Mild Dryness',
    throatStrained: 'Strained / Rest',
    throatSubmit: 'Save Throat Check-in',
    throatSavedOnline: 'Check-in saved to your vocal log.',
    throatSavedOffline: 'Offline detected — buffered securely and ready to sync.',
    highLatencyBanner:
      'Bluetooth / high-latency audio route detected. Timing accuracy may be affected.',
    highLatencyNoAutoLock:
      'Bluetooth high-latency route detected. Auto-lock is disabled — switch to device mic or wired headphones to calibrate.',
    practiceSimBadge: 'Practice Sim Mode (on-device YIN native bridge pending)',
    nativeYinBadge: 'On-Device C++ YIN Active • Private',
    rangeEyebrow: 'VOCAL RANGE FINDER • 800MS LOCK',
    rangeSubtitle: 'Hold each comfortable pitch steady for 800 ms until it locks.',
    rangeStepLow: 'Step 1 of 3 • Low Note',
    rangeStepMid: 'Step 2 of 3 • Comfort Root',
    rangeStepHigh: 'Step 3 of 3 • High Note',
    rangeStart: 'Start Listening',
    rangeListening: 'Listening… hold steady',
    rangeConfirm: 'Confirm Note',
    rangeSave: 'Save Vocal Range',
    rangeLocked: 'LOCKED (800ms)',
    paywallEyebrow: 'CANTAYOLLOTL PRO',
    paywallTitle: 'Unlock Full Vocal Deck',
    paywallSubtitle:
      'Exercises 5–8, complete calibration history, and uninterrupted offline buffering.',
    paywallSubscribe: 'Subscribe to Pro',
    paywallRestore: 'Restore Purchases',
    paywallLater: 'Maybe later',
    languageLabel: 'Language / Idioma',
    progressEyebrow: 'VOCAL JOURNAL • ANALYTICS',
    progressTitle: 'Your Progress',
    progressSubtitle: 'Track daily streaks, pitch precision, mastery cards, and vocal health.',
    streakCurrent: 'Current Streak',
    streakLongest: 'Longest Streak',
    totalSessions: 'Sessions',
    avgAccuracy: 'Avg Accuracy',
    last7Days: 'Last 7 Days',
    accuracyTrend: 'Recent Accuracy Trend',
    deckMastery: 'Lotería Deck Mastery',
    recentSessions: 'Recent Sessions',
    recentCheckins: 'Throat Safety Log',
    noSessionsYet: 'Complete your first vocal exercise to unlock accuracy trends and streaks.',
    noCheckinsYet: 'No throat check-ins logged yet.',
    masteryNew: 'New',
    masteryLearning: 'Learning',
    masterySteady: 'Steady',
    masteryMastered: 'Mastered',
    authSignIn: 'Sign In',
    authSignUp: 'Create Account',
    authSubtitle: 'Sync your vocal range calibration, daily streaks, and offline pitch logs.',
    authContinueEmail: 'Continue with Email',
    authContinueGoogle: 'Continue with Google',
    authGuest: 'Continue offline with safe voice presets',
    tunerEyebrow: 'FREE-SING STUDIO • REFERENCE PIANO',
    tunerTitle: 'Live Pitch Tuner',
    tunerSubtitle: 'Tap any key to hear the pitch, then sing freely with real-time on-device feedback.',
    tunerStart: 'Start Listening',
    tunerStop: 'Pause Listening',
    tunerPianoLabel: 'Tap a note to hear & lock target',
    tunerOpenBtn: 'Open Free-Sing Tuner & Piano',
    routinesSection: 'Guided Warm-Up Routines',
    routineStep: 'Card',
    routineNext: 'Next Exercise →',
    routineDoneTitle: 'Warm-Up Complete!',
    routineDoneSubtitle: 'Great session — your voice is warmed up and all scores are saved.',
    diagnosticsTitle: 'QA & System Diagnostics',
    diagnosticsEyebrow: 'DEVICE & PRIVACY AUDIT',
    studioToolsLabel: 'Vocal Studio Tools',
    breathOpenBtn: 'Breathwork Pacer',
    earOpenBtn: 'Interval Ear Trainer',
    breathEyebrow: 'DIAPHRAGMATIC PREP • ZERO PHONATION',
    breathTitle: 'Breathwork Pacer',
    breathSubtitle: 'Silent rib-cage and exhale control — safe even on vocal rest days.',
    breathInhale: 'INHALE',
    breathHold: 'HOLD',
    breathExhale: 'EXHALE',
    breathRest: 'REST',
    breathStart: 'Start Breathing',
    breathPause: 'Pause',
    breathComplete: 'Breath Cycle Complete',
    earEyebrow: 'PITCH EAR TRAINING • OFFLINE READY',
    earTitle: 'Interval Ear Trainer',
    earSubtitle: 'Listen to two notes in your vocal range and identify the musical interval.',
    earPlayInterval: 'Play Interval',
    earNextQuestion: 'Next Interval →',
    earCorrect: 'Spot on!',
    earIncorrect: 'Close — listen again:',
    rangeHistoryEyebrow: 'CALIBRATION TIMELINE',
    rangeHistoryTitle: 'Vocal Range History',
    rangeHistoryBtn: 'View Calibration History',
    rangeSpanLabel: 'Active Span',
    rangeGrowthLabel: 'Span Delta',
    shareReportBtn: 'Share Vocal Report',
    sustainOpenBtn: 'Long-Tone Sustain',
    metronomeOpenBtn: 'Vocal Metronome',
    sustainEyebrow: 'VOWEL RESONANCE • STEADINESS DRILL',
    sustainTitle: 'Long-Tone Sustain',
    sustainSubtitle: 'Hold a pure vowel steadily within ±25 cents to build breath and pitch control.',
    sustainStart: 'Start Sustain Hold',
    sustainFinish: 'Finish & Score Hold',
    sustainLongest: 'Longest Steady',
    sustainStability: 'Stability',
    sustainDrift: 'Drift σ',
    metronomeEyebrow: 'RHYTHM & TEMPO • TAP TEMPO',
    metronomeTitle: 'Vocal Metronome',
    metronomeSubtitle: 'Crisp on-device pulse with haptics, tap-tempo, and reference pitch ping.',
    metronomeStart: 'Start Pulse',
    metronomeStop: 'Stop Pulse',
    metronomeTap: 'Tap Tempo',
    dailyGoalLabel: 'Daily Practice Goal',
    dailyGoalReached: 'Daily goal reached!',
    dailyGoalSessions: 'sessions / day',
    songCheckerOpenBtn: 'Song Key & Range Fit Checker',
    songCheckerEyebrow: 'REPERTOIRE TRANSPOSER • SAFE RANGE',
    songCheckerTitle: 'Song Key Fit Checker',
    songCheckerSubtitle: 'Check if a song fits your calibrated voice and get the exact transposition in semitones.',
    songBenchmarks: 'Traditional & Classic Benchmarks',
    songLowNote: 'Song Lowest Note',
    songHighNote: 'Song Highest Note',
    songShiftLabel: 'Recommended Key Shift',
    songPreviewSpan: 'Hear Transposed Span',
    hydrationTitle: 'Vocal Hydration Today',
    hydrationGlasses: 'glasses',
  },
  es: {
    appName: 'CantaYollotl - Entrenador de Voz',
    tabHome: 'Entrenar',
    tabProgress: 'Progreso',
    tabProfile: 'Perfil',
    homeEyebrow: 'ESTUDIO YOLLOTL • BARAJA VOCAL',
    homeTitle: 'Entrena tu Voz',
    homeSubtitle: 'Afinación en tiempo real en tu dispositivo. Tu audio nunca se graba ni se sube.',
    calibratedRange: 'Rango calibrado',
    notCalibrated: 'Sin calibrar — toca para calibrar',
    proBadge: 'PRO',
    freeBadge: 'GRATIS',
    lockedBadge: 'PRO • DESBLOQUEAR',
    pendingSync: 'Pendiente de sincronizar',
    syncNow: 'Sincronizar',
    hearNote: 'Escuchar Nota Guía',
    soundOn: 'Sonido Guía Activo',
    soundOff: 'Sonido Guía Silenciado',
    flatLabel: 'BAJO',
    inTuneLabel: 'AFINADO',
    sharpLabel: 'ALTO',
    sessionGetReady: 'Prepárate — conteo',
    sessionSingNow: 'Canta ahora',
    sessionPaused: 'Sesión en pausa',
    sessionComplete: 'Sesión completada',
    sessionInterruptedHint:
      'Se interrumpió el audio. Toca Reanudar manualmente cuando estés listo.',
    resume: 'Reanudar',
    restart: 'Reiniciar',
    backHome: 'Volver al Inicio',
    beat: 'Pulso',
    pitch: 'Nota',
    cents: 'Desvío',
    framesScored: 'Cuadros medidos',
    sessionScore: 'Precisión',
    throatTitle: 'Chequeo de Garganta',
    throatPrompt: '¿Cómo sientes tu voz en este momento?',
    throatComfortable: 'Cómoda',
    throatDry: 'Un poco seca',
    throatStrained: 'Cansada / Descansar',
    throatSubmit: 'Guardar Chequeo',
    throatSavedOnline: 'Chequeo guardado en tu registro vocal.',
    throatSavedOffline: 'Sin conexión — guardado en cola segura para sincronizar.',
    highLatencyBanner:
      'Se detectó audio Bluetooth de alta latencia. La sincronía podría verse afectada.',
    highLatencyNoAutoLock:
      'Audio Bluetooth de alta latencia detectado. El bloqueo automático está desactivado; usa el micrófono del dispositivo o audífonos con cable.',
    practiceSimBadge: 'Modo Práctica Simulada (puente nativo C++ YIN pendiente)',
    nativeYinBadge: 'Motor C++ YIN Activo • Privado',
    rangeEyebrow: 'CALIBRACIÓN DE RANGO • BLOQUEO 800MS',
    rangeSubtitle: 'Sostén cada nota cómoda durante 800 ms hasta que quede fija.',
    rangeStepLow: 'Paso 1 de 3 • Nota Grave',
    rangeStepMid: 'Paso 2 de 3 • Nota Base Cómoda',
    rangeStepHigh: 'Paso 3 de 3 • Nota Aguda',
    rangeStart: 'Comenzar a Escuchar',
    rangeListening: 'Escuchando… mantén firme',
    rangeConfirm: 'Confirmar Nota',
    rangeSave: 'Guardar Rango Vocal',
    rangeLocked: 'FIJADA (800ms)',
    paywallEyebrow: 'CANTAYOLLOTL PRO',
    paywallTitle: 'Desbloquea toda la Baraja',
    paywallSubtitle:
      'Ejercicios 5 al 8, historial de calibración y sincronización sin conexión.',
    paywallSubscribe: 'Suscribirme a Pro',
    paywallRestore: 'Restaurar Compras',
    paywallLater: 'Quizás luego',
    languageLabel: 'Idioma / Language',
    progressEyebrow: 'DIARIO VOCAL • ANALÍTICA',
    progressTitle: 'Tu Progreso',
    progressSubtitle: 'Sigue tus rachas diarias, precisión vocal, dominio de tarjetas y salud.',
    streakCurrent: 'Racha Actual',
    streakLongest: 'Mejor Racha',
    totalSessions: 'Sesiones',
    avgAccuracy: 'Precisión Prom.',
    last7Days: 'Últimos 7 Días',
    accuracyTrend: 'Tendencia de Precisión',
    deckMastery: 'Dominio de la Baraja',
    recentSessions: 'Sesiones Recientes',
    recentCheckins: 'Bitácora de Garganta',
    noSessionsYet: 'Completa tu primer ejercicio para ver rachas y tendencias de afinación.',
    noCheckinsYet: 'Aún no hay chequeos de garganta registrados.',
    masteryNew: 'Nueva',
    masteryLearning: 'Practicando',
    masterySteady: 'Estable',
    masteryMastered: 'Dominada',
    authSignIn: 'Iniciar Sesión',
    authSignUp: 'Crear Cuenta',
    authSubtitle: 'Sincroniza tu rango vocal, rachas diarias y sesiones sin conexión.',
    authContinueEmail: 'Continuar con Correo',
    authContinueGoogle: 'Continuar con Google',
    authGuest: 'Continuar sin conexión con ajustes seguros',
    tunerEyebrow: 'ESTUDIO LIBRE • PIANO GUÍA',
    tunerTitle: 'Afinador Vocal en Vivo',
    tunerSubtitle: 'Toca una tecla para escuchar la nota y canta libremente con guía en vivo.',
    tunerStart: 'Comenzar a Escuchar',
    tunerStop: 'Pausar Escucha',
    tunerPianoLabel: 'Toca una nota para escuchar y fijar meta',
    tunerOpenBtn: 'Abrir Afinador y Piano Guía',
    routinesSection: 'Rutinas Guiadas de Calentamiento',
    routineStep: 'Tarjeta',
    routineNext: 'Siguiente Ejercicio →',
    routineDoneTitle: '¡Calentamiento Completo!',
    routineDoneSubtitle: 'Excelente sesión — tu voz está lista y tus puntajes guardados.',
    diagnosticsTitle: 'Diagnóstico y QA del Sistema',
    diagnosticsEyebrow: 'AUDITORÍA DE DISPOSITIVO Y PRIVACIDAD',
    studioToolsLabel: 'Herramientas del Estudio',
    breathOpenBtn: 'Guía de Respiración',
    earOpenBtn: 'Entrenador de Oído',
    breathEyebrow: 'PREPARACIÓN DIAFRAGMÁTICA • SIN FONACIÓN',
    breathTitle: 'Guía de Respiración',
    breathSubtitle: 'Control costal y exhalación silenciosa — seguro incluso en días de descanso.',
    breathInhale: 'INHALA',
    breathHold: 'SOSTÉN',
    breathExhale: 'EXHALA',
    breathRest: 'DESCANSA',
    breathStart: 'Comenzar Respiración',
    breathPause: 'Pausar',
    breathComplete: 'Ciclo de Respiración Completo',
    earEyebrow: 'ENTRENAMIENTO AUDITIVO • SIN CONEXIÓN',
    earTitle: 'Entrenador de Intervalos',
    earSubtitle: 'Escucha dos notas dentro de tu rango vocal e identifica el intervalo.',
    earPlayInterval: 'Escuchar Intervalo',
    earNextQuestion: 'Siguiente Intervalo →',
    earCorrect: '¡Exacto!',
    earIncorrect: 'Casi — escucha de nuevo:',
    rangeHistoryEyebrow: 'HISTORIAL DE CALIBRACIÓN',
    rangeHistoryTitle: 'Historial de Rango Vocal',
    rangeHistoryBtn: 'Ver Historial de Calibración',
    rangeSpanLabel: 'Extensión Activa',
    rangeGrowthLabel: 'Cambio',
    shareReportBtn: 'Compartir Resumen Vocal',
    sustainOpenBtn: 'Nota Larga y Estabilidad',
    metronomeOpenBtn: 'Metrónomo Vocal',
    sustainEyebrow: 'RESONANCIA VOCAL • ESTABILIDAD',
    sustainTitle: 'Nota Larga y Estabilidad',
    sustainSubtitle: 'Sostén una vocal limpia dentro de ±25 cents para fortalecer apoyo y afinación.',
    sustainStart: 'Comenzar Nota Larga',
    sustainFinish: 'Terminar y Evaluar',
    sustainLongest: 'Sostén Firme',
    sustainStability: 'Estabilidad',
    sustainDrift: 'Desvío σ',
    metronomeEyebrow: 'RITMO Y PULSO • TAP TEMPO',
    metronomeTitle: 'Metrónomo Vocal',
    metronomeSubtitle: 'Pulso local preciso con vibración háptica, tap-tempo y nota guía.',
    metronomeStart: 'Iniciar Pulso',
    metronomeStop: 'Detener Pulso',
    metronomeTap: 'Marcar Tempo',
    dailyGoalLabel: 'Meta Diaria de Práctica',
    dailyGoalReached: '¡Meta diaria cumplida!',
    dailyGoalSessions: 'sesiones / día',
    songCheckerOpenBtn: 'Transpositor y Ajuste de Canción',
    songCheckerEyebrow: 'TRANSPOSITOR DE REPERTORIO • RANGO SEGURO',
    songCheckerTitle: 'Ajuste de Tonalidad',
    songCheckerSubtitle: 'Comprueba si una canción cabe en tu rango calibrado y obtén la transposición exacta.',
    songBenchmarks: 'Canciones de Referencia',
    songLowNote: 'Nota Más Grave',
    songHighNote: 'Nota Más Aguda',
    songShiftLabel: 'Transposición Recomendada',
    songPreviewSpan: 'Escuchar Rango Transpuesto',
    hydrationTitle: 'Hidratación Vocal Hoy',
    hydrationGlasses: 'vasos',
  },
} as const;

export type TranslationKey = keyof typeof DICTIONARY.en;

interface I18nContextValue {
  locale: Locale;
  setLocale: (next: Locale) => Promise<void>;
  t: (key: TranslationKey) => string;
}

const I18nContext = createContext<I18nContextValue>({
  locale: 'en',
  setLocale: async () => {},
  t: (key) => DICTIONARY.en[key],
});

export function translate(locale: Locale, key: TranslationKey): string {
  return DICTIONARY[locale][key];
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>('en');

  useEffect(() => {
    (async () => {
      try {
        const stored = await SecureStore.getItemAsync(LOCALE_STORAGE_KEY);
        if (stored === 'en' || stored === 'es') {
          setLocaleState(stored);
        }
      } catch {}
    })();
  }, []);

  const setLocale = useCallback(async (next: Locale) => {
    setLocaleState(next);
    try {
      await SecureStore.setItemAsync(LOCALE_STORAGE_KEY, next);
    } catch {}
    try {
      if (isSupabaseConfigured) {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user) {
          await supabase
            .from('profiles')
            .update({ preferred_locale: next })
            .eq('id', user.id);
        }
      }
    } catch {}
  }, []);

  const t = useCallback((key: TranslationKey) => DICTIONARY[locale][key], [locale]);

  return (
    <I18nContext.Provider value={{ locale, setLocale, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
