import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Dimensions,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSharedValue } from 'react-native-reanimated';
import { PitchRibbon } from '../components/PitchRibbon';
import { TuningMeter } from '../components/TuningMeter';
import { WixaricaDivider } from '../components/YollotlBrand';
import { playReferenceNote, stopAudioCue } from '../lib/audioCue';
import { subscribeAudioRoute, type AudioRouteInfo } from '../lib/audioRoute';
import { useI18n } from '../lib/i18n';
import { midiToCentsOffset, midiToFreq, midiToNoteName } from '../lib/music';
import { PitchEngine } from '../lib/pitchEngine';
import { buildKeyboardNotes } from '../lib/routines';
import {
  getLocalVocalRange,
  isSupabaseConfigured,
  supabase,
} from '../lib/supabase';

export default function FreeSingTunerScreen() {
  const router = useRouter();
  const { t } = useI18n();

  const [targetMidi, setTargetMidi] = useState<number>(60);
  const [safeBounds, setSafeBounds] = useState<{ root: number; min: number; max: number }>({
    root: 60,
    min: 48,
    max: 76,
  });
  const [liveMidi, setLiveMidi] = useState<number | null>(null);
  const [liveFreq, setLiveFreq] = useState<number>(0);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [wasInterrupted, setWasInterrupted] = useState<boolean>(false);
  const [resetKey, setResetKey] = useState<number>(0);
  const [audioRoute, setAudioRoute] = useState<AudioRouteInfo>({
    hasHighLatency: false,
    routeName: 'Built-in Mic',
    routeType: 'built-in',
  });

  const isRunningSv = useSharedValue(false);
  const engineRef = useRef<PitchEngine | null>(null);
  const targetMidiRef = useRef<number>(60);
  targetMidiRef.current = targetMidi;

  useEffect(() => {
    return subscribeAudioRoute((info) => setAudioRoute(info));
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      let root = 60;
      let min = 48;
      let max = 76;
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
              min = range.safe_min_midi;
              max = range.safe_max_midi;
            }
          }
        }
      } catch {}

      if (root === 60) {
        const local = await getLocalVocalRange();
        if (local) {
          root = local.comfort_root_midi;
          min = local.safe_min_midi;
          max = local.safe_max_midi;
        }
      }

      if (active) {
        setSafeBounds({ root, min, max });
        setTargetMidi(root);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const stopListening = useCallback(() => {
    stopAudioCue();
    engineRef.current?.stop();
    isRunningSv.value = false;
    setIsListening(false);
  }, [isRunningSv]);

  useEffect(() => {
    const engine = new PitchEngine(
      {
        onFrame: (frame) => {
          setLiveMidi(frame.midi);
          setLiveFreq(frame.frequency);
        },
        onInterrupted: () => {
          stopAudioCue();
          isRunningSv.value = false;
          setIsListening(false);
          setWasInterrupted(true);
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
      stopAudioCue();
      engine.stop();
    };
  }, [isRunningSv]);

  const handleToggleListening = () => {
    if (isListening) {
      stopListening();
    } else {
      setWasInterrupted(false);
      setIsListening(true);
      engineRef.current?.start();
    }
  };

  const handleSelectKey = (midi: number) => {
    setTargetMidi(midi);
    setResetKey((k) => k + 1);
    playReferenceNote(midi, 700);
  };

  const keys = useMemo(
    () => buildKeyboardNotes(safeBounds.root, safeBounds.min, safeBounds.max),
    [safeBounds]
  );

  const width = Dimensions.get('window').width;
  const cents = liveMidi != null ? midiToCentsOffset(liveMidi, targetMidi) : null;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <WixaricaDivider />

      <View style={styles.header}>
        <Text style={styles.eyebrow}>{t('tunerEyebrow')}</Text>
        <Text style={styles.title}>{t('tunerTitle')}</Text>
        <Text style={styles.subtitle}>{t('tunerSubtitle')}</Text>
      </View>

      {audioRoute.hasHighLatency && (
        <View style={styles.warningBanner}>
          <Text style={styles.warningText}>
            {audioRoute.routeName}: {t('highLatencyBanner')}
          </Text>
        </View>
      )}

      {wasInterrupted && (
        <View style={styles.interruptBanner}>
          <Text style={styles.interruptText}>{t('sessionInterruptedHint')}</Text>
          <Pressable style={styles.resumeBtn} onPress={handleToggleListening}>
            <Text style={styles.resumeBtnText}>{t('resume')}</Text>
          </Pressable>
        </View>
      )}

      <PitchRibbon
        width={width - 40}
        height={185}
        pitch={isListening ? liveMidi : null}
        targetMidi={targetMidi}
        phase={isListening ? 'recording' : wasInterrupted ? 'paused' : 'done'}
        resetKey={resetKey}
      />

      <TuningMeter cents={isListening ? cents : null} />

      <View style={styles.metricsRow}>
        <View style={styles.metricBox}>
          <Text style={styles.metricLabel}>Target</Text>
          <Text style={styles.metricVal}>{midiToNoteName(targetMidi)}</Text>
        </View>
        <View style={styles.metricBox}>
          <Text style={styles.metricLabel}>{t('pitch')}</Text>
          <Text style={styles.metricVal}>
            {isListening && liveMidi != null ? midiToNoteName(liveMidi) : '—'}
          </Text>
        </View>
        <View style={styles.metricBox}>
          <Text style={styles.metricLabel}>Hz</Text>
          <Text style={styles.metricVal}>
            {isListening && liveFreq > 0 ? liveFreq.toFixed(1) : midiToFreq(targetMidi).toFixed(1)}
          </Text>
        </View>
      </View>

      <Pressable
        style={[styles.primaryBtn, isListening && styles.pauseBtn]}
        onPress={handleToggleListening}
      >
        <Text style={[styles.primaryBtnText, isListening && styles.pauseBtnText]}>
          {isListening ? t('tunerStop') : t('tunerStart')}
        </Text>
      </Pressable>

      {/* Interactive Reference Piano Keyboard */}
      <View style={styles.pianoCard}>
        <Text style={styles.pianoLabel}>{t('tunerPianoLabel')}</Text>
        <View style={styles.keyGrid}>
          {keys.map((key) => {
            const active = key.midi === targetMidi;
            return (
              <Pressable
                key={key.midi}
                style={[
                  styles.keyBtn,
                  key.isSharp ? styles.keySharp : styles.keyNatural,
                  !key.inSafeRange && styles.keyOutOfRange,
                  active && styles.keyActive,
                ]}
                onPress={() => handleSelectKey(key.midi)}
              >
                <Text
                  style={[
                    styles.keyText,
                    active && styles.keyTextActive,
                  ]}
                >
                  {midiToNoteName(key.midi)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <Pressable
        style={styles.secondaryBtn}
        onPress={() => {
          stopListening();
          router.replace('/(tabs)');
        }}
      >
        <Text style={styles.secondaryBtnText}>{t('backHome')}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: '#070b16',
    padding: 20,
    paddingTop: 52,
    paddingBottom: 40,
    gap: 14,
  },
  header: { alignItems: 'center', gap: 4 },
  eyebrow: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  title: { color: '#f8fafc', fontSize: 28, fontWeight: '800' },
  subtitle: { color: '#94a3b8', fontSize: 13, textAlign: 'center', lineHeight: 19 },
  warningBanner: {
    backgroundColor: 'rgba(251, 191, 36, 0.14)',
    borderColor: '#fbbf24',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  warningText: { color: '#fde68a', fontSize: 12, textAlign: 'center' },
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
  resumeBtn: {
    backgroundColor: '#4ade80',
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 9,
  },
  resumeBtnText: { color: '#06101d', fontWeight: '800', fontSize: 14 },
  metricsRow: { flexDirection: 'row', gap: 10 },
  metricBox: {
    flex: 1,
    backgroundColor: '#0f172a',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 12,
    alignItems: 'center',
    gap: 4,
  },
  metricLabel: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  metricVal: { color: '#f8fafc', fontSize: 17, fontWeight: '800' },
  primaryBtn: {
    backgroundColor: '#4ade80',
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#06101d', fontSize: 15, fontWeight: '800' },
  pauseBtn: {
    backgroundColor: 'rgba(251, 191, 36, 0.16)',
    borderWidth: 1,
    borderColor: '#fbbf24',
  },
  pauseBtnText: { color: '#fde68a' },
  pianoCard: {
    backgroundColor: '#0f172a',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 14,
    gap: 10,
  },
  pianoLabel: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  keyGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  keyBtn: {
    width: '18%',
    flexGrow: 1,
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 12,
    alignItems: 'center',
  },
  keyNatural: { backgroundColor: '#111c33', borderColor: '#334155' },
  keySharp: { backgroundColor: '#070b16', borderColor: '#1e293b' },
  keyOutOfRange: { opacity: 0.5 },
  keyActive: {
    borderColor: '#4ade80',
    backgroundColor: 'rgba(74, 222, 128, 0.2)',
  },
  keyText: { color: '#e2e8f0', fontSize: 12, fontWeight: '800' },
  keyTextActive: { color: '#4ade80' },
  secondaryBtn: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#0f172a',
    paddingVertical: 14,
    alignItems: 'center',
  },
  secondaryBtnText: { color: '#e2e8f0', fontSize: 15, fontWeight: '700' },
});
