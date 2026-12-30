import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../lib/i18n';

interface TuningMeterProps {
  /** Signed cents offset relative to target note (-50 flat to +50 sharp). */
  cents: number | null;
}

export function TuningMeter({ cents }: TuningMeterProps) {
  const { t } = useI18n();

  const clamped = cents == null ? 0 : Math.max(-50, Math.min(50, cents));
  const pct = ((clamped + 50) / 100) * 100;
  const absCents = cents == null ? null : Math.abs(cents);

  const indicatorColor =
    absCents == null
      ? '#64748b'
      : absCents <= 25
        ? '#4ade80'
        : absCents <= 45
          ? '#fbbf24'
          : '#fb7185';

  const statusText =
    absCents == null
      ? '—'
      : absCents <= 25
        ? t('inTuneLabel')
        : cents! < 0
          ? t('flatLabel')
          : t('sharpLabel');

  return (
    <View style={styles.wrap}>
      <View style={styles.labelsRow}>
        <Text style={styles.edgeLabel}>♭ -50c</Text>
        <Text style={[styles.statusLabel, { color: indicatorColor }]}>{statusText}</Text>
        <Text style={styles.edgeLabel}>+50c ♯</Text>
      </View>

      <View style={styles.track}>
        {/* In-tune green corridor (±20 cents centered) */}
        <View style={styles.sweetSpot} />
        <View style={styles.centerTick} />
        {cents !== null && (
          <View
            style={[
              styles.needle,
              {
                left: `${pct}%`,
                backgroundColor: indicatorColor,
              },
            ]}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  labelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  edgeLabel: { color: '#64748b', fontSize: 11, fontWeight: '700' },
  statusLabel: { fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  track: {
    height: 12,
    borderRadius: 6,
    backgroundColor: '#070b16',
    borderWidth: 1,
    borderColor: '#1e293b',
    position: 'relative',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  sweetSpot: {
    position: 'absolute',
    left: '30%',
    width: '40%',
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(74, 222, 128, 0.14)',
  },
  centerTick: {
    position: 'absolute',
    left: '50%',
    width: 2,
    top: 0,
    bottom: 0,
    marginLeft: -1,
    backgroundColor: '#38bdf8',
  },
  needle: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 5,
    marginLeft: -5,
  },
});
