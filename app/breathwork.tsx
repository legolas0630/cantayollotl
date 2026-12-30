import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Canvas, Circle, Path, Skia } from '@shopify/react-native-skia';
import { WixaricaDivider } from '../components/YollotlBrand';
import { playBreathPhaseHaptic, playLockHaptic } from '../lib/audioCue';
import {
  BREATH_PATTERNS,
  getBreathPatternById,
  getCycleDurationSeconds,
  resolveBreathStateAtSecond,
  type BreathPhaseKind,
} from '../lib/breathwork';
import { useI18n } from '../lib/i18n';

const CANVAS_SIZE = 220;

export default function BreathworkScreen() {
  const router = useRouter();
  const { locale, t } = useI18n();

  const [patternId, setPatternId] = useState<string>(BREATH_PATTERNS[0]!.id);
  const [running, setRunning] = useState<boolean>(false);
  const [elapsedSec, setElapsedSec] = useState<number>(0);

  const lastPhaseKeyRef = useRef<string>('');
  const pattern = useMemo(() => getBreathPatternById(patternId), [patternId]);
  const snapshot = useMemo(
    () => resolveBreathStateAtSecond(pattern, elapsedSec),
    [pattern, elapsedSec]
  );

  useEffect(() => {
    if (!running) return;
    const interval = setInterval(() => {
      setElapsedSec((prev) => prev + 0.05);
    }, 50);
    return () => clearInterval(interval);
  }, [running]);

  useEffect(() => {
    if (snapshot.completed && running) {
      setRunning(false);
      playLockHaptic();
      return;
    }
    if (!running) return;
    const phaseKey = `${snapshot.cycleIndex}-${snapshot.phaseIndex}`;
    if (phaseKey !== lastPhaseKeyRef.current) {
      lastPhaseKeyRef.current = phaseKey;
      playBreathPhaseHaptic();
    }
  }, [snapshot.completed, snapshot.cycleIndex, snapshot.phaseIndex, running]);

  const handleSelectPattern = (id: string) => {
    setRunning(false);
    setElapsedSec(0);
    lastPhaseKeyRef.current = '';
    setPatternId(id);
  };

  const handleRestart = () => {
    setRunning(false);
    setElapsedSec(0);
    lastPhaseKeyRef.current = '';
  };

  const phaseLabel = (kind: BreathPhaseKind): string => {
    switch (kind) {
      case 'inhale':
        return t('breathInhale');
      case 'hold':
        return t('breathHold');
      case 'exhale':
        return t('breathExhale');
      case 'rest':
        return t('breathRest');
    }
  };

  // Compute smooth visual expansion (0.35 min radius -> 0.88 max radius)
  let expansion = 0.4;
  if (snapshot.phase.kind === 'inhale') {
    expansion = 0.35 + snapshot.phaseProgress * 0.53;
  } else if (snapshot.phase.kind === 'hold') {
    expansion = 0.88;
  } else if (snapshot.phase.kind === 'exhale') {
    expansion = 0.88 - snapshot.phaseProgress * 0.53;
  } else {
    expansion = 0.35;
  }

  const half = CANVAS_SIZE / 2;
  const activeRadius = (half - 18) * expansion;

  const diamondPath = useMemo(() => {
    const p = Skia.Path.Make();
    const pad = 10;
    p.moveTo(half, pad);
    p.lineTo(CANVAS_SIZE - pad, half);
    p.lineTo(half, CANVAS_SIZE - pad);
    p.lineTo(pad, half);
    p.close();
    return p;
  }, [half]);

  const ringColor =
    snapshot.phase.kind === 'inhale'
      ? '#4ade80'
      : snapshot.phase.kind === 'hold'
        ? '#fbbf24'
        : snapshot.phase.kind === 'exhale'
          ? '#38bdf8'
          : '#94a3b8';

  const totalSec = getCycleDurationSeconds(pattern) * pattern.recommendedCycles;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <WixaricaDivider />

      <View style={styles.header}>
        <Text style={styles.eyebrow}>{t('breathEyebrow')}</Text>
        <Text style={styles.title}>{t('breathTitle')}</Text>
        <Text style={styles.subtitle}>{t('breathSubtitle')}</Text>
      </View>

      {/* Pattern selector */}
      <View style={styles.patternList}>
        {BREATH_PATTERNS.map((p) => {
          const selected = p.id === pattern.id;
          return (
            <Pressable
              key={p.id}
              style={[
                styles.patternCard,
                selected && { borderColor: p.accent, backgroundColor: '#111c33' },
              ]}
              onPress={() => handleSelectPattern(p.id)}
            >
              <View style={styles.patternHead}>
                <Text style={styles.patternTitle}>{p.title[locale]}</Text>
                <Text style={[styles.patternCadence, { color: p.accent }]}>
                  {p.phases.map((ph) => ph.seconds).join('-')}s
                </Text>
              </View>
              <Text style={styles.patternSub}>{p.subtitle[locale]}</Text>
            </Pressable>
          );
        })}
      </View>

      {/* Skia Breathing Mandala */}
      <View style={styles.mandalaCard}>
        <View style={styles.canvasWrap}>
          <Canvas style={{ width: CANVAS_SIZE, height: CANVAS_SIZE }}>
            <Path
              path={diamondPath}
              color="rgba(56, 189, 248, 0.25)"
              style="stroke"
              strokeWidth={1.5}
            />
            <Circle
              cx={half}
              cy={half}
              r={half - 18}
              color="rgba(148, 163, 184, 0.14)"
              style="stroke"
              strokeWidth={1.5}
            />
            <Circle
              cx={half}
              cy={half}
              r={activeRadius}
              color="rgba(74, 222, 128, 0.16)"
            />
            <Circle
              cx={half}
              cy={half}
              r={activeRadius}
              color={ringColor}
              style="stroke"
              strokeWidth={3.5}
            />
          </Canvas>
          <View pointerEvents="none" style={styles.centerOverlay}>
            <Text style={[styles.phaseText, { color: ringColor }]}>
              {snapshot.completed ? t('breathComplete') : phaseLabel(snapshot.phase.kind)}
            </Text>
            {!snapshot.completed && (
              <Text style={styles.secondsText}>{snapshot.remainingSecondsInPhase}s</Text>
            )}
          </View>
        </View>

        <Text style={styles.cycleMeta}>
          Cycle {Math.min(snapshot.cycleIndex + (snapshot.completed ? 0 : 1), pattern.recommendedCycles)} / {pattern.recommendedCycles} • {Math.min(Math.floor(elapsedSec), totalSec)}s / {totalSec}s
        </Text>
      </View>

      <View style={styles.controls}>
        <Pressable
          style={styles.primaryBtn}
          onPress={() => {
            if (snapshot.completed) {
              setElapsedSec(0);
              lastPhaseKeyRef.current = '';
              setRunning(true);
            } else {
              setRunning((r) => !r);
            }
          }}
        >
          <Text style={styles.primaryBtnText}>
            {running ? t('breathPause') : t('breathStart')}
          </Text>
        </Pressable>

        <Pressable style={styles.secondaryBtn} onPress={handleRestart}>
          <Text style={styles.secondaryBtnText}>{t('restart')}</Text>
        </Pressable>

        <Pressable
          style={styles.secondaryBtn}
          onPress={() => {
            setRunning(false);
            router.replace('/(tabs)');
          }}
        >
          <Text style={styles.secondaryBtnText}>{t('backHome')}</Text>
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
  patternList: { gap: 10 },
  patternCard: {
    backgroundColor: '#0f172a',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 13,
    gap: 4,
  },
  patternHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  patternTitle: { color: '#f8fafc', fontSize: 14, fontWeight: '800' },
  patternCadence: { fontSize: 12, fontWeight: '800' },
  patternSub: { color: '#94a3b8', fontSize: 12, lineHeight: 17 },
  mandalaCard: {
    backgroundColor: '#0f172a',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 20,
    alignItems: 'center',
    gap: 12,
  },
  canvasWrap: {
    width: CANVAS_SIZE,
    height: CANVAS_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  centerOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  phaseText: { fontSize: 16, fontWeight: '800', letterSpacing: 1.5, textAlign: 'center' },
  secondsText: { color: '#f8fafc', fontSize: 34, fontWeight: '800', marginTop: 2 },
  cycleMeta: { color: '#94a3b8', fontSize: 13, fontWeight: '700' },
  controls: { gap: 10 },
  primaryBtn: {
    backgroundColor: '#4ade80',
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#06101d', fontSize: 15, fontWeight: '800' },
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
