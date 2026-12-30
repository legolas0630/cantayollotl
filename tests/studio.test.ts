import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BREATH_PATTERNS,
  getBreathPatternById,
  getCycleDurationSeconds,
  resolveBreathStateAtSecond,
} from '../lib/breathwork.ts';
import { generateEarQuestion } from '../lib/earTraining.ts';
import { buildVocalJournalReport } from '../lib/journalExport.ts';
import {
  aggregateSessionStats,
  computeStreakStats,
} from '../lib/progressStats.ts';
import {
  computeRangeSpanStats,
  formatSemitoneSpan,
} from '../lib/rangeAnalytics.ts';
import { assessVocalSafety } from '../lib/vocalSafety.ts';

test('breathwork: resolves phases deterministically across cycles and completes cleanly', () => {
  assert.equal(BREATH_PATTERNS.length, 3);
  const hiss = getBreathPatternById('breath-singers-hiss');
  assert.equal(getCycleDurationSeconds(hiss), 14); // 4 + 2 + 8

  const s0 = resolveBreathStateAtSecond(hiss, 1);
  assert.equal(s0.phase.kind, 'inhale');
  assert.equal(s0.completed, false);

  const s1 = resolveBreathStateAtSecond(hiss, 5);
  assert.equal(s1.phase.kind, 'hold');

  const s2 = resolveBreathStateAtSecond(hiss, 8);
  assert.equal(s2.phase.kind, 'exhale');

  const done = resolveBreathStateAtSecond(hiss, 14 * hiss.recommendedCycles + 1);
  assert.equal(done.completed, true);
});

test('rangeAnalytics: computes semitone span, octave formatting, and growth delta', () => {
  assert.equal(formatSemitoneSpan(12), '1 oct');
  assert.equal(formatSemitoneSpan(19), '1 oct + 7 st');
  assert.equal(formatSemitoneSpan(7), '7 st');

  const stats = computeRangeSpanStats([
    {
      id: 'r2',
      voice_category: 'tenor',
      comfort_root_midi: 58,
      safe_min_midi: 48,
      safe_max_midi: 70, // 22 st
      is_active: true,
      created_at: '2026-12-29T10:00:00Z',
    },
    {
      id: 'r1',
      voice_category: 'tenor',
      comfort_root_midi: 57,
      safe_min_midi: 50,
      safe_max_midi: 67, // 17 st
      is_active: false,
      created_at: '2026-12-10T10:00:00Z',
    },
  ]);

  assert.equal(stats.totalCalibrations, 2);
  assert.equal(stats.activeSpanSemitones, 22);
  assert.equal(stats.spanDeltaSinceFirst, 5);
  assert.equal(stats.lowestEverMidi, 48);
  assert.equal(stats.highestEverMidi, 70);
});

test('earTraining: generates 4 unique choices with notes bounded inside calibrated range', () => {
  let seed = 0.23;
  const rng = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };

  for (let i = 0; i < 15; i++) {
    const q = generateEarQuestion(52, 68, rng);
    assert.ok(q.rootMidi >= 52 && q.rootMidi <= 68);
    assert.ok(q.targetMidi >= 52 && q.targetMidi <= 68);
    assert.equal(q.choices.length, 4);
    const ids = new Set(q.choices.map((c) => c.id));
    assert.equal(ids.size, 4);
    assert.ok(ids.has(q.answer.id));
  }
});

test('journalExport: builds privacy-safe bilingual text summary in EN and ES', () => {
  const streak = computeStreakStats(['2026-12-29T10:00:00Z'], new Date('2026-12-29T15:00:00Z'));
  const aggregates = aggregateSessionStats([
    { exercise_id: 'pitch-single-note-04', score: 91, created_at: '2026-12-29T10:00:00Z' },
  ]);
  const safety = assessVocalSafety([]);

  const en = buildVocalJournalReport({
    locale: 'en',
    streak,
    aggregates,
    activeRange: {
      voice_category: 'alto',
      comfort_root_midi: 60,
      safe_min_midi: 53,
      safe_max_midi: 74,
    },
    safety,
    generatedAtIso: '2026-12-29T15:00:00Z',
  });
  assert.ok(en.includes('CantaYollotl — Vocal Training Report (2026-12-29)'));
  assert.ok(en.includes('F3 – D5 (ALTO)'));
  assert.ok(en.includes('zero audio recorded'));

  const es = buildVocalJournalReport({
    locale: 'es',
    streak,
    aggregates,
    activeRange: null,
    safety,
    generatedAtIso: '2026-12-29T15:00:00Z',
  });
  assert.ok(es.includes('Resumen Vocal (2026-12-29)'));
  assert.ok(es.includes('Sin calibrar'));
  assert.ok(es.includes('cero audio grabado'));
});
