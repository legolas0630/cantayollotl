import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { WixaricaDivider } from '../components/YollotlBrand';
import { useI18n } from '../lib/i18n';
import { midiToNoteName } from '../lib/music';
import {
  computeRangeSpanStats,
  formatRangeLabel,
  formatSemitoneSpan,
  type VocalRangeHistoryEntry,
} from '../lib/rangeAnalytics';
import { fetchVocalRangeHistory } from '../lib/supabase';

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function RangeHistoryScreen() {
  const { t } = useI18n();
  const [history, setHistory] = useState<VocalRangeHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const rows = await fetchVocalRangeHistory();
      setHistory(rows);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const stats = useMemo(() => computeRangeSpanStats(history), [history]);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <WixaricaDivider />
      <Text style={styles.eyebrow}>{t('rangeHistoryEyebrow')}</Text>
      <Text style={styles.title}>{t('rangeHistoryTitle')}</Text>

      {loading ? (
        <View style={styles.loaderBox}>
          <ActivityIndicator color="#4ade80" />
        </View>
      ) : (
        <>
          <View style={styles.kpiRow}>
            <View style={styles.kpiBox}>
              <Text style={styles.kpiNum}>{stats.activeSpanOctavesLabel}</Text>
              <Text style={styles.kpiLabel}>{t('rangeSpanLabel')}</Text>
            </View>
            <View style={styles.kpiBox}>
              <Text
                style={[
                  styles.kpiNum,
                  { color: stats.spanDeltaSinceFirst >= 0 ? '#38bdf8' : '#fbbf24' },
                ]}
              >
                {stats.spanDeltaSinceFirst >= 0 ? '+' : ''}
                {stats.spanDeltaSinceFirst} st
              </Text>
              <Text style={styles.kpiLabel}>{t('rangeGrowthLabel')}</Text>
            </View>
            <View style={styles.kpiBox}>
              <Text style={[styles.kpiNum, { color: '#fbbf24' }]}>
                {stats.totalCalibrations}
              </Text>
              <Text style={styles.kpiLabel}>Total</Text>
            </View>
          </View>

          {stats.lowestEverMidi !== null && stats.highestEverMidi !== null && (
            <View style={styles.card}>
              <Text style={styles.cardLabel}>All-Time Safe Envelope</Text>
              <Text style={styles.bigRange}>
                {formatRangeLabel(stats.lowestEverMidi, stats.highestEverMidi)}
              </Text>
            </View>
          )}

          <View style={styles.card}>
            <Text style={styles.cardLabel}>Calibrations</Text>
            {history.length === 0 ? (
              <Text style={styles.emptyText}>{t('notCalibrated')}</Text>
            ) : (
              history.map((item) => {
                const span = item.safe_max_midi - item.safe_min_midi;
                return (
                  <View key={item.id} style={styles.entryRow}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.entryRange}>
                        {formatRangeLabel(item.safe_min_midi, item.safe_max_midi)} •{' '}
                        {item.voice_category.toUpperCase()}
                      </Text>
                      <Text style={styles.entryMeta}>
                        Root {midiToNoteName(item.comfort_root_midi)} • {formatSemitoneSpan(span)} •{' '}
                        {formatDate(item.created_at)}
                      </Text>
                    </View>
                    {item.is_active && (
                      <View style={styles.activePill}>
                        <Text style={styles.activePillText}>ACTIVE</Text>
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </View>
        </>
      )}

      <Pressable
        style={styles.primaryBtn}
        onPress={() => router.push('/(onboarding)/range-finder')}
      >
        <Text style={styles.primaryBtnText}>Recalibrate Vocal Range (800ms Lock)</Text>
      </Pressable>

      <Pressable style={styles.secondaryBtn} onPress={() => router.back()}>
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
  eyebrow: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  title: { color: '#f8fafc', fontSize: 28, fontWeight: '800' },
  loaderBox: { paddingVertical: 40, alignItems: 'center' },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiBox: {
    flex: 1,
    backgroundColor: '#0f172a',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1e293b',
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 4,
  },
  kpiNum: { color: '#4ade80', fontSize: 16, fontWeight: '800', textAlign: 'center' },
  kpiLabel: {
    color: '#94a3b8',
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  card: {
    backgroundColor: '#0f172a',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 16,
    gap: 10,
  },
  cardLabel: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  bigRange: { color: '#f8fafc', fontSize: 24, fontWeight: '800' },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
    paddingTop: 10,
  },
  entryRange: { color: '#f8fafc', fontSize: 15, fontWeight: '800' },
  entryMeta: { color: '#94a3b8', fontSize: 12 },
  activePill: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#4ade80',
    backgroundColor: 'rgba(74, 222, 128, 0.14)',
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  activePillText: { color: '#4ade80', fontSize: 10, fontWeight: '800' },
  emptyText: { color: '#94a3b8', fontSize: 13 },
  primaryBtn: {
    backgroundColor: '#4ade80',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#06101d', fontSize: 14, fontWeight: '800' },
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
