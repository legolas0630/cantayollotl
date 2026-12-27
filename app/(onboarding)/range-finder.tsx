import { useState, useEffect, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import * as Permissions from 'expo-modules-core';
import { supabase } from '../../lib/supabase';

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function midiToNoteName(midi: number): string {
  const rounded = Math.round(midi);
  const name = NOTE_NAMES[((rounded % 12) + 12) % 12];
  const octave = Math.floor(rounded / 12) - 1;
  return `${name}${octave}`;
}

const STEP_MIN = 40;
const STEP_MAX = 72;
const STABILITY_MS = 800;

export default function RangeFinderScreen() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);
  const [currentMidi, setCurrentMidi] = useState<number | null>(null);
  const [stableSince, setStableSince] = useState<number | null>(null);
  const [isLocked, setIsLocked] = useState(false);
  const [ranges, setRanges] = useState<{ low: number | null; high: number | null }>({ low: null, high: null });
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const targetMidi = STEP_MIN + stepIndex;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const granted = await Permissions.requestPermissionsAsync([
          Permissions.Permissions.AUDIO_RECORDING,
        ] as any);
        if (!cancelled && (granted as any).status !== 'granted') {
          setError('Microphone permission is required.');
        }
      } catch {}
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!recording || isLocked) return;
    let timer: NodeJS.Timeout;
    const simulate = () => {
      const noise = (Math.random() - 0.5) * 2;
      const value = targetMidi + noise;
      setCurrentMidi(value);
      const now = Date.now();
      if (Math.abs(value - targetMidi) < 1.5) {
        if (!stableSince) setStableSince(now);
        else if (now - stableSince >= STABILITY_MS && !isLocked) {
          setIsLocked(true);
        }
      } else {
        setStableSince(null);
      }
      timer = setTimeout(simulate, 100);
    };
    simulate();
    return () => { clearTimeout(timer); };
  }, [recording, targetMidi, isLocked, stableSince]);

  const handleStart = async () => {
    setError(null);
    setRecording(true);
    setIsLocked(false);
    setStableSince(null);
    setCurrentMidi(null);
  };

  const handleConfirm = async () => {
    setIsLocked(false);
    setRecording(false);
    const confirmed = currentMidi != null && Math.abs(currentMidi - targetMidi) < 2;
    if (!confirmed) {
      setError(`Could not lock on ${midiToNoteName(targetMidi)}. Try again.`);
      return;
    }
    const next = { ...ranges };
    if (stepIndex === 0) next.low = targetMidi;
    if (stepIndex === STEP_MAX - STEP_MIN) next.high = targetMidi;
    setRanges(next);
    if (stepIndex >= STEP_MAX - STEP_MIN) {
      await saveRange(next.low!, next.high!);
      return;
    }
    setStableSince(null);
    setCurrentMidi(null);
    setStepIndex((i) => i + 1);
  };

  const saveRange = async (low: number, high: number) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not signed in.');
      const category = currentMidi != null && currentMidi < 55 ? 'baritone' : 'soprano';
      await supabase.from('vocal_ranges').insert({
        user_id: user.id,
        voice_category: category,
        comfort_root_midi: Math.round((low + high) / 2),
        safe_min_midi: low,
        safe_max_midi: high,
        is_active: true,
      });
      if (!cancelledRef.current) {
        router.replace('/(tabs)');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    }
  };

  const cancelledRef = { current: false };
  useEffect(() => {
    cancelledRef.current = false;
    return () => { cancelledRef.current = true; };
  }, []);

  const progress = ((stepIndex) / (STEP_MAX - STEP_MIN)) * 100;
  const isLast = stepIndex >= STEP_MAX - STEP_MIN;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>Vocal Range Finder</Text>
        <Text style={styles.title}>
          {isLast ? 'Finish' : `${midiToNoteName(targetMidi)}`}
        </Text>
        <Text style={styles.subtitle}>
          Hold steady until the 800 ms lock completes.
        </Text>
      </View>

      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${progress}%` }]} />
      </View>

      <View style={styles.meterCard}>
        <Text style={styles.meterLabel}>Detected pitch</Text>
        <Text style={styles.meterValue}>
          {currentMidi != null ? midiToNoteName(currentMidi) : '—'}
        </Text>
        {isLocked && <Text style={styles.lockedText}>LOCKED</Text>}
        {!isLocked && stableSince != null && (
          <Text style={styles.countdownText}>
            {Math.ceil((STABILITY_MS - (Date.now() - stableSince)) / 100)}00 ms
          </Text>
        )}
      </View>

      <View style={styles.controls}>
        <TouchableOpacity style={[styles.btn, styles.btnPrimary]} onPress={handleStart} disabled={recording}>
          <Text style={styles.btnText}>{recording ? 'Listening…' : 'Start Note'}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.btn, styles.btnSecondary]} onPress={handleConfirm} disabled={!isLocked || recording}>
          <Text style={styles.btnText}>{isLast ? 'Save Range' : 'Confirm Note'}</Text>
        </TouchableOpacity>
      </View>

      {ranges.low != null && ranges.high != null && !isLast && (
        <View style={styles.rangeBox}>
          <Text style={styles.rangeLabel}>Calibrated so far</Text>
          <Text style={styles.rangeValue}>
            {midiToNoteName(ranges.low)} - {midiToNoteName(ranges.high)}
          </Text>
        </View>
      )}

      {error && <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text></View>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#070b16', padding: 20 },
  header: { alignItems: 'center', marginBottom: 24 },
  eyebrow: { color: '#38bdf8', fontSize: 12, fontWeight: '700', letterSpacing: 1.5, textTransform: 'uppercase' },
  title: { color: '#f8fafc', fontSize: 40, fontWeight: '800', marginTop: 8 },
  subtitle: { color: '#94a3b8', fontSize: 14, marginTop: 6, textAlign: 'center' },
  progressTrack: { width: '100%', height: 6, backgroundColor: '#0f172a', borderRadius: 3, marginBottom: 24, borderWidth: 1, borderColor: '#1e293b' },
  progressFill: { height: 6, backgroundColor: '#4ade80', borderRadius: 3 },
  meterCard: { backgroundColor: '#0f172a', borderRadius: 16, borderWidth: 1, borderColor: '#1e293b', padding: 32, alignItems: 'center', marginBottom: 24 },
  meterLabel: { color: '#94a3b8', fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 },
  meterValue: { color: '#f8fafc', fontSize: 48, fontWeight: '800' },
  lockedText: { color: '#4ade80', fontSize: 14, fontWeight: '800', marginTop: 8 },
  countdownText: { color: '#38bdf8', fontSize: 14, fontWeight: '700', marginTop: 8 },
  controls: { gap: 12, marginBottom: 20 },
  btn: { borderRadius: 12, paddingVertical: 16, alignItems: 'center', width: '100%' },
  btnPrimary: { backgroundColor: '#4ade80' },
  btnSecondary: { borderWidth: 1, borderColor: '#334155', backgroundColor: '#0f172a' },
  btnText: { fontSize: 15, fontWeight: '800', color: btnTextColor() },
  rangeBox: { backgroundColor: '#0f172a', borderRadius: 12, borderWidth: 1, borderColor: '#1e293b', padding: 16, alignItems: 'center' },
  rangeLabel: { color: '#94a3b8', fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 6 },
  rangeValue: { color: '#f8fafc', fontSize: 20, fontWeight: '800' },
  errorBox: { backgroundColor: 'rgba(244, 63, 94, 0.15)', borderColor: '#fb7185', borderWidth: 1, borderRadius: 12, padding: 12 },
  errorText: { color: '#fecdd3', fontSize: 13 },
});

function btnTextColor() {
  return '#06101d';
}
