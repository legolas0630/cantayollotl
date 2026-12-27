import { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Dimensions, AppState } from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from '../../lib/supabase';
import { queueOfflineSession, queueOfflineCheckin } from '../../lib/supabase';
import { Canvas } from '@shopify/react-native-skia';
import { PitchRibbon } from '../../components/PitchRibbon';

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function midiToNoteName(midi: number): string {
  const rounded = Math.round(midi);
  const name = NOTE_NAMES[((rounded % 12) + 12) % 12];
  const octave = Math.floor(rounded / 12) - 1;
  return `${name}${octave}`;
}

const BEATS = 4;
const BPM = 60;
const MS_PER_BEAT = (60 / BPM) * 1000;

export default function PitchSingleNote04Screen() {
  const router = useRouter();
  const [phase, setPhase] = useState<'count-in' | 'recording' | 'done' | 'paused'>('count-in');
  const [highLatency, setHighLatency] = useState(false);
  const [beat, setBeat] = useState(0);
  const [score, setScore] = useState<number | null>(null);
  const [pitch, setPitch] = useState<number | null>(null);
  const [scoredFrames, setScoredFrames] = useState(0);

  const startTime = useRef<number>(0);
  const frameRef = useRef<number>(0);
  const targetMidi = 60;

  const startCountIn = useCallback(() => {
    setPhase('count-in');
    setBeat(0);
    setScore(null);
    setPitch(null);
    setScoredFrames(0);
    startTime.current = Date.now();
  }, []);

  useEffect(() => {
    let running = true;
    const tick = () => {
      if (!running) return;
      const now = Date.now();
      const elapsed = now - startTime.current;
      const beatIndex = Math.floor(elapsed / MS_PER_BEAT);
      if (beatIndex < BEATS && phase === 'count-in') {
        setBeat(beatIndex + 1);
        frameRef.current = requestAnimationFrame(tick);
      } else if (phase === 'count-in') {
        setPhase('recording');
        setBeat(0);
        startTime.current = Date.now();
        frameRef.current = requestAnimationFrame(tick);
      } else if (phase === 'recording') {
        const simPitch = targetMidi + (Math.random() - 0.5) * 2;
        setPitch(simPitch);
        if (elapsed > MS_PER_BEAT * BEATS) {
          setScoredFrames((s) => s + 1);
        }
        if (elapsed > MS_PER_BEAT * BEATS * 2) {
          setPhase('done');
          setScore(100);
          running = false;
          saveSession();
        } else {
          frameRef.current = requestAnimationFrame(tick);
        }
      }
    };
    frameRef.current = requestAnimationFrame(tick);
    return () => { running = false; cancelAnimationFrame(frameRef.current); };
  }, [phase]);

  const saveSession = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const session = { exercise_id: 'pitch-single-note-04', score, user_id: user?.id ?? '' };
      if (user) {
        await supabase.from('sessions').insert({ exercise_id: session.exercise_id, score: session.score, user_id: user.id });
      } else {
        await queueOfflineSession(session as any);
      }
    } catch {}
  };

  const handleThroatCheckin = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      await queueOfflineCheckin({ user_id: user?.id ?? '', notes: 'post-session throat check-in' } as any);
      await (await import('../../lib/supabase')).flushOfflineQueue();
    } catch {}
    router.replace('/(tabs)');
  };

  const handleRestart = () => {
    startCountIn();
  };

  const width = Dimensions.get('window').width;

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        setPhase('paused');
      }
    });
    return () => sub.remove();
  }, []);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>Session &bull; pitch-single-note-04</Text>
        <Text style={styles.title}>
          {phase === 'count-in' ? `Get ready` : phase === 'recording' ? 'Sing now' : 'Complete'}
        </Text>
      </View>

      <View style={styles.ribbonWrap}>
        {highLatency && (
          <View style={styles.warningBanner}>
            <Text style={styles.warningText}>High-latency audio route detected (Bluetooth). Timing may be affected.</Text>
          </View>
        )}
        <PitchRibbon width={width - 40} height={200} pitch={pitch} targetMidi={targetMidi} phase={phase} />
      </View>

      <View style={styles.meterRow}>
        <View style={styles.meterBox}>
          <Text style={styles.meterLabel}>Beat</Text>
          <Text style={styles.meterValue}>{phase === 'count-in' ? beat : '—'}</Text>
        </View>
        <View style={styles.meterBox}>
          <Text style={styles.meterLabel}>Pitch</Text>
          <Text style={styles.meterValue}>{pitch != null ? midiToNoteName(pitch) : '—'}</Text>
        </View>
        <View style={styles.meterBox}>
          <Text style={styles.meterLabel}>Frames scored</Text>
          <Text style={styles.meterValue}>{scoredFrames}</Text>
        </View>
      </View>

      <View style={styles.controls}>
        <TouchableOpacity style={[styles.btn, styles.btnPrimary]} onPress={handleRestart} disabled={phase === 'count-in' || phase === 'recording'}>
          <Text style={styles.btnText}>Restart</Text>
        </TouchableOpacity>
        {phase === 'paused' && (
          <TouchableOpacity style={[styles.btn, styles.btnPrimary]} onPress={() => setPhase('count-in')}>
            <Text style={styles.btnText}>Resume</Text>
          </TouchableOpacity>
        )}
        {phase === 'done' && (
          <>
            <TouchableOpacity style={[styles.btn, styles.btnSecondary]} onPress={handleThroatCheckin}>
              <Text style={styles.btnText}>Throat Check-in</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.btn, styles.btnSecondary]} onPress={() => router.replace('/(tabs)')}>
              <Text style={styles.btnText}>Back to Home</Text>
            </TouchableOpacity>
          </>
        )}
      </View>

      {phase === 'done' && score != null && (
        <View style={styles.scoreBox}>
          <Text style={styles.scoreLabel}>Session score</Text>
          <Text style={styles.scoreValue}>{score}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  warningBanner: { backgroundColor: 'rgba(251, 191, 36, 0.15)', borderColor: '#fbbf24', borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 12, width: '100%' },
  warningText: { color: '#fde68a', fontSize: 12, textAlign: 'center' },
  container: { flex: 1, backgroundColor: '#070b16', padding: 20 },
  header: { alignItems: 'center', marginBottom: 16 },
  eyebrow: { color: '#38bdf8', fontSize: 12, fontWeight: '700', letterSpacing: 1.5, textTransform: 'uppercase' },
  title: { color: '#f8fafc', fontSize: 28, fontWeight: '800', marginTop: 8 },
  ribbonWrap: { alignItems: 'center', marginVertical: 16 },
  meterRow: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  meterBox: { flex: 1, backgroundColor: '#0f172a', borderRadius: 12, borderWidth: 1, borderColor: '#1e293b', padding: 14, alignItems: 'center' },
  meterLabel: { color: '#94a3b8', fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 6 },
  meterValue: { color: '#f8fafc', fontSize: 20, fontWeight: '800' },
  controls: { gap: 12, marginBottom: 20 },
  btn: { borderRadius: 12, paddingVertical: 14, alignItems: 'center', width: '100%' },
  btnPrimary: { backgroundColor: '#4ade80' },
  btnSecondary: { borderWidth: 1, borderColor: '#334155', backgroundColor: '#0f172a' },
  btnText: { fontSize: 15, fontWeight: '800', color: '#06101d' },
  scoreBox: { backgroundColor: '#0f172a', borderRadius: 12, borderWidth: 1, borderColor: '#1e293b', padding: 16, alignItems: 'center' },
  scoreLabel: { color: '#94a3b8', fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 6 },
  scoreValue: { color: '#4ade80', fontSize: 24, fontWeight: '800' },
});
