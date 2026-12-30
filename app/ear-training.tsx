import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { WixaricaDivider } from '../components/YollotlBrand';
import {
  playErrorHaptic,
  playIntervalSequence,
  playLockHaptic,
  stopAudioCue,
} from '../lib/audioCue';
import {
  generateEarQuestion,
  type EarIntervalOption,
  type EarQuestion,
} from '../lib/earTraining';
import { useI18n } from '../lib/i18n';
import { midiToNoteName } from '../lib/music';
import { getLocalVocalRange, isSupabaseConfigured, supabase } from '../lib/supabase';

export default function EarTrainingScreen() {
  const router = useRouter();
  const { locale, t } = useI18n();

  const [bounds, setBounds] = useState<{ min: number; max: number }>({ min: 48, max: 72 });
  const [question, setQuestion] = useState<EarQuestion>(() => generateEarQuestion(48, 72));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [correctCount, setCorrectCount] = useState<number>(0);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);

  useEffect(() => {
    let active = true;
    (async () => {
      let min = 48;
      let max = 72;
      try {
        if (isSupabaseConfigured) {
          const {
            data: { user },
          } = await supabase.auth.getUser();
          if (user) {
            const { data: range } = await supabase
              .from('vocal_ranges')
              .select('safe_min_midi, safe_max_midi')
              .eq('user_id', user.id)
              .eq('is_active', true)
              .maybeSingle();
            if (range) {
              min = range.safe_min_midi;
              max = range.safe_max_midi;
            }
          }
        }
      } catch {}

      if (min === 48 && max === 72) {
        const local = await getLocalVocalRange();
        if (local) {
          min = local.safe_min_midi;
          max = local.safe_max_midi;
        }
      }

      if (active) {
        setBounds({ min, max });
        const q = generateEarQuestion(min, max);
        setQuestion(q);
        playIntervalSequence(q.rootMidi, q.targetMidi);
      }
    })();

    return () => {
      active = false;
      stopAudioCue();
    };
  }, []);

  const handleReplay = useCallback(() => {
    playIntervalSequence(question.rootMidi, question.targetMidi);
  }, [question.rootMidi, question.targetMidi]);

  const handlePick = (choice: EarIntervalOption) => {
    if (selectedId !== null) return;
    setSelectedId(choice.id);
    setTotalCount((n) => n + 1);
    if (choice.id === question.answer.id) {
      setCorrectCount((n) => n + 1);
      setStreak((s) => s + 1);
      playLockHaptic();
    } else {
      setStreak(0);
      playErrorHaptic();
    }
  };

  const handleNext = () => {
    const nextQ = generateEarQuestion(bounds.min, bounds.max);
    setSelectedId(null);
    setQuestion(nextQ);
    playIntervalSequence(nextQ.rootMidi, nextQ.targetMidi);
  };

  const accuracy = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;
  const isAnswered = selectedId !== null;
  const isCorrect = selectedId === question.answer.id;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <WixaricaDivider />

      <View style={styles.header}>
        <Text style={styles.eyebrow}>{t('earEyebrow')}</Text>
        <Text style={styles.title}>{t('earTitle')}</Text>
        <Text style={styles.subtitle}>{t('earSubtitle')}</Text>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statBox}>
          <Text style={styles.statNum}>{streak}</Text>
          <Text style={styles.statCaption}>Streak</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={[styles.statNum, { color: '#38bdf8' }]}>{accuracy}%</Text>
          <Text style={styles.statCaption}>{t('avgAccuracy')}</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={[styles.statNum, { color: '#fbbf24' }]}>
            {correctCount}/{totalCount}
          </Text>
          <Text style={styles.statCaption}>Score</Text>
        </View>
      </View>

      <View style={styles.playCard}>
        <Text style={styles.noteReveal}>
          {isAnswered
            ? `${midiToNoteName(question.rootMidi)} → ${midiToNoteName(question.targetMidi)}`
            : `${midiToNoteName(question.rootMidi)} → ?`}
        </Text>
        <Pressable style={styles.playBtn} onPress={handleReplay}>
          <Text style={styles.playBtnText}>♪ {t('earPlayInterval')}</Text>
        </Pressable>
        {isAnswered && (
          <Text style={[styles.feedbackText, { color: isCorrect ? '#4ade80' : '#fb7185' }]}>
            {isCorrect
              ? `${t('earCorrect')} (${question.answer.label[locale]})`
              : `${t('earIncorrect')} ${question.answer.label[locale]}`}
          </Text>
        )}
      </View>

      <View style={styles.choices}>
        {question.choices.map((choice) => {
          const isPicked = selectedId === choice.id;
          const isRightAnswer = isAnswered && choice.id === question.answer.id;
          const isWrongPick = isAnswered && isPicked && !isRightAnswer;

          return (
            <Pressable
              key={choice.id}
              style={[
                styles.choiceBtn,
                isRightAnswer && styles.choiceCorrect,
                isWrongPick && styles.choiceWrong,
              ]}
              onPress={() => handlePick(choice)}
              disabled={isAnswered}
            >
              <Text style={styles.choiceText}>{choice.label[locale]}</Text>
            </Pressable>
          );
        })}
      </View>

      {isAnswered && (
        <Pressable style={styles.primaryBtn} onPress={handleNext}>
          <Text style={styles.primaryBtnText}>{t('earNextQuestion')}</Text>
        </Pressable>
      )}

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
  statsRow: { flexDirection: 'row', gap: 10 },
  statBox: {
    flex: 1,
    backgroundColor: '#0f172a',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
    paddingVertical: 12,
    alignItems: 'center',
    gap: 2,
  },
  statNum: { color: '#4ade80', fontSize: 18, fontWeight: '800' },
  statCaption: { color: '#94a3b8', fontSize: 11, fontWeight: '700' },
  playCard: {
    backgroundColor: '#0f172a',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 22,
    alignItems: 'center',
    gap: 14,
  },
  noteReveal: { color: '#f8fafc', fontSize: 32, fontWeight: '800', letterSpacing: 1 },
  playBtn: {
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
    borderColor: '#38bdf8',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 22,
    paddingVertical: 11,
  },
  playBtnText: { color: '#e0f2fe', fontSize: 15, fontWeight: '800' },
  feedbackText: { fontSize: 14, fontWeight: '800', textAlign: 'center' },
  choices: { gap: 10 },
  choiceBtn: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  choiceCorrect: {
    borderColor: '#4ade80',
    backgroundColor: 'rgba(74, 222, 128, 0.16)',
  },
  choiceWrong: {
    borderColor: '#fb7185',
    backgroundColor: 'rgba(251, 113, 133, 0.16)',
  },
  choiceText: { color: '#f8fafc', fontSize: 15, fontWeight: '700' },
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
