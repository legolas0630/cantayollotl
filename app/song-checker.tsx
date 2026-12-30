import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { WixaricaDivider } from '../components/YollotlBrand';
import {
  playIntervalSequence,
  playReferenceNote,
  stopAudioCue,
} from '../lib/audioCue';
import { useI18n } from '../lib/i18n';
import { midiToNoteName } from '../lib/music';
import {
  CURATED_VOCAL_BENCHMARKS,
  evaluateSongFit,
  type SongFitStatus,
} from '../lib/songKeyChecker';
import {
  getLocalVocalRange,
  isSupabaseConfigured,
  supabase,
} from '../lib/supabase';

export default function SongKeyCheckerScreen() {
  const router = useRouter();
  const { locale, t } = useI18n();

  const [singerMin, setSingerMin] = useState<number>(48);
  const [singerMax, setSingerMax] = useState<number>(72);
  const [voiceCategory, setVoiceCategory] = useState<string>('default');
  const [songLow, setSongLow] = useState<number>(55); // G3 (Cielito Lindo)
  const [songHigh, setSongHigh] = useState<number>(67); // G4
  const [selectedBenchmarkId, setSelectedBenchmarkId] = useState<string>('cielito-lindo');

  useEffect(() => {
    let active = true;
    (async () => {
      let min = 48;
      let max = 72;
      let cat = 'default';
      try {
        if (isSupabaseConfigured) {
          const {
            data: { user },
          } = await supabase.auth.getUser();
          if (user) {
            const { data: range } = await supabase
              .from('vocal_ranges')
              .select('safe_min_midi, safe_max_midi, voice_category')
              .eq('user_id', user.id)
              .eq('is_active', true)
              .maybeSingle();
            if (range) {
              min = range.safe_min_midi;
              max = range.safe_max_midi;
              cat = range.voice_category;
            }
          }
        }
      } catch {}

      if (cat === 'default') {
        const local = await getLocalVocalRange();
        if (local) {
          min = local.safe_min_midi;
          max = local.safe_max_midi;
          cat = local.voice_category;
        }
      }

      if (active) {
        setSingerMin(min);
        setSingerMax(max);
        setVoiceCategory(cat);
      }
    })();

    return () => {
      active = false;
      stopAudioCue();
    };
  }, []);

  const evaluation = useMemo(
    () => evaluateSongFit(songLow, songHigh, singerMin, singerMax),
    [songLow, songHigh, singerMin, singerMax]
  );

  const verdictCopy = (status: SongFitStatus): { label: string; color: string } => {
    switch (status) {
      case 'comfortable':
        return {
          label: locale === 'es' ? 'Cabe cómodamente en tu voz' : 'Fits comfortably in your range',
          color: '#4ade80',
        };
      case 'stretch':
        return {
          label: locale === 'es' ? 'Ligero estiramiento (1–2 st)' : 'Light stretch (1–2 st)',
          color: '#38bdf8',
        };
      case 'too-high':
        return {
          label: locale === 'es' ? 'Un poco alta — baja la tonalidad' : 'Sits high — transpose down',
          color: '#fbbf24',
        };
      case 'too-low':
        return {
          label: locale === 'es' ? 'Un poco grave — sube la tonalidad' : 'Sits low — transpose up',
          color: '#fbbf24',
        };
      case 'span-too-wide':
        return {
          label:
            locale === 'es'
              ? 'Extensión más amplia que tu rango actual'
              : 'Wider than your current calibrated span',
          color: '#fb7185',
        };
    }
  };

  const verdict = verdictCopy(evaluation.status);
  const shiftLabel =
    evaluation.recommendedShiftSemitones === 0
      ? '0 st (Original Key)'
      : `${evaluation.recommendedShiftSemitones > 0 ? '+' : ''}${evaluation.recommendedShiftSemitones} st`;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <WixaricaDivider />

      <View style={styles.header}>
        <Text style={styles.eyebrow}>{t('songCheckerEyebrow')}</Text>
        <Text style={styles.title}>{t('songCheckerTitle')}</Text>
        <Text style={styles.subtitle}>{t('songCheckerSubtitle')}</Text>
      </View>

      <View style={styles.rangeStrip}>
        <Text style={styles.stripLabel}>
          {t('calibratedRange')}:{' '}
          <Text style={styles.stripStrong}>
            {midiToNoteName(singerMin)} – {midiToNoteName(singerMax)} ({voiceCategory.toUpperCase()})
          </Text>
        </Text>
      </View>

      {/* Curated Mexican & Classic Benchmarks */}
      <View style={styles.card}>
        <Text style={styles.cardLabel}>{t('songBenchmarks')}</Text>
        <View style={styles.benchmarkList}>
          {CURATED_VOCAL_BENCHMARKS.map((song) => {
            const active = song.id === selectedBenchmarkId;
            return (
              <Pressable
                key={song.id}
                style={[styles.benchmarkBtn, active && styles.benchmarkBtnActive]}
                onPress={() => {
                  setSelectedBenchmarkId(song.id);
                  setSongLow(song.lowMidi);
                  setSongHigh(song.highMidi);
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.benchmarkTitle}>{song.title}</Text>
                  <Text style={styles.benchmarkSub}>{song.subtitle[locale]}</Text>
                </View>
                <Text style={styles.benchmarkNotes}>
                  {midiToNoteName(song.lowMidi)}–{midiToNoteName(song.highMidi)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Custom Low / High Note Controls */}
      <View style={styles.card}>
        <Text style={styles.cardLabel}>{t('songLowNote')}</Text>
        <View style={styles.stepperRow}>
          <Pressable
            style={styles.stepBtn}
            onPress={() => {
              setSelectedBenchmarkId('custom');
              setSongLow((m) => Math.max(36, m - 1));
            }}
          >
            <Text style={styles.stepBtnText}>−1</Text>
          </Pressable>
          <Pressable
            style={styles.noteCenter}
            onPress={() => playReferenceNote(songLow, 700)}
          >
            <Text style={styles.noteCenterText}>♪ {midiToNoteName(songLow)}</Text>
          </Pressable>
          <Pressable
            style={styles.stepBtn}
            onPress={() => {
              setSelectedBenchmarkId('custom');
              setSongLow((m) => Math.min(songHigh, m + 1));
            }}
          >
            <Text style={styles.stepBtnText}>+1</Text>
          </Pressable>
        </View>

        <Text style={[styles.cardLabel, { marginTop: 8 }]}>{t('songHighNote')}</Text>
        <View style={styles.stepperRow}>
          <Pressable
            style={styles.stepBtn}
            onPress={() => {
              setSelectedBenchmarkId('custom');
              setSongHigh((m) => Math.max(songLow, m - 1));
            }}
          >
            <Text style={styles.stepBtnText}>−1</Text>
          </Pressable>
          <Pressable
            style={styles.noteCenter}
            onPress={() => playReferenceNote(songHigh, 700)}
          >
            <Text style={styles.noteCenterText}>♪ {midiToNoteName(songHigh)}</Text>
          </Pressable>
          <Pressable
            style={styles.stepBtn}
            onPress={() => {
              setSelectedBenchmarkId('custom');
              setSongHigh((m) => Math.min(88, m + 1));
            }}
          >
            <Text style={styles.stepBtnText}>+1</Text>
          </Pressable>
        </View>
      </View>

      {/* Fit Verdict & Recommended Transposition */}
      <View style={[styles.verdictCard, { borderColor: verdict.color }]}>
        <Text style={[styles.verdictBadge, { color: verdict.color }]}>
          {verdict.label}
        </Text>
        <Text style={styles.shiftLabel}>{t('songShiftLabel')}</Text>
        <Text style={styles.shiftValue}>{shiftLabel}</Text>
        <Text style={styles.transposedText}>
          {evaluation.transposedRangeLabel} ({evaluation.songSpanSemitones} st)
        </Text>
        <Pressable
          style={styles.primaryBtn}
          onPress={() =>
            playIntervalSequence(evaluation.transposedLowMidi, evaluation.transposedHighMidi)
          }
        >
          <Text style={styles.primaryBtnText}>♪ {t('songPreviewSpan')}</Text>
        </Pressable>
      </View>

      <Pressable
        style={styles.secondaryBtn}
        onPress={() => {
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
    gap: 14,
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
  rangeStrip: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 12,
    alignItems: 'center',
  },
  stripLabel: { color: '#94a3b8', fontSize: 12, fontWeight: '600' },
  stripStrong: { color: '#4ade80', fontWeight: '800' },
  card: {
    backgroundColor: '#0f172a',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 14,
    gap: 10,
  },
  cardLabel: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  benchmarkList: { gap: 8 },
  benchmarkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#070b16',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 11,
  },
  benchmarkBtnActive: {
    borderColor: '#4ade80',
    backgroundColor: 'rgba(74, 222, 128, 0.10)',
  },
  benchmarkTitle: { color: '#f8fafc', fontSize: 14, fontWeight: '800' },
  benchmarkSub: { color: '#94a3b8', fontSize: 11 },
  benchmarkNotes: { color: '#38bdf8', fontSize: 12, fontWeight: '800' },
  stepperRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  stepBtn: {
    backgroundColor: '#070b16',
    borderColor: '#334155',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 18,
  },
  stepBtnText: { color: '#f8fafc', fontSize: 15, fontWeight: '800' },
  noteCenter: {
    flex: 1,
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderColor: '#38bdf8',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  noteCenterText: { color: '#e0f2fe', fontSize: 15, fontWeight: '800' },
  verdictCard: {
    backgroundColor: '#0f172a',
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 18,
    alignItems: 'center',
    gap: 8,
  },
  verdictBadge: { fontSize: 15, fontWeight: '800', textAlign: 'center' },
  shiftLabel: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginTop: 4,
  },
  shiftValue: { color: '#f8fafc', fontSize: 30, fontWeight: '800' },
  transposedText: { color: '#cbd5e1', fontSize: 13, fontWeight: '700' },
  primaryBtn: {
    backgroundColor: '#4ade80',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    width: '100%',
    marginTop: 6,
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
