import React, { useEffect, useRef, useState } from 'react';
import {
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { WixaricaDivider } from '../components/YollotlBrand';
import { playCountInCue, playReferenceNote, stopAudioCue } from '../lib/audioCue';
import { useI18n } from '../lib/i18n';
import {
  TIME_SIGNATURES,
  bpmToIntervalMs,
  clampBpm,
  computeTapTempoBpm,
  type TimeSignatureId,
} from '../lib/metronome';
import { midiToNoteName } from '../lib/music';
import { getLocalVocalRange } from '../lib/supabase';

export default function VocalMetronomeScreen() {
  const router = useRouter();
  const { t } = useI18n();

  const [bpm, setBpm] = useState<number>(80);
  const [timeSig, setTimeSig] = useState<TimeSignatureId>('4/4');
  const [running, setRunning] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [activeBeat, setActiveBeat] = useState<number>(0);
  const [rootMidi, setRootMidi] = useState<number>(60);

  const tapHistoryRef = useRef<number[]>([]);
  const soundEnabledRef = useRef<boolean>(true);
  soundEnabledRef.current = soundEnabled;

  const beatsPerMeasure =
    TIME_SIGNATURES.find((sig) => sig.id === timeSig)?.beatsPerMeasure ?? 4;

  useEffect(() => {
    getLocalVocalRange()
      .then((r) => {
        if (r) setRootMidi(r.comfort_root_midi);
      })
      .catch(() => {});
  }, []);

  // Auto-stop cleanly when app leaves foreground (manual resume required)
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        setRunning(false);
        stopAudioCue();
      }
    });
    return () => {
      sub.remove();
      stopAudioCue();
    };
  }, []);

  useEffect(() => {
    if (!running) {
      setActiveBeat(0);
      return;
    }

    let beat = 1;
    setActiveBeat(1);
    playCountInCue(1, soundEnabledRef.current);

    const interval = setInterval(() => {
      beat = (beat % beatsPerMeasure) + 1;
      setActiveBeat(beat);
      playCountInCue(beat, soundEnabledRef.current);
    }, bpmToIntervalMs(bpm));

    return () => {
      clearInterval(interval);
    };
  }, [running, bpm, beatsPerMeasure]);

  const handleTapTempo = () => {
    const now = Date.now();
    const next = [...tapHistoryRef.current.slice(-5), now];
    tapHistoryRef.current = next;
    const computed = computeTapTempoBpm(next);
    if (computed !== null) {
      setBpm(computed);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <WixaricaDivider />

      <View style={styles.header}>
        <Text style={styles.eyebrow}>{t('metronomeEyebrow')}</Text>
        <Text style={styles.title}>{t('metronomeTitle')}</Text>
        <Text style={styles.subtitle}>{t('metronomeSubtitle')}</Text>
      </View>

      {/* Wixarica Beat Diamonds */}
      <View style={styles.beatCard}>
        <View style={styles.beatRow}>
          {Array.from({ length: beatsPerMeasure }, (_, idx) => {
            const beatNum = idx + 1;
            const isLit = running && activeBeat === beatNum;
            const isDownbeat = beatNum === 1;
            return (
              <View
                key={beatNum}
                style={[
                  styles.beatDiamond,
                  isLit && {
                    backgroundColor: isDownbeat ? '#fbbf24' : '#4ade80',
                    borderColor: isDownbeat ? '#fbbf24' : '#4ade80',
                    transform: [{ rotate: '45deg' }, { scale: 1.18 }],
                  },
                ]}
              />
            );
          })}
        </View>
        <Text style={styles.bpmDisplay}>{bpm}</Text>
        <Text style={styles.bpmUnit}>BPM • {timeSig}</Text>
      </View>

      {/* BPM Steppers */}
      <View style={styles.stepperRow}>
        {([-5, -1, 1, 5] as const).map((delta) => (
          <Pressable
            key={delta}
            style={styles.stepBtn}
            onPress={() => setBpm((cur) => clampBpm(cur + delta))}
          >
            <Text style={styles.stepBtnText}>{delta > 0 ? `+${delta}` : delta}</Text>
          </Pressable>
        ))}
      </View>

      {/* Time Signature Selector */}
      <View style={styles.sigRow}>
        {TIME_SIGNATURES.map((sig) => {
          const selected = sig.id === timeSig;
          return (
            <Pressable
              key={sig.id}
              style={[styles.sigChip, selected && styles.sigChipActive]}
              onPress={() => setTimeSig(sig.id)}
            >
              <Text style={[styles.sigChipText, selected && styles.sigChipTextActive]}>
                {sig.id}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Quick Actions */}
      <View style={styles.quickRow}>
        <Pressable style={styles.quickBtn} onPress={handleTapTempo}>
          <Text style={styles.quickBtnText}>{t('metronomeTap')}</Text>
        </Pressable>
        <Pressable
          style={styles.quickBtn}
          onPress={() => playReferenceNote(rootMidi, 750)}
        >
          <Text style={styles.quickBtnText}>♪ {midiToNoteName(rootMidi)}</Text>
        </Pressable>
        <Pressable
          style={styles.quickBtn}
          onPress={() => setSoundEnabled((s) => !s)}
        >
          <Text style={styles.quickBtnText}>
            {soundEnabled ? '🔊' : '🔇'}
          </Text>
        </Pressable>
      </View>

      <Pressable
        style={[styles.primaryBtn, running && styles.stopBtn]}
        onPress={() => setRunning((r) => !r)}
      >
        <Text style={[styles.primaryBtnText, running && styles.stopBtnText]}>
          {running ? t('metronomeStop') : t('metronomeStart')}
        </Text>
      </Pressable>

      <Pressable
        style={styles.secondaryBtn}
        onPress={() => {
          setRunning(false);
          stopAudioCue();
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
    gap: 16,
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
  beatCard: {
    backgroundColor: '#0f172a',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 24,
    alignItems: 'center',
    gap: 14,
  },
  beatRow: { flexDirection: 'row', gap: 18, alignItems: 'center', minHeight: 34 },
  beatDiamond: {
    width: 18,
    height: 18,
    borderRadius: 3,
    borderWidth: 1.5,
    borderColor: '#334155',
    backgroundColor: '#070b16',
    transform: [{ rotate: '45deg' }],
  },
  bpmDisplay: { color: '#f8fafc', fontSize: 54, fontWeight: '800' },
  bpmUnit: { color: '#38bdf8', fontSize: 13, fontWeight: '800', letterSpacing: 1 },
  stepperRow: { flexDirection: 'row', gap: 10 },
  stepBtn: {
    flex: 1,
    backgroundColor: '#0f172a',
    borderColor: '#334155',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  stepBtnText: { color: '#f8fafc', fontSize: 15, fontWeight: '800' },
  sigRow: { flexDirection: 'row', gap: 8 },
  sigChip: {
    flex: 1,
    backgroundColor: '#0f172a',
    borderColor: '#1e293b',
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  sigChipActive: {
    borderColor: '#4ade80',
    backgroundColor: 'rgba(74, 222, 128, 0.14)',
  },
  sigChipText: { color: '#94a3b8', fontSize: 13, fontWeight: '800' },
  sigChipTextActive: { color: '#4ade80' },
  quickRow: { flexDirection: 'row', gap: 10 },
  quickBtn: {
    flex: 1,
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderColor: '#38bdf8',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  quickBtnText: { color: '#e0f2fe', fontSize: 13, fontWeight: '800' },
  primaryBtn: {
    backgroundColor: '#4ade80',
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#06101d', fontSize: 15, fontWeight: '800' },
  stopBtn: {
    backgroundColor: 'rgba(251, 113, 133, 0.16)',
    borderWidth: 1,
    borderColor: '#fb7185',
  },
  stopBtnText: { color: '#fecdd3' },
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
