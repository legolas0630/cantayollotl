import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSharedValue } from 'react-native-reanimated';
import { TuningMeter } from '../../components/TuningMeter';
import { playLockHaptic, playReferenceNote, stopAudioCue } from '../../lib/audioCue';
import { subscribeAudioRoute, type AudioRouteInfo } from '../../lib/audioRoute';
import { useI18n } from '../../lib/i18n';
import { classifyVoiceCategory, midiToCentsOffset, midiToNoteName } from '../../lib/music';
import { PitchEngine } from '../../lib/pitchEngine';
import {
  isSupabaseConfigured,
  saveLocalVocalRange,
  supabase,
} from '../../lib/supabase';

const STEP_TARGETS = [48, 60, 72] as const; // C3 (low), C4 (comfort root), C5 (high)
const STABILITY_MS = 800;
const LOCK_TOLERANCE_SEMITONES = 1.5;

type RangeStep = { low: number | null; mid: number | null; high: number | null };

export default function RangeFinderScreen() {
  const router = useRouter();
  const { t } = useI18n();

  const [stepIndex, setStepIndex] = useState(0);
  const [currentMidi, setCurrentMidi] = useState<number | null>(null);
  const [lockedMidi, setLockedMidi] = useState<number | null>(null);
  const [holdProgressMs, setHoldProgressMs] = useState(0);
  const [isListening, setIsListening] = useState(false);
  const [isPausedByInterruption, setIsPausedByInterruption] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [ranges, setRanges] = useState<RangeStep>({ low: null, mid: null, high: null });
  const [error, setError] = useState<string | null>(null);
  const [audioRoute, setAudioRoute] = useState<AudioRouteInfo>({
    hasHighLatency: false,
    routeName: 'Built-in Mic',
    routeType: 'built-in',
  });

  const isRunningSv = useSharedValue(false);
  const engineRef = useRef<PitchEngine | null>(null);
  const stableSinceRef = useRef<number | null>(null);
  const highLatencyRef = useRef(false);
  const targetMidiRef = useRef<number>(STEP_TARGETS[0]);

  const targetMidi = STEP_TARGETS[stepIndex] ?? 60;
  targetMidiRef.current = targetMidi;

  useEffect(() => {
    highLatencyRef.current = audioRoute.hasHighLatency;
    if (audioRoute.hasHighLatency) {
      // Do not auto-lock range calibration while Bluetooth high-latency route is active
      stableSinceRef.current = null;
      setHoldProgressMs(0);
    }
  }, [audioRoute.hasHighLatency]);

  useEffect(() => {
    const unsubscribe = subscribeAudioRoute((info) => {
      setAudioRoute(info);
    });
    return unsubscribe;
  }, []);

  const stopEngine = useCallback(() => {
    stopAudioCue();
    engineRef.current?.stop();
    isRunningSv.value = false;
    setIsListening(false);
  }, [isRunningSv]);

  useEffect(() => {
    const engine = new PitchEngine(
      {
        onFrame: (frame) => {
          if (!frame.detected || frame.midi == null) {
            stableSinceRef.current = null;
            setHoldProgressMs(0);
            return;
          }

          setCurrentMidi(frame.midi);

          // Hard rule from AGENTS.md: avoid auto-locking calibration when hasHighLatency is true
          if (highLatencyRef.current) {
            stableSinceRef.current = null;
            setHoldProgressMs(0);
            return;
          }

          const diff = Math.abs(frame.midi - targetMidiRef.current);
          if (diff <= LOCK_TOLERANCE_SEMITONES) {
            const now = Date.now();
            if (stableSinceRef.current === null) {
              stableSinceRef.current = now;
              setHoldProgressMs(0);
            } else {
              const held = now - stableSinceRef.current;
              setHoldProgressMs(Math.min(STABILITY_MS, held));
              if (held >= STABILITY_MS) {
                const snapped = Math.round(frame.midi);
                setLockedMidi(snapped);
                playLockHaptic();
                engine.stop();
                isRunningSv.value = false;
                setIsListening(false);
              }
            }
          } else {
            stableSinceRef.current = null;
            setHoldProgressMs(0);
          }
        },
        onInterrupted: () => {
          stopAudioCue();
          isRunningSv.value = false;
          setIsListening(false);
          setIsPausedByInterruption(true);
          stableSinceRef.current = null;
          setHoldProgressMs(0);
        },
      },
      {
        isRunningSv,
        getTargetMidi: () => targetMidiRef.current,
        frameIntervalMs: 50,
      }
    );

    engineRef.current = engine;
    return () => {
      stopAudioCue();
      engine.stop();
    };
  }, [isRunningSv]);

  const handleStartListening = () => {
    setError(null);
    setLockedMidi(null);
    setCurrentMidi(null);
    setHoldProgressMs(0);
    setIsPausedByInterruption(false);
    stableSinceRef.current = null;
    setIsListening(true);
    engineRef.current?.start();
  };

  const handleRetryStep = () => {
    stopEngine();
    setLockedMidi(null);
    setCurrentMidi(null);
    setHoldProgressMs(0);
    stableSinceRef.current = null;
    setError(null);
  };

  const saveRange = async (low: number, mid: number, high: number) => {
    setIsSaving(true);
    setError(null);

    const safeMin = Math.min(low, mid, high);
    const safeMax = Math.max(low, mid, high);
    const comfortRoot = Math.min(safeMax, Math.max(safeMin, mid));
    const category = classifyVoiceCategory(comfortRoot, safeMin, safeMax);

    await saveLocalVocalRange({
      voice_category: category,
      comfort_root_midi: comfortRoot,
      safe_min_midi: safeMin,
      safe_max_midi: safeMax,
    });

    try {
      if (isSupabaseConfigured) {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user) {
          // Deactivate prior active range before inserting the new active row
          await supabase
            .from('vocal_ranges')
            .update({ is_active: false })
            .eq('user_id', user.id)
            .eq('is_active', true);

          const { error: insertError } = await supabase.from('vocal_ranges').insert({
            user_id: user.id,
            voice_category: category,
            comfort_root_midi: comfortRoot,
            safe_min_midi: safeMin,
            safe_max_midi: safeMax,
            is_active: true,
          });
          if (insertError) throw insertError;
        }
      }
      router.replace('/(tabs)');
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message} (Saved locally on device.)`
          : 'Could not sync to cloud; saved locally on device.'
      );
      router.replace('/(tabs)');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirm = async () => {
    if (lockedMidi === null || isSaving) return;
    stopEngine();

    const next: RangeStep = { ...ranges };
    if (stepIndex === 0) next.low = lockedMidi;
    if (stepIndex === 1) next.mid = lockedMidi;
    if (stepIndex === 2) next.high = lockedMidi;
    setRanges(next);

    if (stepIndex >= STEP_TARGETS.length - 1) {
      await saveRange(
        next.low ?? STEP_TARGETS[0],
        next.mid ?? STEP_TARGETS[1],
        next.high ?? STEP_TARGETS[2]
      );
      return;
    }

    setLockedMidi(null);
    setCurrentMidi(null);
    setHoldProgressMs(0);
    stableSinceRef.current = null;
    setStepIndex((prev) => prev + 1);
  };

  const stepLabels = [t('rangeStepLow'), t('rangeStepMid'), t('rangeStepHigh')];
  const progressPct = ((stepIndex + (lockedMidi !== null ? 1 : 0)) / STEP_TARGETS.length) * 100;
  const lockPct = Math.round((holdProgressMs / STABILITY_MS) * 100);
  const isLast = stepIndex >= STEP_TARGETS.length - 1;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>{t('rangeEyebrow')}</Text>
        <Text style={styles.stepPill}>{stepLabels[stepIndex]}</Text>
        <Text style={styles.title}>{midiToNoteName(targetMidi)}</Text>
        <Text style={styles.subtitle}>{t('rangeSubtitle')}</Text>
        <Pressable
          style={{
            marginTop: 6,
            backgroundColor: '#0f172a',
            borderColor: '#38bdf8',
            borderWidth: 1,
            borderRadius: 999,
            paddingHorizontal: 16,
            paddingVertical: 8,
          }}
          onPress={() => playReferenceNote(targetMidi, 850)}
        >
          <Text style={{ color: '#e0f2fe', fontSize: 13, fontWeight: '700' }}>
            ♪ {t('hearNote')} ({midiToNoteName(targetMidi)})
          </Text>
        </Pressable>
      </View>

      {audioRoute.hasHighLatency && (
        <View style={styles.warningBanner}>
          <Text style={styles.warningTitle}>{audioRoute.routeName}</Text>
          <Text style={styles.warningText}>{t('highLatencyNoAutoLock')}</Text>
        </View>
      )}

      {isPausedByInterruption && (
        <View style={styles.interruptBanner}>
          <Text style={styles.interruptText}>{t('sessionInterruptedHint')}</Text>
          <Pressable style={styles.resumeChip} onPress={handleStartListening}>
            <Text style={styles.resumeChipText}>{t('resume')}</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${Math.min(100, progressPct)}%` }]} />
      </View>

      <View style={styles.meterCard}>
        <Text style={styles.meterLabel}>{t('pitch')}</Text>
        <Text style={styles.meterValue}>
          {lockedMidi !== null
            ? midiToNoteName(lockedMidi)
            : currentMidi !== null
              ? midiToNoteName(currentMidi)
              : '—'}
        </Text>

        <View style={styles.lockBarTrack}>
          <View
            style={[
              styles.lockBarFill,
              {
                width: `${lockedMidi !== null ? 100 : lockPct}%`,
                backgroundColor: lockedMidi !== null ? '#4ade80' : '#38bdf8',
              },
            ]}
          />
        </View>

        {lockedMidi !== null ? (
          <Text style={styles.lockedText}>{t('rangeLocked')}</Text>
        ) : isListening && !audioRoute.hasHighLatency ? (
          <Text style={styles.countdownText}>
            {Math.max(0, STABILITY_MS - holdProgressMs)} ms
          </Text>
        ) : null}
      </View>

      <TuningMeter
        cents={
          currentMidi !== null ? midiToCentsOffset(currentMidi, targetMidi) : null
        }
      />

      <View style={styles.controls}>
        {lockedMidi === null ? (
          <Pressable
            style={[
              styles.btn,
              styles.btnPrimary,
              (isListening || isSaving) && styles.btnDisabled,
            ]}
            onPress={handleStartListening}
            disabled={isListening || isSaving}
          >
            <Text style={styles.btnPrimaryText}>
              {isListening ? t('rangeListening') : t('rangeStart')}
            </Text>
          </Pressable>
        ) : (
          <>
            <Pressable
              style={[styles.btn, styles.btnPrimary, isSaving && styles.btnDisabled]}
              onPress={handleConfirm}
              disabled={isSaving}
            >
              {isSaving ? (
                <ActivityIndicator color="#06101d" />
              ) : (
                <Text style={styles.btnPrimaryText}>
                  {isLast ? t('rangeSave') : t('rangeConfirm')}
                </Text>
              )}
            </Pressable>
            <Pressable style={[styles.btn, styles.btnSecondary]} onPress={handleRetryStep}>
              <Text style={styles.btnSecondaryText}>{t('restart')}</Text>
            </Pressable>
          </>
        )}
      </View>

      {(ranges.low !== null || ranges.mid !== null || ranges.high !== null) && (
        <View style={styles.rangeBox}>
          <Text style={styles.rangeLabel}>{t('calibratedRange')}</Text>
          <Text style={styles.rangeValue}>
            {ranges.low !== null ? midiToNoteName(ranges.low) : '—'} •{' '}
            {ranges.mid !== null ? midiToNoteName(ranges.mid) : '—'} •{' '}
            {ranges.high !== null ? midiToNoteName(ranges.high) : '—'}
          </Text>
        </View>
      )}

      {error && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: '#070b16',
    padding: 20,
    paddingTop: 48,
    gap: 16,
  },
  header: { alignItems: 'center', gap: 6 },
  eyebrow: {
    color: '#38bdf8',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  stepPill: {
    color: '#fbbf24',
    fontSize: 13,
    fontWeight: '700',
    marginTop: 4,
  },
  title: { color: '#f8fafc', fontSize: 44, fontWeight: '800' },
  subtitle: { color: '#94a3b8', fontSize: 14, textAlign: 'center', lineHeight: 20 },
  warningBanner: {
    backgroundColor: 'rgba(251, 191, 36, 0.14)',
    borderColor: '#fbbf24',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  warningTitle: { color: '#fbbf24', fontSize: 12, fontWeight: '800', textTransform: 'uppercase' },
  warningText: { color: '#fde68a', fontSize: 13, lineHeight: 18 },
  interruptBanner: {
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderColor: '#38bdf8',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 10,
    alignItems: 'center',
  },
  interruptText: { color: '#e0f2fe', fontSize: 13, textAlign: 'center' },
  resumeChip: {
    backgroundColor: '#4ade80',
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  resumeChipText: { color: '#06101d', fontWeight: '800', fontSize: 14 },
  progressTrack: {
    width: '100%',
    height: 8,
    backgroundColor: '#0f172a',
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#1e293b',
    overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: '#4ade80' },
  meterCard: {
    backgroundColor: '#0f172a',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 28,
    alignItems: 'center',
    gap: 10,
  },
  meterLabel: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  meterValue: { color: '#f8fafc', fontSize: 52, fontWeight: '800' },
  lockBarTrack: {
    width: '100%',
    height: 8,
    borderRadius: 4,
    backgroundColor: '#070b16',
    borderWidth: 1,
    borderColor: '#1e293b',
    overflow: 'hidden',
  },
  lockBarFill: { height: '100%' },
  lockedText: { color: '#4ade80', fontSize: 14, fontWeight: '800', letterSpacing: 1 },
  countdownText: { color: '#38bdf8', fontSize: 14, fontWeight: '700' },
  controls: { gap: 12 },
  btn: { borderRadius: 12, paddingVertical: 15, alignItems: 'center', width: '100%' },
  btnPrimary: { backgroundColor: '#4ade80' },
  btnPrimaryText: { fontSize: 15, fontWeight: '800', color: '#06101d' },
  btnSecondary: {
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#0f172a',
  },
  btnSecondaryText: { fontSize: 15, fontWeight: '700', color: '#e2e8f0' },
  btnDisabled: { opacity: 0.6 },
  rangeBox: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 14,
    alignItems: 'center',
    gap: 4,
  },
  rangeLabel: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  rangeValue: { color: '#f8fafc', fontSize: 18, fontWeight: '800' },
  errorBox: {
    backgroundColor: 'rgba(244, 63, 94, 0.15)',
    borderColor: '#fb7185',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  errorText: { color: '#fecdd3', fontSize: 13 },
});
