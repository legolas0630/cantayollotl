import React, { useCallback, useEffect, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { WixaricaDivider } from '../components/YollotlBrand';
import {
  getAudioRouteInfo,
  setSimulatedHighLatency,
  subscribeAudioRoute,
  type AudioRouteInfo,
} from '../lib/audioRoute';
import { useI18n } from '../lib/i18n';
import {
  flushOfflineQueue,
  getPendingOfflineCounts,
  isSupabaseConfigured,
} from '../lib/supabase';
import { yinAvailable } from '../modules/pitch-engine/yin';

export default function DiagnosticsScreen() {
  const router = useRouter();
  const { t } = useI18n();

  const [route, setRoute] = useState<AudioRouteInfo>({
    hasHighLatency: false,
    routeName: 'Checking…',
    routeType: 'unknown',
  });
  const [simBt, setSimBt] = useState<boolean>(false);
  const [queueCounts, setQueueCounts] = useState({ sessions: 0, checkins: 0 });
  const [flushMsg, setFlushMsg] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const [r, counts] = await Promise.all([
      getAudioRouteInfo(),
      getPendingOfflineCounts(),
    ]);
    setRoute(r);
    setQueueCounts(counts);
  }, []);

  useEffect(() => {
    void refresh();
    return subscribeAudioRoute((info) => setRoute(info));
  }, [refresh]);

  const toggleSimulatedBluetooth = () => {
    const next = !simBt;
    setSimBt(next);
    setSimulatedHighLatency(next ? true : null);
  };

  const handleFlush = async () => {
    const res = await flushOfflineQueue();
    setFlushMsg(
      `Flushed ${res.flushedSessions} sessions & ${res.flushedCheckins} check-ins (${res.remainingSessions + res.remainingCheckins} remaining).`
    );
    await refresh();
  };

  const nativeYin = yinAvailable();
  const rcConfigured = Boolean(
    Platform.OS === 'ios'
      ? process.env.EXPO_PUBLIC_RC_IOS_API_KEY
      : process.env.EXPO_PUBLIC_RC_ANDROID_API_KEY
  );

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <WixaricaDivider />
      <Text style={styles.eyebrow}>{t('diagnosticsEyebrow')}</Text>
      <Text style={styles.title}>{t('diagnosticsTitle')}</Text>

      <View style={styles.card}>
        <Text style={styles.cardLabel}>Audio & Pitch Engine</Text>
        <Row label="Native C++ YIN Bridge" value={nativeYin ? 'ACTIVE' : 'PRACTICE SIM'} ok={nativeYin} />
        <Row label="Audio Route" value={route.routeName} ok={!route.hasHighLatency} />
        <Row
          label="High Latency (BT HFP/SCO)"
          value={route.hasHighLatency ? 'TRUE (AUTO-LOCK BLOCKED)' : 'FALSE'}
          ok={!route.hasHighLatency}
        />
        <Pressable style={styles.secondaryBtn} onPress={toggleSimulatedBluetooth}>
          <Text style={styles.secondaryBtnText}>
            {simBt ? 'Clear Simulated Bluetooth Latency' : 'Simulate Bluetooth High-Latency Route'}
          </Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardLabel}>Backend, Billing & Offline Queue</Text>
        <Row label="Supabase Env" value={isSupabaseConfigured ? 'CONFIGURED' : 'MISSING'} ok={isSupabaseConfigured} />
        <Row label="RevenueCat Client Key" value={rcConfigured ? 'CONFIGURED' : 'MISSING'} ok={rcConfigured} />
        <Row label="Queued Offline Sessions" value={String(queueCounts.sessions)} ok={queueCounts.sessions === 0} />
        <Row label="Queued Offline Check-ins" value={String(queueCounts.checkins)} ok={queueCounts.checkins === 0} />
        <Pressable style={styles.primaryBtn} onPress={handleFlush}>
          <Text style={styles.primaryBtnText}>Flush Offline Queue Now</Text>
        </Pressable>
        {flushMsg && <Text style={styles.metaText}>{flushMsg}</Text>}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardLabel}>Privacy & Hard Boundaries</Text>
        <Text style={styles.metaText}>
          • Raw microphone audio is never recorded, written to disk, or uploaded.{'\n'}
          • Billing authority is enforced exclusively by RevenueCat webhooks and PostgreSQL triggers.{'\n'}
          • Account deletion uses scoped public.delete_user_account() RPC.
        </Text>
      </View>

      <Pressable style={styles.secondaryBtn} onPress={() => router.back()}>
        <Text style={styles.secondaryBtnText}>{t('backHome')}</Text>
      </Pressable>
    </ScrollView>
  );
}

function Row({ label, value, ok }: { label: string; value: string; ok: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowVal, { color: ok ? '#4ade80' : '#fbbf24' }]}>{value}</Text>
    </View>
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
  title: { color: '#f8fafc', fontSize: 26, fontWeight: '800' },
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
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  rowLabel: { color: '#cbd5e1', fontSize: 13 },
  rowVal: { fontSize: 12, fontWeight: '800' },
  metaText: { color: '#94a3b8', fontSize: 13, lineHeight: 20 },
  primaryBtn: {
    backgroundColor: '#4ade80',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#06101d', fontSize: 14, fontWeight: '800' },
  secondaryBtn: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
    paddingVertical: 12,
    alignItems: 'center',
  },
  secondaryBtnText: { color: '#e2e8f0', fontSize: 14, fontWeight: '700' },
});
