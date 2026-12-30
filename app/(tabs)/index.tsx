import React, { useCallback, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { WixaricaDivider, YollotlEmblem } from '../../components/YollotlBrand';
import { evaluateDailyGoal, type DailyGoalTarget } from '../../lib/dailyGoal';
import {
  VOCAL_EXERCISES,
  isExerciseLockedForTier,
  type VocalExercise,
} from '../../lib/exercises';
import { useI18n } from '../../lib/i18n';
import { midiToNoteName } from '../../lib/music';
import {
  computeExerciseMastery,
  type SessionHistoryRecord,
} from '../../lib/progressStats';
import { getCustomerInfo, hasProEntitlement } from '../../lib/purchases';
import {
  VOCAL_ROUTINES,
  isRoutineLockedForTier,
  recommendRoutineForSafety,
  type VocalRoutine,
} from '../../lib/routines';
import {
  fetchCombinedHistory,
  flushOfflineQueue,
  getDailyGoalTarget,
  getLocalVocalRange,
  getPendingOfflineCounts,
  isSupabaseConfigured,
  supabase,
} from '../../lib/supabase';
import { assessVocalSafety, type CheckinRecord } from '../../lib/vocalSafety';

interface RangeSummary {
  voice_category: string;
  comfort_root_midi: number;
  safe_min_midi: number;
  safe_max_midi: number;
}

export default function HomeScreen() {
  const { locale, t } = useI18n();
  const [isPro, setIsPro] = useState(false);
  const [activeRange, setActiveRange] = useState<RangeSummary | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [sessions, setSessions] = useState<SessionHistoryRecord[]>([]);
  const [checkins, setCheckins] = useState<CheckinRecord[]>([]);
  const [dailyGoalTarget, setDailyGoalTarget] = useState<DailyGoalTarget>(2);

  const refreshState = useCallback(async () => {
    let proActive = false;
    try {
      const info = await getCustomerInfo();
      if (info) proActive = hasProEntitlement(info);
    } catch {}

    let rangeData: RangeSummary | null = null;
    try {
      if (isSupabaseConfigured) {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user) {
          const [{ data: prof }, { data: range }] = await Promise.all([
            supabase
              .from('profiles')
              .select('subscription_tier')
              .eq('id', user.id)
              .maybeSingle(),
            supabase
              .from('vocal_ranges')
              .select('voice_category, comfort_root_midi, safe_min_midi, safe_max_midi')
              .eq('user_id', user.id)
              .eq('is_active', true)
              .maybeSingle(),
          ]);
          if (prof?.subscription_tier === 'pro') {
            proActive = true;
          }
          if (range) {
            rangeData = range as RangeSummary;
          }
        }
      }
    } catch {}

    if (!rangeData) {
      rangeData = await getLocalVocalRange();
    }

    const [counts, history, goalTarget] = await Promise.all([
      getPendingOfflineCounts(),
      fetchCombinedHistory(),
      getDailyGoalTarget(),
    ]);

    setIsPro(proActive);
    setActiveRange(rangeData);
    setPendingCount(counts.sessions + counts.checkins);
    setSessions(history.sessions);
    setCheckins(history.checkins);
    setDailyGoalTarget(goalTarget);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refreshState();
    }, [refreshState])
  );

  const masteryMap = useMemo(() => computeExerciseMastery(sessions), [sessions]);
  const safety = useMemo(() => assessVocalSafety(checkins), [checkins]);
  const recommendedRoutine = useMemo(
    () => recommendRoutineForSafety(safety.level, isPro),
    [safety.level, isPro]
  );
  const dailyGoal = useMemo(
    () => evaluateDailyGoal(sessions.map((s) => s.created_at), dailyGoalTarget),
    [sessions, dailyGoalTarget]
  );

  const handleSyncNow = async () => {
    setIsSyncing(true);
    try {
      await flushOfflineQueue();
      await refreshState();
    } finally {
      setIsSyncing(false);
    }
  };

  const openExercise = (exercise: VocalExercise) => {
    if (isExerciseLockedForTier(exercise, isPro)) {
      router.push('/paywall');
      return;
    }
    if (exercise.id === 'pitch-single-note-04') {
      router.push('/session/pitch-single-note-04');
      return;
    }
    router.push({
      pathname: '/session/[exerciseId]',
      params: { exerciseId: exercise.id },
    });
  };

  const openRoutine = (routine: VocalRoutine) => {
    if (isRoutineLockedForTier(routine, isPro)) {
      router.push('/paywall');
      return;
    }
    router.push({
      pathname: '/routine/[routineId]',
      params: { routineId: routine.id },
    });
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <WixaricaDivider />

      <View style={styles.heroRow}>
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>{t('homeEyebrow')}</Text>
          <Text style={styles.title}>{t('homeTitle')}</Text>
          <Text style={styles.subtitle}>{t('homeSubtitle')}</Text>
        </View>
        <YollotlEmblem size={54} />
      </View>

      {safety.level !== 'clear' && (
        <View
          style={[
            styles.safetyBanner,
            safety.level === 'rest' ? styles.safetyBannerRest : styles.safetyBannerHydrate,
          ]}
        >
          <Text
            style={[
              styles.safetyTitle,
              { color: safety.level === 'rest' ? '#fb7185' : '#fbbf24' },
            ]}
          >
            {safety.headline[locale]}
          </Text>
          <Text style={styles.safetyBody}>{safety.guidance[locale]}</Text>
        </View>
      )}

      <Pressable
        style={styles.rangeBanner}
        onPress={() => router.push('/(onboarding)/range-finder')}
      >
        <View style={styles.rangeBannerCopy}>
          <Text style={styles.rangeLabel}>{t('calibratedRange')}</Text>
          <Text style={styles.rangeValue}>
            {activeRange
              ? `${midiToNoteName(activeRange.safe_min_midi)} – ${midiToNoteName(activeRange.safe_max_midi)} • ${activeRange.voice_category.toUpperCase()}`
              : t('notCalibrated')}
          </Text>
        </View>
        <View style={styles.planPill}>
          <Text style={styles.planPillText}>
            {isPro ? t('proBadge') : t('freeBadge')}
          </Text>
        </View>
      </Pressable>

      {/* Daily Practice Goal Progress */}
      <Pressable
        style={{
          backgroundColor: '#0f172a',
          borderRadius: 14,
          borderWidth: 1,
          borderColor: dailyGoal.reachedToday ? '#4ade80' : '#1e293b',
          padding: 14,
          gap: 8,
        }}
        onPress={() => router.push('/(tabs)/progress')}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={styles.rangeLabel}>{t('dailyGoalLabel')}</Text>
          <Text
            style={{
              color: dailyGoal.reachedToday ? '#4ade80' : '#38bdf8',
              fontSize: 12,
              fontWeight: '800',
            }}
          >
            {dailyGoal.reachedToday
              ? t('dailyGoalReached')
              : `${dailyGoal.completedToday}/${dailyGoal.targetPerDay} (${dailyGoal.progressPct}%)`}
          </Text>
        </View>
        <View
          style={{
            height: 7,
            borderRadius: 4,
            backgroundColor: '#070b16',
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              height: '100%',
              width: `${dailyGoal.progressPct}%`,
              backgroundColor: dailyGoal.reachedToday ? '#4ade80' : '#38bdf8',
            }}
          />
        </View>
      </Pressable>

      <View style={{ gap: 8 }}>
        <Text style={styles.rangeLabel}>{t('studioToolsLabel')}</Text>
        <Pressable
          style={{
            backgroundColor: 'rgba(56, 189, 248, 0.12)',
            borderColor: '#38bdf8',
            borderWidth: 1,
            borderRadius: 14,
            paddingVertical: 13,
            paddingHorizontal: 16,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
          onPress={() => router.push('/tuner')}
        >
          <Text style={{ color: '#e0f2fe', fontSize: 14, fontWeight: '800' }}>
            ♪ {t('tunerOpenBtn')}
          </Text>
          <Text style={{ color: '#38bdf8', fontSize: 14, fontWeight: '800' }}>→</Text>
        </Pressable>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable
            style={{
              flex: 1,
              backgroundColor: 'rgba(74, 222, 128, 0.10)',
              borderColor: 'rgba(74, 222, 128, 0.45)',
              borderWidth: 1,
              borderRadius: 14,
              paddingVertical: 12,
              paddingHorizontal: 10,
              alignItems: 'center',
            }}
            onPress={() => router.push('/breathwork')}
          >
            <Text style={{ color: '#bbf7d0', fontSize: 12, fontWeight: '800', textAlign: 'center' }}>
              ◎ {t('breathOpenBtn')}
            </Text>
          </Pressable>
          <Pressable
            style={{
              flex: 1,
              backgroundColor: 'rgba(251, 191, 36, 0.10)',
              borderColor: 'rgba(251, 191, 36, 0.45)',
              borderWidth: 1,
              borderRadius: 14,
              paddingVertical: 12,
              paddingHorizontal: 10,
              alignItems: 'center',
            }}
            onPress={() => router.push('/ear-training')}
          >
            <Text style={{ color: '#fde68a', fontSize: 12, fontWeight: '800', textAlign: 'center' }}>
              ♫ {t('earOpenBtn')}
            </Text>
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable
            style={{
              flex: 1,
              backgroundColor: 'rgba(251, 113, 133, 0.10)',
              borderColor: 'rgba(251, 113, 133, 0.45)',
              borderWidth: 1,
              borderRadius: 14,
              paddingVertical: 12,
              paddingHorizontal: 10,
              alignItems: 'center',
            }}
            onPress={() => router.push('/sustain')}
          >
            <Text style={{ color: '#fecdd3', fontSize: 12, fontWeight: '800', textAlign: 'center' }}>
              〰 {t('sustainOpenBtn')}
            </Text>
          </Pressable>
          <Pressable
            style={{
              flex: 1,
              backgroundColor: 'rgba(148, 163, 184, 0.12)',
              borderColor: '#334155',
              borderWidth: 1,
              borderRadius: 14,
              paddingVertical: 12,
              paddingHorizontal: 10,
              alignItems: 'center',
            }}
            onPress={() => router.push('/metronome')}
          >
            <Text style={{ color: '#e2e8f0', fontSize: 12, fontWeight: '800', textAlign: 'center' }}>
              ◈ {t('metronomeOpenBtn')}
            </Text>
          </Pressable>
        </View>
        <Pressable
          style={{
            backgroundColor: 'rgba(74, 222, 128, 0.08)',
            borderColor: 'rgba(74, 222, 128, 0.35)',
            borderWidth: 1,
            borderRadius: 14,
            paddingVertical: 12,
            paddingHorizontal: 16,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
          onPress={() => router.push('/song-checker')}
        >
          <Text style={{ color: '#bbf7d0', fontSize: 13, fontWeight: '800' }}>
            ♯ {t('songCheckerOpenBtn')}
          </Text>
          <Text style={{ color: '#4ade80', fontSize: 14, fontWeight: '800' }}>→</Text>
        </Pressable>
      </View>

      {pendingCount > 0 && (
        <View style={styles.syncBanner}>
          <Text style={styles.syncText}>
            {t('pendingSync')}: {pendingCount}
          </Text>
          <Pressable
            style={styles.syncBtn}
            onPress={handleSyncNow}
            disabled={isSyncing}
          >
            <Text style={styles.syncBtnText}>
              {isSyncing ? '…' : t('syncNow')}
            </Text>
          </Pressable>
        </View>
      )}

      {/* Guided Warm-Up Routines */}
      <View style={{ gap: 10 }}>
        <Text style={styles.rangeLabel}>{t('routinesSection')}</Text>
        {VOCAL_ROUTINES.map((routine) => {
          const locked = isRoutineLockedForTier(routine, isPro);
          const isRecommended = routine.id === recommendedRoutine.id;
          return (
            <Pressable
              key={routine.id}
              style={{
                backgroundColor: '#0f172a',
                borderRadius: 14,
                borderWidth: 1,
                borderColor: isRecommended ? routine.accent : '#1e293b',
                padding: 14,
                gap: 6,
              }}
              onPress={() => openRoutine(routine)}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <Text style={{ color: '#f8fafc', fontSize: 15, fontWeight: '800', flex: 1 }}>
                  {routine.title[locale]}
                </Text>
                <Text style={{ color: locked ? '#fbbf24' : routine.accent, fontSize: 11, fontWeight: '800' }}>
                  {locked ? t('lockedBadge') : `${routine.durationMinutes} min`}
                </Text>
              </View>
              <Text style={{ color: '#94a3b8', fontSize: 12, lineHeight: 18 }}>
                {routine.subtitle[locale]}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.deck}>
        {VOCAL_EXERCISES.map((exercise) => {
          const locked = isExerciseLockedForTier(exercise, isPro);
          const mastery = masteryMap[exercise.id];
          return (
            <Pressable
              key={exercise.id}
              style={[
                styles.card,
                { borderLeftColor: exercise.accent },
                locked && styles.cardLocked,
              ]}
              onPress={() => openExercise(exercise)}
            >
              <View style={styles.cardTop}>
                <View style={[styles.numeralBadge, { borderColor: exercise.accent }]}>
                  <Text style={[styles.numeralText, { color: exercise.accent }]}>
                    {exercise.loteriaNumeral}
                  </Text>
                </View>
                <View style={styles.cardHeadText}>
                  <Text style={styles.loteriaName}>{exercise.loteriaTitle[locale]}</Text>
                  <Text style={styles.exerciseTitle}>
                    {exercise.order}. {exercise.title[locale]}
                  </Text>
                </View>
                <View style={[styles.tierTag, locked ? styles.tierTagPro : styles.tierTagFree]}>
                  <Text
                    style={[
                      styles.tierTagText,
                      locked ? styles.tierTagTextPro : styles.tierTagTextFree,
                    ]}
                  >
                    {locked
                      ? t('lockedBadge')
                      : mastery?.bestScore != null
                        ? `${mastery.bestScore}%`
                        : t('freeBadge')}
                  </Text>
                </View>
              </View>
              <Text style={styles.cardSubtitle}>{exercise.subtitle[locale]}</Text>
            </Pressable>
          );
        })}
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
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  hero: { flex: 1, gap: 4 },
  eyebrow: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  title: { color: '#f8fafc', fontSize: 30, fontWeight: '800' },
  subtitle: { color: '#94a3b8', fontSize: 14, lineHeight: 20 },
  safetyBanner: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 13,
    gap: 4,
  },
  safetyBannerRest: {
    borderColor: '#fb7185',
    backgroundColor: 'rgba(251, 113, 133, 0.12)',
  },
  safetyBannerHydrate: {
    borderColor: '#fbbf24',
    backgroundColor: 'rgba(251, 191, 36, 0.12)',
  },
  safetyTitle: { fontSize: 13, fontWeight: '800' },
  safetyBody: { color: '#cbd5e1', fontSize: 12, lineHeight: 18 },
  rangeBanner: {
    backgroundColor: '#0f172a',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  rangeBannerCopy: { flex: 1, gap: 4 },
  rangeLabel: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  rangeValue: { color: '#f8fafc', fontSize: 15, fontWeight: '700' },
  planPill: {
    backgroundColor: 'rgba(74, 222, 128, 0.14)',
    borderColor: '#4ade80',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  planPillText: { color: '#4ade80', fontSize: 11, fontWeight: '800' },
  syncBanner: {
    backgroundColor: 'rgba(251, 191, 36, 0.12)',
    borderColor: '#fbbf24',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  syncText: { color: '#fde68a', fontSize: 13, fontWeight: '700' },
  syncBtn: {
    backgroundColor: '#fbbf24',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  syncBtnText: { color: '#070b16', fontSize: 12, fontWeight: '800' },
  deck: { gap: 12 },
  card: {
    backgroundColor: '#0f172a',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
    borderLeftWidth: 4,
    padding: 16,
    gap: 10,
  },
  cardLocked: { opacity: 0.88 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  numeralBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1.5,
    backgroundColor: '#070b16',
    alignItems: 'center',
    justifyContent: 'center',
  },
  numeralText: { fontSize: 13, fontWeight: '800' },
  cardHeadText: { flex: 1, gap: 2 },
  loteriaName: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  exerciseTitle: { color: '#f8fafc', fontSize: 16, fontWeight: '800' },
  tierTag: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
  },
  tierTagFree: {
    borderColor: 'rgba(74, 222, 128, 0.35)',
    backgroundColor: 'rgba(74, 222, 128, 0.1)',
  },
  tierTagPro: {
    borderColor: 'rgba(251, 191, 36, 0.45)',
    backgroundColor: 'rgba(251, 191, 36, 0.12)',
  },
  tierTagText: { fontSize: 10, fontWeight: '800' },
  tierTagTextFree: { color: '#4ade80' },
  tierTagTextPro: { color: '#fbbf24' },
  cardSubtitle: { color: '#94a3b8', fontSize: 13, lineHeight: 19 },
});
