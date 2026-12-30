import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { WixaricaDivider, YollotlEmblem } from '../../components/YollotlBrand';
import {
  VOCAL_EXERCISES,
  getExerciseById,
  isExerciseLockedForTier,
  type VocalExercise,
} from '../../lib/exercises';
import {
  DAILY_HYDRATION_GOAL,
  adjustHydrationGlasses,
  createFreshHydrationState,
  hydrationProgressPct,
  type HydrationState,
} from '../../lib/hydration';
import { useI18n } from '../../lib/i18n';
import { buildVocalJournalReport } from '../../lib/journalExport';
import {
  aggregateSessionStats,
  computeExerciseMastery,
  computeStreakStats,
  type MasteryLevel,
  type SessionHistoryRecord,
} from '../../lib/progressStats';
import { getCustomerInfo, hasProEntitlement } from '../../lib/purchases';
import type { VocalRangeHistoryEntry } from '../../lib/rangeAnalytics';
import {
  fetchCombinedHistory,
  fetchVocalRangeHistory,
  getTodayHydration,
  isSupabaseConfigured,
  saveTodayHydration,
  supabase,
} from '../../lib/supabase';
import {
  assessVocalSafety,
  parseThroatStatusFromNote,
  type CheckinRecord,
} from '../../lib/vocalSafety';

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export default function ProgressTabScreen() {
  const { locale, t } = useI18n();
  const [sessions, setSessions] = useState<SessionHistoryRecord[]>([]);
  const [checkins, setCheckins] = useState<CheckinRecord[]>([]);
  const [rangeHistory, setRangeHistory] = useState<VocalRangeHistoryEntry[]>([]);
  const [hydration, setHydration] = useState<HydrationState>(() =>
    createFreshHydrationState()
  );
  const [isPro, setIsPro] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    try {
      const [history, ranges, todayHydration, customerInfo] = await Promise.all([
        fetchCombinedHistory(),
        fetchVocalRangeHistory(),
        getTodayHydration(),
        getCustomerInfo(),
      ]);

      let proActive = customerInfo ? hasProEntitlement(customerInfo) : false;
      if (!proActive && isSupabaseConfigured) {
        try {
          const {
            data: { user },
          } = await supabase.auth.getUser();
          if (user) {
            const { data: prof } = await supabase
              .from('profiles')
              .select('subscription_tier')
              .eq('id', user.id)
              .maybeSingle();
            if (prof?.subscription_tier === 'pro') proActive = true;
          }
        } catch {}
      }

      setSessions(history.sessions);
      setCheckins(history.checkins);
      setRangeHistory(ranges);
      setHydration(todayHydration);
      setIsPro(proActive);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData])
  );

  const handleAdjustHydration = async (delta: number) => {
    const next = adjustHydrationGlasses(hydration, delta);
    setHydration(next);
    await saveTodayHydration(next);
  };

  const streak = useMemo(
    () => computeStreakStats(sessions.map((s) => s.created_at)),
    [sessions]
  );
  const aggregates = useMemo(() => aggregateSessionStats(sessions), [sessions]);
  const masteryMap = useMemo(() => computeExerciseMastery(sessions), [sessions]);
  const safety = useMemo(() => assessVocalSafety(checkins), [checkins]);
  const activeRange = useMemo(
    () => rangeHistory.find((r) => r.is_active) ?? rangeHistory[0] ?? null,
    [rangeHistory]
  );

  const handleShareReport = async () => {
    const message = buildVocalJournalReport({
      locale,
      streak,
      aggregates,
      activeRange,
      safety,
    });
    try {
      await Share.share({ message });
    } catch {}
  };

  const masteryLabel = (level: MasteryLevel): string => {
    switch (level) {
      case 'mastered':
        return t('masteryMastered');
      case 'steady':
        return t('masterySteady');
      case 'learning':
        return t('masteryLearning');
      default:
        return t('masteryNew');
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

  const safetyBorder =
    safety.level === 'rest'
      ? '#fb7185'
      : safety.level === 'hydrate'
        ? '#fbbf24'
        : '#4ade80';

  const safetyBg =
    safety.level === 'rest'
      ? 'rgba(251, 113, 133, 0.12)'
      : safety.level === 'hydrate'
        ? 'rgba(251, 191, 36, 0.12)'
        : 'rgba(74, 222, 128, 0.10)';

  const hydrationPct = hydrationProgressPct(hydration.glasses);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <WixaricaDivider />

      <View style={styles.headerRow}>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>{t('progressEyebrow')}</Text>
          <Text style={styles.title}>{t('progressTitle')}</Text>
          <Text style={styles.subtitle}>{t('progressSubtitle')}</Text>
        </View>
        <YollotlEmblem size={52} />
      </View>

      {loading ? (
        <View style={styles.loaderBox}>
          <ActivityIndicator color="#4ade80" />
        </View>
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable
              style={{
                flex: 1,
                backgroundColor: '#0f172a',
                borderColor: '#334155',
                borderWidth: 1,
                borderRadius: 12,
                paddingVertical: 11,
                alignItems: 'center',
              }}
              onPress={() => router.push('/range-history')}
            >
              <Text style={{ color: '#e2e8f0', fontSize: 12, fontWeight: '800' }}>
                {t('rangeHistoryBtn')}
              </Text>
            </Pressable>
            <Pressable
              style={{
                flex: 1,
                backgroundColor: 'rgba(56, 189, 248, 0.14)',
                borderColor: '#38bdf8',
                borderWidth: 1,
                borderRadius: 12,
                paddingVertical: 11,
                alignItems: 'center',
              }}
              onPress={handleShareReport}
            >
              <Text style={{ color: '#e0f2fe', fontSize: 12, fontWeight: '800' }}>
                {t('shareReportBtn')}
              </Text>
            </Pressable>
          </View>
          {/* Vocal Health Safety Banner */}
          <View style={[styles.safetyCard, { borderColor: safetyBorder, backgroundColor: safetyBg }]}>
            <Text style={[styles.safetyTitle, { color: safetyBorder }]}>
              {safety.headline[locale]}
            </Text>
            <Text style={styles.safetyBody}>{safety.guidance[locale]}</Text>
          </View>

          {/* Daily Vocal Hydration Card */}
          <View style={styles.card}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={styles.cardLabel}>{t('hydrationTitle')}</Text>
              <Text style={{ color: '#38bdf8', fontSize: 13, fontWeight: '800' }}>
                {hydration.glasses}/{DAILY_HYDRATION_GOAL} {t('hydrationGlasses')}
              </Text>
            </View>
            <View style={{ height: 7, borderRadius: 4, backgroundColor: '#070b16', overflow: 'hidden' }}>
              <View style={{ height: '100%', width: `${hydrationPct}%`, backgroundColor: '#38bdf8' }} />
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable
                style={{
                  flex: 1,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: '#334155',
                  paddingVertical: 9,
                  alignItems: 'center',
                }}
                onPress={() => void handleAdjustHydration(-1)}
              >
                <Text style={{ color: '#cbd5e1', fontSize: 13, fontWeight: '800' }}>−1</Text>
              </Pressable>
              <Pressable
                style={{
                  flex: 2,
                  borderRadius: 10,
                  backgroundColor: 'rgba(56, 189, 248, 0.16)',
                  borderWidth: 1,
                  borderColor: '#38bdf8',
                  paddingVertical: 9,
                  alignItems: 'center',
                }}
                onPress={() => void handleAdjustHydration(1)}
              >
                <Text style={{ color: '#e0f2fe', fontSize: 13, fontWeight: '800' }}>+1 💧</Text>
              </Pressable>
            </View>
          </View>

          {/* 4-Metric KPI Row */}
          <View style={styles.kpiGrid}>
            <View style={styles.kpiBox}>
              <Text style={styles.kpiNum}>{streak.currentStreakDays}d</Text>
              <Text style={styles.kpiLabel}>{t('streakCurrent')}</Text>
            </View>
            <View style={styles.kpiBox}>
              <Text style={[styles.kpiNum, { color: '#38bdf8' }]}>
                {streak.longestStreakDays}d
              </Text>
              <Text style={styles.kpiLabel}>{t('streakLongest')}</Text>
            </View>
            <View style={styles.kpiBox}>
              <Text style={[styles.kpiNum, { color: '#fbbf24' }]}>
                {aggregates.totalSessions}
              </Text>
              <Text style={styles.kpiLabel}>{t('totalSessions')}</Text>
            </View>
            <View style={styles.kpiBox}>
              <Text style={styles.kpiNum}>
                {aggregates.averageScore != null ? `${aggregates.averageScore}%` : '—'}
              </Text>
              <Text style={styles.kpiLabel}>{t('avgAccuracy')}</Text>
            </View>
          </View>

          {/* Last 7 Days Streak Activity */}
          <View style={styles.card}>
            <Text style={styles.cardLabel}>{t('last7Days')}</Text>
            <View style={styles.weekRow}>
              {streak.last7Days.map((day) => {
                const active = day.count > 0;
                return (
                  <View key={day.dateKey} style={styles.dayCol}>
                    <View
                      style={[
                        styles.dayDot,
                        active ? styles.dayDotActive : styles.dayDotIdle,
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayCount,
                          active ? styles.dayCountActive : styles.dayCountIdle,
                        ]}
                      >
                        {day.count > 0 ? day.count : '·'}
                      </Text>
                    </View>
                    <Text style={styles.dayLabel}>{day.dayShort}</Text>
                  </View>
                );
              })}
            </View>
          </View>

          {/* Recent Accuracy Trend Bar Chart */}
          <View style={styles.card}>
            <Text style={styles.cardLabel}>{t('accuracyTrend')}</Text>
            {aggregates.recentScores.length === 0 ? (
              <Text style={styles.emptyText}>{t('noSessionsYet')}</Text>
            ) : (
              <View style={styles.chartRow}>
                {aggregates.recentScores.map((item, idx) => {
                  const barHeight = Math.max(12, Math.round((item.score / 100) * 90));
                  const barColor =
                    item.score >= 85
                      ? '#4ade80'
                      : item.score >= 65
                        ? '#38bdf8'
                        : '#fbbf24';
                  return (
                    <View key={`${item.createdAt}-${idx}`} style={styles.barCol}>
                      <Text style={styles.barVal}>{item.score}</Text>
                      <View style={styles.barTrack}>
                        <View
                          style={[
                            styles.barFill,
                            { height: barHeight, backgroundColor: barColor },
                          ]}
                        />
                      </View>
                      <Text style={styles.barDate}>{formatShortDate(item.createdAt)}</Text>
                    </View>
                  );
                })}
              </View>
            )}
          </View>

          {/* Lotería Deck Mastery */}
          <View style={styles.card}>
            <Text style={styles.cardLabel}>{t('deckMastery')}</Text>
            <View style={styles.masteryList}>
              {VOCAL_EXERCISES.map((ex) => {
                const info = masteryMap[ex.id];
                const level: MasteryLevel = info?.level ?? 'new';
                const locked = isExerciseLockedForTier(ex, isPro);
                return (
                  <Pressable
                    key={ex.id}
                    style={styles.masteryRow}
                    onPress={() => openExercise(ex)}
                  >
                    <View style={[styles.numChip, { borderColor: ex.accent }]}>
                      <Text style={[styles.numChipText, { color: ex.accent }]}>
                        {ex.loteriaNumeral}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.masteryTitle}>{ex.title[locale]}</Text>
                      <Text style={styles.masteryMeta}>
                        {info
                          ? `${info.attempts}x • Best ${info.bestScore ?? '—'}%`
                          : locked
                            ? t('lockedBadge')
                            : t('masteryNew')}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.masteryPill,
                        level === 'mastered' && styles.masteryPillMastered,
                        level === 'steady' && styles.masteryPillSteady,
                      ]}
                    >
                      <Text
                        style={[
                          styles.masteryPillText,
                          level === 'mastered' && { color: '#4ade80' },
                          level === 'steady' && { color: '#38bdf8' },
                        ]}
                      >
                        {masteryLabel(level)}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Recent Sessions */}
          <View style={styles.card}>
            <Text style={styles.cardLabel}>{t('recentSessions')}</Text>
            {sessions.length === 0 ? (
              <Text style={styles.emptyText}>{t('noSessionsYet')}</Text>
            ) : (
              sessions.slice(0, 6).map((s) => {
                const ex = getExerciseById(s.exercise_id);
                return (
                  <View key={s.id} style={styles.logRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.logTitle}>{ex.title[locale]}</Text>
                      <Text style={styles.logMeta}>
                        {formatShortDate(s.created_at)}
                        {s.synced === false ? ' • Offline queue' : ''}
                      </Text>
                    </View>
                    <Text style={styles.logScore}>
                      {s.score != null ? `${s.score}%` : '—'}
                    </Text>
                  </View>
                );
              })
            )}
          </View>

          {/* Throat Safety Log */}
          <View style={styles.card}>
            <Text style={styles.cardLabel}>{t('recentCheckins')}</Text>
            {checkins.length === 0 ? (
              <Text style={styles.emptyText}>{t('noCheckinsYet')}</Text>
            ) : (
              checkins.slice(0, 5).map((c, idx) => {
                const parsed = parseThroatStatusFromNote(c.notes);
                const pillColor =
                  parsed === 'strained'
                    ? '#fb7185'
                    : parsed === 'dry'
                      ? '#fbbf24'
                      : '#4ade80';
                return (
                  <View key={`${c.checked_in_at}-${idx}`} style={styles.logRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.logTitle}>{c.notes || 'Throat check-in'}</Text>
                      <Text style={styles.logMeta}>{formatShortDate(c.checked_in_at)}</Text>
                    </View>
                    <Text style={[styles.statusTag, { color: pillColor }]}>
                      {parsed.toUpperCase()}
                    </Text>
                  </View>
                );
              })
            )}
          </View>
        </>
      )}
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerCopy: { flex: 1, gap: 4 },
  eyebrow: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  title: { color: '#f8fafc', fontSize: 28, fontWeight: '800' },
  subtitle: { color: '#94a3b8', fontSize: 13, lineHeight: 19 },
  loaderBox: { paddingVertical: 48, alignItems: 'center' },
  safetyCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 4,
  },
  safetyTitle: { fontSize: 14, fontWeight: '800' },
  safetyBody: { color: '#cbd5e1', fontSize: 13, lineHeight: 19 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiBox: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: '#0f172a',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 14,
    alignItems: 'center',
    gap: 4,
  },
  kpiNum: { color: '#4ade80', fontSize: 22, fontWeight: '800' },
  kpiLabel: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  card: {
    backgroundColor: '#0f172a',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 16,
    gap: 12,
  },
  cardLabel: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  weekRow: { flexDirection: 'row', justifyContent: 'space-between' },
  dayCol: { alignItems: 'center', gap: 6 },
  dayDot: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  dayDotActive: {
    backgroundColor: 'rgba(74, 222, 128, 0.16)',
    borderColor: '#4ade80',
  },
  dayDotIdle: { backgroundColor: '#070b16', borderColor: '#1e293b' },
  dayCount: { fontSize: 13, fontWeight: '800' },
  dayCountActive: { color: '#4ade80' },
  dayCountIdle: { color: '#475569' },
  dayLabel: { color: '#94a3b8', fontSize: 11, fontWeight: '600' },
  chartRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
    height: 128,
    paddingTop: 8,
  },
  barCol: { alignItems: 'center', gap: 4, flex: 1 },
  barVal: { color: '#cbd5e1', fontSize: 10, fontWeight: '700' },
  barTrack: {
    width: 18,
    height: 92,
    borderRadius: 6,
    backgroundColor: '#070b16',
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: { width: '100%', borderRadius: 6 },
  barDate: { color: '#64748b', fontSize: 10 },
  masteryList: { gap: 10 },
  masteryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#070b16',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 10,
  },
  numChip: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numChipText: { fontSize: 11, fontWeight: '800' },
  masteryTitle: { color: '#f8fafc', fontSize: 13, fontWeight: '700' },
  masteryMeta: { color: '#94a3b8', fontSize: 11 },
  masteryPill: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  masteryPillMastered: {
    borderColor: '#4ade80',
    backgroundColor: 'rgba(74, 222, 128, 0.12)',
  },
  masteryPillSteady: {
    borderColor: '#38bdf8',
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
  },
  masteryPillText: { color: '#94a3b8', fontSize: 10, fontWeight: '800' },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
    paddingTop: 10,
  },
  logTitle: { color: '#f8fafc', fontSize: 13, fontWeight: '700' },
  logMeta: { color: '#94a3b8', fontSize: 11 },
  logScore: { color: '#4ade80', fontSize: 15, fontWeight: '800' },
  statusTag: { fontSize: 11, fontWeight: '800' },
  emptyText: { color: '#94a3b8', fontSize: 13, lineHeight: 19 },
});
