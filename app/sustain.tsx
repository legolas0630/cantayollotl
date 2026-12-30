import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import { playLockHaptic, playReferenceNote, stopAudioCue } from '../lib/audioCue';
import { subscribeAudioRoute, type AudioRouteInfo } from '../lib/audioRoute';
import { useI18n } from '../lib/i18n';
import { midiToCentsOffset, midiToNoteName } from '../lib/music';
import { PitchEngine } from '../lib/pitchEngine';
import {
  getLocalVocalRange,
  isSupabaseConfigured,
  saveSessionWithOfflineFallback,
  supabase,
} from '../lib/supabase';
import {
  VOWEL_CUES,
  analyzeSustainFrames,
  type SustainAnalysis,
  type SustainFrame,
  type VowelCue,
} from '../lib/sustainAnalytics';

export default function LongToneSustainScreen() {
  const router = useRouter();
  const { locale, t } = useI18n();

  const [vowel, setVowel] = useState<VowelCue>(VOWEL_CUES[0]!);
  const [targetMidi, setTargetMidi] = useState<number>(60);
  const [liveMidi, setLiveMidi] = useState<number | null>(null);
  const [isHolding, setIsHolding] = useState<boolean>(false);
  const [wasInterrupted, setWasInterrupted] = useState<boolean>(false);
  const [resetKey, setResetKey] = useState<number>(0);
  const [analysis, setAnalysis] = useState<SustainAnalysis | null>(null);
  const [liveElapsedSec, setLiveElapsedSec] = useState<number>(0);
  const [audioRoute, setAudioRoute] = useState<AudioRouteInfo>({
    hasHighLatency: false,
    routeName: 'Built-in Mic',
    routeType: 'built-in',
  });

  const isRunningSv = useSharedValue(false);
  const engineRef = useRef<PitchEngine | null>(null);
  const targetMidiRef = useRef<number>(60);
  const framesRef = useRef<SustainFrame[]>([]);
  const startedAtRef = useRef<number>(0);

  targetMidiRef.current = targetMidi;

  useEffect(() => {
    return subscribeAudioRoute((info) => setAudioRoute(info));
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      let root = 60;
      try {
        if (isSupabaseConfigured) {
          const {
            data: { user },
          } = await supabase.auth.getUser();
          if (user) {
            const { data: range } = await supabase
              .from('vocal_ranges')
              .select('comfort_root_midi')
              .eq('user_id', user.id)
              .eq('is_active', true)
              .maybeSingle();
            if (range) root = range.comfort_root_midi;
          }
        }
      } catch {}

      if (root === 60) {
        const local = await getLocalVocalRange();
        if (local) root = local.comfort_root_midi;
      }

      if (active) setTargetMidi(root);
    })();

    return () => {
      active = false;
    };
  }, []);

  const stopEngine = useCallback(() => {
    stopAudioCue();
    engineRef.current?.stop();
    isRunningSv.value = false;
    setIsHolding(false);
  }, [isRunningSv]);

  useEffect(() => {
    const engine = new PitchEngine(
      {
        onFrame: (frame) => {
          setLiveMidi(frame.midi);
          framesRef.current.push({
            timestampMs: frame.timestampMs,
            detectedMidi: frame.midi,
            targetMidi: targetMidiRef.current,
          });
          setLiveElapsedSec((frame.timestampMs - startedAtRef.current) / 1000);
        },
        onInterrupted: () => {
          stopAudioCue();
          isRunningSv.value = false;
          setIsHolding(false);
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

  const handleStart = () => {
    framesRef.current = [];
    startedAtRef.current = Date.now();
    setAnalysis(null);
    setLiveElapsedSec(0);
    setWasInterrupted(false);
    setResetKey((k) => k + 1);
    setIsHolding(true);
    engineRef.current?.start();
  };

  const handleFinish = async () => {
    stopEngine();
    const result = analyzeSustainFrames(framesRef.current, 25);
    setAnalysis(result);
    playLockHaptic();
    if (result.voicedFrames > 0) {
      await saveSessionWithOfflineFallback({
        exercise_id: `sustain-vowel-${vowel.id}`,
        score: result.stabilityPercent,
        scored_frames: result.voicedFrames,
        avg_abs_cents: Math.abs(result.meanCentsOffset),
      });
    }
  };

  const width = Dimensions.get('window').width;
  const cents = liveMidi != null ? midiToCentsOffset(liveMidi, targetMidi) : null;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <WixaricaDivider />

      <View style={styles.header}>
        <Text style={styles.eyebrow}>{t('sustainEyebrow')}</Text>
        <Text style={styles.title}>{t('sustainTitle')}</Text>
        <Text style={styles.subtitle}>{t('sustainSubtitle')}</Text>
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
          <Pressable style={styles.resumeChip} onPress={handleStart}>
            <Text style={styles.resumeChipText}>{t('resume')}</Text>
          </Pressable>
        </View>
      )}

      {/* Vowel resonance selector */}
      <View style={styles.vowelCard}>
        <View style={styles.vowelRow}>
          {VOWEL_CUES.map((v) => {
            const active = v.id === vowel.id;
            return (
              <Pressable
                key={v.id}
                style={[styles.vowelChip, active && styles.vowelChipActive]}
                onPress={() => setVowel(v)}
                disabled={isHolding}
              >
                <Text style={[styles.vowelChipText, active && styles.vowelChipTextActive]}>
                  {v.symbol}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.vowelTip}>{vowel.tip[locale]}</Text>
      </View>

      {/* Pitch target selector + Hear Note */}
      <View style={styles.pitchControlRow}>
        <Pressable
          style={styles.stepBtn}
          disabled={isHolding}
          onPress={() => setTargetMidi((m) => Math.max(36, m - 1))}
        >
          <Text style={styles.stepBtnText}>−1</Text>
        </Pressable>
        <Pressable
          style={styles.noteCenterBtn}
          onPress={() => playReferenceNote(targetMidi, 800)}
        >
          <Text style={styles.noteCenterText}>♪ {midiToNoteName(targetMidi)}</Text>
        </Pressable>
        <Pressable
          style={styles.stepBtn}
          disabled={isHolding}
          onPress={() => setTargetMidi((m) => Math.min(84, m + 1))}
        >
          <Text style={styles.stepBtnText}>+1</Text>
        </Pressable>
      </View>

      <PitchRibbon
        width={width - 40}
        height={180}
        pitch={isHolding ? liveMidi : null}
        targetMidi={targetMidi}
        phase={isHolding ? 'recording' : wasInterrupted ? 'paused' : 'done'}
        resetKey={resetKey}
      />

      <TuningMeter cents={isHolding ? cents : null} />

      <View style={styles.timerBox}>
        <Text style={styles.timerVal}>{liveElapsedSec.toFixed(1)}s</Text>
      </View>

      {analysis && (
        <View style={styles.resultRow}>
          <View style={styles.resultBox}>
            <Text style={styles.resultNum}>{(analysis.longestSteadyMs / 1000).toFixed(1)}s</Text>
            <Text style={styles.resultLabel}>{t('sustainLongest')}</Text>
          </View>
          <View style={styles.resultBox}>
            <Text style={[styles.resultNum, { color: '#38bdf8' }]}>
              {analysis.stabilityPercent}%
            </Text>
            <Text style={styles.resultLabel}>{t('sustainStability')}</Text>
          </View>
          <View style={styles.resultBox}>
            <Text style={[styles.resultNum, { color: '#fbbf24' }]}>
              ±{analysis.stdDevCents}c
            </Text>
            <Text style={styles.resultLabel}>{t('sustainDrift')}</Text>
          </View>
        </View>
      )}

      <Pressable
        style={[styles.primaryBtn, isHolding && styles.finishBtn]}
        onPress={isHolding ? handleFinish : handleStart}
      >
        <Text style={[styles.primaryBtnText, isHolding && styles.finishBtnText]}>
          {isHolding ? t('sustainFinish') : t('sustainStart')}
        </Text>
      </Pressable>

      <Pressable
        style={styles.secondaryBtn}
        onPress={() => {
          stopEngine();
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
  resumeChip: {
    backgroundColor: '#4ade80',
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 9,
  },
  resumeChipText: { color: '#06101d', fontWeight: '800', fontSize: 14 },
  vowelCard: {
    backgroundColor: '#0f172a',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 12,
    gap: 8,
  },
  vowelRow: { flexDirection: 'row', gap: 8 },
  vowelChip: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#070b16',
    paddingVertical: 9,
    alignItems: 'center',
  },
  vowelChipActive: {
    borderColor: '#4ade80',
    backgroundColor: 'rgba(74, 222, 128, 0.16)',
  },
  vowelChipText: { color: '#cbd5e1', fontSize: 13, fontWeight: '800' },
  vowelChipTextActive: { color: '#4ade80' },
  vowelTip: { color: '#94a3b8', fontSize: 12, textAlign: 'center', lineHeight: 17 },
  pitchControlRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  stepBtn: {
    backgroundColor: '#0f172a',
    borderColor: '#334155',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 18,
  },
  stepBtnText: { color: '#e2e8f0', fontSize: 15, fontWeight: '800' },
  noteCenterBtn: {
    flex: 1,
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
    borderColor: '#38bdf8',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  noteCenterText: { color: '#e0f2fe', fontSize: 16, fontWeight: '800' },
  timerBox: { alignItems: 'center' },
  timerVal: { color: '#f8fafc', fontSize: 32, fontWeight: '800' },
  resultRow: { flexDirection: 'row', gap: 10 },
  resultBox: {
    flex: 1,
    backgroundColor: '#0f172a',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
    paddingVertical: 12,
    alignItems: 'center',
    gap: 2,
  },
  resultNum: { color: '#4ade80', fontSize: 18, fontWeight: '800' },
  resultLabel: { color: '#94a3b8', fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  primaryBtn: {
    backgroundColor: '#4ade80',
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#06101d', fontSize: 15, fontWeight: '800' },
  finishBtn: {
    backgroundColor: 'rgba(251, 191, 36, 0.16)',
    borderWidth: 1,
    borderColor: '#fbbf24',
  },
  finishBtnText: { color: '#fde68a' },
  secondaryBtn: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#0f172a',
    paddingVertical: 13,
    alignItems: 'center',
  },
  secondaryBtnText: { color: '#e2e8f0', fontSize: 14, fontWeight: '700' },
});
