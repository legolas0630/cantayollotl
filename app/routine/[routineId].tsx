import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { PitchSessionView } from '../../components/PitchSessionView';
import { WixaricaDivider, YollotlEmblem } from '../../components/YollotlBrand';
import { useI18n } from '../../lib/i18n';
import type { SessionScoreSummary } from '../../lib/music';
import { getRoutineById, getRoutineExercises } from '../../lib/routines';

export default function GuidedRoutineScreen() {
  const router = useRouter();
  const { locale, t } = useI18n();
  const { routineId } = useLocalSearchParams<{ routineId?: string }>();

  const routine = useMemo(
    () => getRoutineById(typeof routineId === 'string' ? routineId : 'routine-daily-foundation'),
    [routineId]
  );
  const exercises = useMemo(() => getRoutineExercises(routine), [routine]);

  const [stepIdx, setStepIdx] = useState(0);
  const [stepScores, setStepScores] = useState<number[]>([]);
  const [stepDone, setStepDone] = useState(false);
  const [routineComplete, setRoutineComplete] = useState(false);

  const currentExercise = exercises[stepIdx] ?? exercises[0]!;
  const isLastStep = stepIdx >= exercises.length - 1;

  const handleStepFinished = (summary: SessionScoreSummary) => {
    setStepScores((prev) => {
      const next = [...prev];
      next[stepIdx] = summary.score;
      return next;
    });
    setStepDone(true);
  };

  const handleNext = () => {
    if (isLastStep) {
      setRoutineComplete(true);
      return;
    }
    setStepDone(false);
    setStepIdx((i) => i + 1);
  };

  if (routineComplete) {
    const avg =
      stepScores.length > 0
        ? Math.round(stepScores.reduce((a, b) => a + b, 0) / stepScores.length)
        : 0;
    return (
      <ScrollView contentContainerStyle={styles.completeContainer}>
        <WixaricaDivider />
        <View style={styles.completeCard}>
          <YollotlEmblem size={68} />
          <Text style={styles.completeEyebrow}>{routine.title[locale]}</Text>
          <Text style={styles.completeTitle}>{t('routineDoneTitle')}</Text>
          <Text style={styles.completeSubtitle}>{t('routineDoneSubtitle')}</Text>
          <View style={styles.avgBox}>
            <Text style={styles.avgLabel}>{t('avgAccuracy')}</Text>
            <Text style={styles.avgValue}>{avg}%</Text>
          </View>
          <Pressable
            style={styles.primaryBtn}
            onPress={() => router.replace('/(tabs)/progress')}
          >
            <Text style={styles.primaryBtnText}>{t('tabProgress')}</Text>
          </Pressable>
          <Pressable
            style={styles.secondaryBtn}
            onPress={() => router.replace('/(tabs)')}
          >
            <Text style={styles.secondaryBtnText}>{t('backHome')}</Text>
          </Pressable>
        </View>
      </ScrollView>
    );
  }

  const pct = Math.round(((stepIdx + (stepDone ? 1 : 0)) / exercises.length) * 100);

  return (
    <View style={styles.root}>
      <View style={styles.routineBar}>
        <View style={styles.routineBarHead}>
          <Text style={styles.routineName}>{routine.title[locale]}</Text>
          <Text style={styles.routineCounter}>
            {t('routineStep')} {stepIdx + 1}/{exercises.length}
          </Text>
        </View>
        <View style={styles.barTrack}>
          <View
            style={[
              styles.barFill,
              { width: `${pct}%`, backgroundColor: routine.accent },
            ]}
          />
        </View>
        {stepDone && (
          <Pressable style={styles.nextBannerBtn} onPress={handleNext}>
            <Text style={styles.nextBannerBtnText}>
              {isLastStep ? t('routineDoneTitle') : t('routineNext')}
            </Text>
          </Pressable>
        )}
      </View>

      <PitchSessionView
        key={`${routine.id}-${currentExercise.id}-${stepIdx}`}
        exerciseId={currentExercise.id}
        onSessionComplete={handleStepFinished}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#070b16' },
  routineBar: {
    backgroundColor: '#0f172a',
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
    paddingTop: 50,
    paddingHorizontal: 20,
    paddingBottom: 14,
    gap: 8,
  },
  routineBarHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  routineName: { color: '#f8fafc', fontSize: 14, fontWeight: '800' },
  routineCounter: { color: '#38bdf8', fontSize: 12, fontWeight: '700' },
  barTrack: {
    width: '100%',
    height: 6,
    borderRadius: 3,
    backgroundColor: '#070b16',
    overflow: 'hidden',
  },
  barFill: { height: '100%' },
  nextBannerBtn: {
    backgroundColor: '#4ade80',
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
    marginTop: 4,
  },
  nextBannerBtnText: { color: '#06101d', fontSize: 14, fontWeight: '800' },
  completeContainer: {
    flexGrow: 1,
    backgroundColor: '#070b16',
    padding: 24,
    justifyContent: 'center',
    gap: 20,
  },
  completeCard: {
    backgroundColor: '#0f172a',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  completeEyebrow: {
    color: '#38bdf8',
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 1.2,
  },
  completeTitle: { color: '#f8fafc', fontSize: 28, fontWeight: '800', textAlign: 'center' },
  completeSubtitle: { color: '#94a3b8', fontSize: 14, textAlign: 'center', lineHeight: 20 },
  avgBox: {
    width: '100%',
    backgroundColor: '#070b16',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 16,
    alignItems: 'center',
    gap: 4,
    marginVertical: 6,
  },
  avgLabel: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  avgValue: { color: '#4ade80', fontSize: 34, fontWeight: '800' },
  primaryBtn: {
    backgroundColor: '#4ade80',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    width: '100%',
  },
  primaryBtnText: { color: '#06101d', fontSize: 15, fontWeight: '800' },
  secondaryBtn: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
    paddingVertical: 13,
    alignItems: 'center',
    width: '100%',
  },
  secondaryBtnText: { color: '#e2e8f0', fontSize: 14, fontWeight: '700' },
});
