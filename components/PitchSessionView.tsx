import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSharedValue } from 'react-native-reanimated';
import { PitchRibbon, type SessionPhase } from './PitchRibbon';
import { TuningMeter } from './TuningMeter';
import {
  playCountInCue,
  playReferenceNote,
  stopAudioCue,
} from '../lib/audioCue';
import { subscribeAudioRoute, type AudioRouteInfo } from '../lib/audioRoute';
import { getExerciseById } from '../lib/exercises';
import { useI18n } from '../lib/i18n';
import {
  midiToCentsOffset,
  midiToNoteName,
  scorePitchFrames,
  transposeSequence,
  type PitchScoreFrame,
  type SessionScoreSummary,
} from '../lib/music';
import { PitchEngine } from '../lib/pitchEngine';
import {
  flushOfflineQueue,
  getLocalVocalRange,
  isSupabaseConfigured,
  saveCheckinWithOfflineFallback,
  saveSessionWithOfflineFallback,
  supabase,
} from '../lib/supabase';

export interface PitchSessionViewProps {
  exerciseId: string;
  onSessionComplete?: (summary: SessionScoreSummary) => void;
}

type ThroatStatus = 'comfortable' | 'dry' | 'strained';

export function PitchSessionView({ exerciseId, onSessionComplete }: PitchSessionViewProps) {
  const router = useRouter();
  const { locale, t } = useI18n();
  const exercise = useMemo(() => getExerciseById(exerciseId), [exerciseId]);

  const [phase, setPhase] = useState<SessionPhase>('count-in');
  const [beat, setBeat] = useState<number>(1);
  const [noteIndex, setNoteIndex] = useState<number>(0);
  const [pitch, setPitch] = useState<number | null>(null);
  const [scoredCount, setScoredCount] = useState<number>(0);
  const [summary, setSummary] = useState<SessionScoreSummary | null>(null);
  const [sessionSyncState, setSessionSyncState] = useState<'idle' | 'synced' | 'offline'>('idle');
  const [resetKey, setResetKey] = useState<number>(0);
  const [cueSoundEnabled, setCueSoundEnabled] = useState<boolean>(true);
  const [sequence, setSequence] = useState<number[]>(() =>
    transposeSequence(exercise.semitoneOffsets, 60)
  );
  const [audioRoute, setAudioRoute] = useState<AudioRouteInfo>({
    hasHighLatency: false,
    routeName: 'Built-in Mic',
    routeType: 'built-in',
  });
  const [engineSource, setEngineSource] = useState<'native-yin' | 'practice-sim'>('practice-sim');

  // Post-session Throat Check-in state
  const [throatStatus, setThroatStatus] = useState<ThroatStatus>('comfortable');
  const [throatNotes, setThroatNotes] = useState('');
  const [isSavingCheckin, setIsSavingCheckin] = useState(false);
  const [checkinResult, setCheckinResult] = useState<string | null>(null);

  const isRunningSv = useSharedValue(false);
  const engineRef = useRef<PitchEngine | null>(null);
  const phaseRef = useRef<SessionPhase>('count-in');
  const targetMidiRef = useRef<number>(60);
  const framesRef = useRef<PitchScoreFrame[]>([]);
  const phaseStartMsRef = useRef<number>(Date.now());
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastCuedBeatRef = useRef<number>(0);
  const cueSoundEnabledRef = useRef<boolean>(true);

  phaseRef.current = phase;
  cueSoundEnabledRef.current = cueSoundEnabled;
  const currentTargetMidi = sequence[noteIndex] ?? sequence[0] ?? 60;
  targetMidiRef.current = currentTargetMidi;

  const msPerBeat = (60 / exercise.bpm) * 1000;
  const totalRecordingMs = msPerBeat * exercise.beatsPerNote * sequence.length;

  // Load singer's calibrated vocal range (Supabase -> local fallback -> C4 default)
  useEffect(() => {
    let active = true;
    (async () => {
      let root = 60;
      let safeMin = 48;
      let safeMax = 76;

      try {
        if (isSupabaseConfigured) {
          const {
            data: { user },
          } = await supabase.auth.getUser();
          if (user) {
            const { data: range } = await supabase
              .from('vocal_ranges')
              .select('comfort_root_midi, safe_min_midi, safe_max_midi')
              .eq('user_id', user.id)
              .eq('is_active', true)
              .maybeSingle();
            if (range) {
              root = range.comfort_root_midi;
              safeMin = range.safe_min_midi;
              safeMax = range.safe_max_midi;
            }
          }
        }
      } catch {
        // Fallback to local range below
      }

      if (root === 60) {
        const local = await getLocalVocalRange();
        if (local) {
          root = local.comfort_root_midi;
          safeMin = local.safe_min_midi;
          safeMax = local.safe_max_midi;
        }
      }

      if (active) {
        setSequence(transposeSequence(exercise.semitoneOffsets, root, safeMin, safeMax));
      }
    })();

    return () => {
      active = false;
    };
  }, [exercise]);

  // Subscribe to Bluetooth / high-latency audio route updates
  useEffect(() => {
    return subscribeAudioRoute((info) => {
      setAudioRoute(info);
    });
  }, []);

  const stopSessionEngine = useCallback(() => {
    if (timerRef.current !== null) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    stopAudioCue();
    engineRef.current?.stop();
    isRunningSv.value = false;
  }, [isRunningSv]);

  const finishSession = useCallback(async () => {
    stopSessionEngine();
    const computed = scorePitchFrames(framesRef.current);
    setSummary(computed);
    setPhase('done');
    onSessionComplete?.(computed);

    const { synced } = await saveSessionWithOfflineFallback({
      exercise_id: exercise.id,
      score: computed.score,
      scored_frames: computed.scoredFrames,
      avg_abs_cents: computed.averageAbsCents,
    });
    setSessionSyncState(synced ? 'synced' : 'offline');
  }, [exercise.id, onSessionComplete, stopSessionEngine]);

  // Initialize PitchEngine once per session
  useEffect(() => {
    const engine = new PitchEngine(
      {
        onFrame: (frame) => {
          setEngineSource(frame.source);
          // Count-in frames are strictly NEVER scored
          if (phaseRef.current !== 'recording') return;

          setPitch(frame.midi);
          framesRef.current.push({
            detectedMidi: frame.midi,
            targetMidi: targetMidiRef.current,
            isCountIn: false,
          });
          setScoredCount(framesRef.current.length);
        },
        onInterrupted: () => {
          if (timerRef.current !== null) {
            clearInterval(timerRef.current);
            timerRef.current = null;
          }
          stopAudioCue();
          isRunningSv.value = false;
          setPhase('paused');
        },
      },
      {
        isRunningSv,
        getTargetMidi: () => targetMidiRef.current,
        frameIntervalMs: 33,
      }
    );

    engineRef.current = engine;
    return () => {
      stopSessionEngine();
    };
  }, [isRunningSv, stopSessionEngine]);

  // Drive count-in beats (with metronome & haptic cues) and recording timeline
  useEffect(() => {
    if (phase !== 'count-in' && phase !== 'recording') {
      return;
    }

    phaseStartMsRef.current = Date.now();
    if (phase === 'recording') {
      engineRef.current?.start();
    } else {
      // Ensure engine stays stopped during count-in so zero count-in frames are scored
      engineRef.current?.stop();
      isRunningSv.value = false;
      lastCuedBeatRef.current = 1;
      playCountInCue(1, cueSoundEnabledRef.current);
    }

    timerRef.current = setInterval(() => {
      const elapsed = Date.now() - phaseStartMsRef.current;

      if (phase === 'count-in') {
        const currentBeat = Math.floor(elapsed / msPerBeat) + 1;
        if (currentBeat <= exercise.countInBeats) {
          setBeat(currentBeat);
          if (currentBeat !== lastCuedBeatRef.current) {
            lastCuedBeatRef.current = currentBeat;
            playCountInCue(currentBeat, cueSoundEnabledRef.current);
          }
        } else {
          if (timerRef.current !== null) {
            clearInterval(timerRef.current);
            timerRef.current = null;
          }
          setBeat(0);
          setNoteIndex(0);
          setPhase('recording');
        }
      } else if (phase === 'recording') {
        const noteDurationMs = msPerBeat * exercise.beatsPerNote;
        const nextIdx = Math.min(
          sequence.length - 1,
          Math.floor(elapsed / noteDurationMs)
        );
        setNoteIndex(nextIdx);

        if (elapsed >= totalRecordingMs) {
          void finishSession();
        }
      }
    }, 50);

    return () => {
      if (timerRef.current !== null) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [
    phase,
    msPerBeat,
    exercise.countInBeats,
    exercise.beatsPerNote,
    sequence.length,
    totalRecordingMs,
    finishSession,
    isRunningSv,
  ]);

  const handleRestart = () => {
    stopSessionEngine();
    framesRef.current = [];
    setScoredCount(0);
    setSummary(null);
    setPitch(null);
    setBeat(1);
    setNoteIndex(0);
    setSessionSyncState('idle');
    setCheckinResult(null);
    setThroatNotes('');
    setThroatStatus('comfortable');
    setResetKey((k) => k + 1);
    setPhase('count-in');
  };

  const handleManualResume = () => {
    // Resume always begins cleanly with a 4-beat count-in (never silently resumes mid-frame)
    setBeat(1);
    setPhase('count-in');
  };

  const handleSaveThroatCheckin = async () => {
    setIsSavingCheckin(true);
    try {
      const { synced } = await saveCheckinWithOfflineFallback({
        throat_status: throatStatus,
        notes: throatNotes.trim() || `post-session (${exercise.id})`,
      });
      if (synced) {
        await flushOfflineQueue();
        setCheckinResult(t('throatSavedOnline'));
      } else {
        setCheckinResult(t('throatSavedOffline'));
      }
    } finally {
      setIsSavingCheckin(false);
    }
  };

  const width = Dimensions.get('window').width;
  const centsOffset =
    pitch !== null ? midiToCentsOffset(pitch, currentTargetMidi) : null;

  const phaseTitle =
    phase === 'count-in'
      ? t('sessionGetReady')
      : phase === 'recording'
        ? t('sessionSingNow')
        : phase === 'paused'
          ? t('sessionPaused')
          : t('sessionComplete');

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>
          {exercise.loteriaNumeral} • {exercise.loteriaTitle[locale]} • {exercise.id}
        </Text>
        <Text style={styles.title}>{phaseTitle}</Text>
        <Text style={styles.modeTag}>
          {engineSource === 'native-yin' ? t('nativeYinBadge') : t('practiceSimBadge')}
        </Text>
      </View>

      {audioRoute.hasHighLatency && (
        <View style={styles.warningBanner}>
          <Text style={styles.warningText}>
            {audioRoute.routeName}: {t('highLatencyBanner')}
          </Text>
        </View>
      )}

      {/* Reference Tone & Cue Sound controls */}
      <View style={styles.audioActionRow}>
        <Pressable
          style={styles.cuePill}
          onPress={() => playReferenceNote(currentTargetMidi, 750)}
        >
          <Text style={styles.cuePillText}>
            ♪ {t('hearNote')} ({midiToNoteName(currentTargetMidi)})
          </Text>
        </Pressable>
        <Pressable
          style={[styles.cuePill, !cueSoundEnabled && styles.cuePillMuted]}
          onPress={() => setCueSoundEnabled((v) => !v)}
        >
          <Text style={styles.cuePillText}>
            {cueSoundEnabled ? t('soundOn') : t('soundOff')}
          </Text>
        </Pressable>
      </View>

      {/* Sequence Note Stepper (for multi-note exercises) */}
      {sequence.length > 1 && (
        <View style={styles.seqRow}>
          {sequence.map((midi, idx) => {
            const isCurrent = idx === noteIndex && phase === 'recording';
            const isPassed = idx < noteIndex && phase === 'recording';
            return (
              <View
                key={`${midi}-${idx}`}
                style={[
                  styles.seqPill,
                  isCurrent && styles.seqPillActive,
                  isPassed && styles.seqPillDone,
                ]}
              >
                <Text
                  style={[
                    styles.seqPillText,
                    isCurrent && styles.seqPillTextActive,
                  ]}
                >
                  {midiToNoteName(midi)}
                </Text>
              </View>
            );
          })}
        </View>
      )}

      <View style={styles.ribbonWrap}>
        <PitchRibbon
          width={width - 40}
          height={200}
          pitch={pitch}
          targetMidi={currentTargetMidi}
          phase={phase}
          resetKey={resetKey}
        />
      </View>

      <TuningMeter cents={phase === 'recording' ? centsOffset : null} />

      <View style={styles.meterRow}>
        <View style={styles.meterBox}>
          <Text style={styles.meterLabel}>{t('beat')}</Text>
          <Text style={styles.meterValue}>
            {phase === 'count-in' ? `${beat}/${exercise.countInBeats}` : '—'}
          </Text>
        </View>
        <View style={styles.meterBox}>
          <Text style={styles.meterLabel}>{t('pitch')}</Text>
          <Text style={styles.meterValue}>
            {pitch != null ? midiToNoteName(pitch) : midiToNoteName(currentTargetMidi)}
          </Text>
        </View>
        <View style={styles.meterBox}>
          <Text style={styles.meterLabel}>{t('cents')}</Text>
          <Text style={styles.meterValue}>
            {centsOffset != null ? `${centsOffset > 0 ? '+' : ''}${centsOffset}c` : '—'}
          </Text>
        </View>
      </View>

      <View style={styles.subMetricRow}>
        <Text style={styles.subMetricText}>
          {t('framesScored')}: <Text style={styles.subMetricStrong}>{scoredCount}</Text>
        </Text>
        <Text style={styles.subMetricText}>
          Target: <Text style={styles.subMetricStrong}>{midiToNoteName(currentTargetMidi)}</Text>
        </Text>
      </View>

      {phase === 'paused' && (
        <View style={styles.interruptCard}>
          <Text style={styles.interruptText}>{t('sessionInterruptedHint')}</Text>
          <Pressable style={[styles.btn, styles.btnPrimary]} onPress={handleManualResume}>
            <Text style={styles.btnPrimaryText}>{t('resume')}</Text>
          </Pressable>
        </View>
      )}

      {phase === 'done' && summary && (
        <View style={styles.summaryCard}>
          <Text style={styles.scoreLabel}>{t('sessionScore')}</Text>
          <Text style={styles.scoreValue}>{summary.score}%</Text>
          <Text style={styles.scoreMeta}>
            {summary.inTuneFrames}/{summary.scoredFrames} in-tune • avg ±{summary.averageAbsCents}c
          </Text>
          <Text
            style={[
              styles.syncPill,
              sessionSyncState === 'offline' ? styles.syncPillOffline : styles.syncPillOnline,
            ]}
          >
            {sessionSyncState === 'offline'
              ? 'Buffered offline in SecureStore'
              : 'Synced to Supabase'}
          </Text>
        </View>
      )}

      {phase === 'done' && (
        <View style={styles.throatCard}>
          <Text style={styles.throatTitle}>{t('throatTitle')}</Text>
          <Text style={styles.throatPrompt}>{t('throatPrompt')}</Text>
          <View style={styles.chipRow}>
            {(
              [
                { id: 'comfortable', label: t('throatComfortable') },
                { id: 'dry', label: t('throatDry') },
                { id: 'strained', label: t('throatStrained') },
              ] as const
            ).map((opt) => (
              <Pressable
                key={opt.id}
                style={[
                  styles.statusChip,
                  throatStatus === opt.id && styles.statusChipActive,
                ]}
                onPress={() => setThroatStatus(opt.id)}
              >
                <Text
                  style={[
                    styles.statusChipText,
                    throatStatus === opt.id && styles.statusChipTextActive,
                  ]}
                >
                  {opt.label}
                </Text>
              </Pressable>
            ))}
          </View>

          <TextInput
            value={throatNotes}
            onChangeText={setThroatNotes}
            placeholder="Optional vocal notes…"
            placeholderTextColor="#64748b"
            style={styles.notesInput}
          />

          <Pressable
            style={[styles.btn, styles.btnPrimary, isSavingCheckin && styles.btnDisabled]}
            disabled={isSavingCheckin}
            onPress={handleSaveThroatCheckin}
          >
            {isSavingCheckin ? (
              <ActivityIndicator color="#06101d" />
            ) : (
              <Text style={styles.btnPrimaryText}>{t('throatSubmit')}</Text>
            )}
          </Pressable>

          {checkinResult && <Text style={styles.checkinSavedText}>{checkinResult}</Text>}
        </View>
      )}

      <View style={styles.controls}>
        <Pressable
          style={[
            styles.btn,
            styles.btnSecondary,
            (phase === 'count-in' || phase === 'recording') && styles.btnDisabled,
          ]}
          onPress={handleRestart}
          disabled={phase === 'count-in' || phase === 'recording'}
        >
          <Text style={styles.btnSecondaryText}>{t('restart')}</Text>
        </Pressable>

        <Pressable
          style={[styles.btn, styles.btnSecondary]}
          onPress={() => {
            stopSessionEngine();
            router.replace('/(tabs)');
          }}
        >
          <Text style={styles.btnSecondaryText}>{t('backHome')}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: '#070b16',
    padding: 20,
    paddingTop: 48,
    paddingBottom: 40,
    gap: 12,
  },
  header: { alignItems: 'center', gap: 4 },
  eyebrow: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  title: { color: '#f8fafc', fontSize: 26, fontWeight: '800', textAlign: 'center' },
  modeTag: { color: '#94a3b8', fontSize: 12, fontWeight: '600' },
  warningBanner: {
    backgroundColor: 'rgba(251, 191, 36, 0.14)',
    borderColor: '#fbbf24',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  warningText: { color: '#fde68a', fontSize: 12, textAlign: 'center', lineHeight: 18 },
  audioActionRow: { flexDirection: 'row', gap: 8, justifyContent: 'center', flexWrap: 'wrap' },
  cuePill: {
    backgroundColor: '#0f172a',
    borderColor: '#38bdf8',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  cuePillMuted: { borderColor: '#334155', opacity: 0.75 },
  cuePillText: { color: '#e0f2fe', fontSize: 12, fontWeight: '700' },
  seqRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' },
  seqPill: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#1e293b',
    backgroundColor: '#0f172a',
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  seqPillActive: {
    borderColor: '#4ade80',
    backgroundColor: 'rgba(74, 222, 128, 0.16)',
  },
  seqPillDone: { borderColor: '#334155', opacity: 0.55 },
  seqPillText: { color: '#94a3b8', fontSize: 11, fontWeight: '700' },
  seqPillTextActive: { color: '#4ade80' },
  ribbonWrap: { alignItems: 'center' },
  meterRow: { flexDirection: 'row', gap: 10 },
  meterBox: {
    flex: 1,
    backgroundColor: '#0f172a',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 12,
    alignItems: 'center',
    gap: 4,
  },
  meterLabel: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  meterValue: { color: '#f8fafc', fontSize: 18, fontWeight: '800' },
  subMetricRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  subMetricText: { color: '#94a3b8', fontSize: 13 },
  subMetricStrong: { color: '#e2e8f0', fontWeight: '700' },
  interruptCard: {
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderColor: '#38bdf8',
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 12,
  },
  interruptText: { color: '#e0f2fe', fontSize: 13, textAlign: 'center', lineHeight: 19 },
  summaryCard: {
    backgroundColor: '#0f172a',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 18,
    alignItems: 'center',
    gap: 6,
  },
  scoreLabel: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  scoreValue: { color: '#4ade80', fontSize: 36, fontWeight: '800' },
  scoreMeta: { color: '#cbd5e1', fontSize: 13 },
  syncPill: { fontSize: 12, fontWeight: '700', marginTop: 4 },
  syncPillOnline: { color: '#4ade80' },
  syncPillOffline: { color: '#fbbf24' },
  throatCard: {
    backgroundColor: '#0f172a',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 16,
    gap: 10,
  },
  throatTitle: { color: '#f8fafc', fontSize: 17, fontWeight: '800' },
  throatPrompt: { color: '#94a3b8', fontSize: 13 },
  chipRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  statusChip: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#070b16',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  statusChipActive: {
    borderColor: '#4ade80',
    backgroundColor: 'rgba(74, 222, 128, 0.14)',
  },
  statusChipText: { color: '#cbd5e1', fontSize: 12, fontWeight: '700' },
  statusChipTextActive: { color: '#4ade80' },
  notesInput: {
    backgroundColor: '#070b16',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#f8fafc',
    fontSize: 14,
  },
  checkinSavedText: { color: '#4ade80', fontSize: 13, fontWeight: '600', textAlign: 'center' },
  controls: { gap: 10 },
  btn: { borderRadius: 12, paddingVertical: 14, alignItems: 'center', width: '100%' },
  btnPrimary: { backgroundColor: '#4ade80' },
  btnPrimaryText: { fontSize: 15, fontWeight: '800', color: '#06101d' },
  btnSecondary: {
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#0f172a',
  },
  btnSecondaryText: { fontSize: 15, fontWeight: '700', color: '#e2e8f0' },
  btnDisabled: { opacity: 0.5 },
});
