import assert from 'node:assert/strict';
import test from 'node:test';
import {
  evaluateDailyGoal,
  sanitizeDailyGoal,
} from '../lib/dailyGoal.ts';
import {
  MAX_BPM,
  MIN_BPM,
  bpmToIntervalMs,
  clampBpm,
  computeTapTempoBpm,
} from '../lib/metronome.ts';
import {
  VOWEL_CUES,
  analyzeSustainFrames,
} from '../lib/sustainAnalytics.ts';

test('sustainAnalytics: computes longest steady hold, stability %, and cents drift', () => {
  assert.equal(VOWEL_CUES.length, 4);

  const result = analyzeSustainFrames([
    { timestampMs: 1000, detectedMidi: 60.05, targetMidi: 60 },
    { timestampMs: 1500, detectedMidi: 59.95, targetMidi: 60 },
    { timestampMs: 2000, detectedMidi: 60.0, targetMidi: 60 }, // 1000ms steady run
    { timestampMs: 2500, detectedMidi: 60.6, targetMidi: 60 }, // +60c off (breaks run)
    { timestampMs: 3000, detectedMidi: null, targetMidi: 60 }, // unvoiced gap
  ]);

  assert.equal(result.durationMs, 2000);
  assert.equal(result.longestSteadyMs, 1000);
  assert.equal(result.voicedFrames, 4);
  assert.equal(result.stabilityPercent, 75);
  assert.ok(result.stdDevCents > 0);
});

test('dailyGoal: evaluates daily completion, adherence across 7 days, and target sanitization', () => {
  assert.equal(sanitizeDailyGoal(3), 3);
  assert.equal(sanitizeDailyGoal(99), 2);

  const now = new Date('2026-12-29T18:00:00Z');
  const progress = evaluateDailyGoal(
    [
      '2026-12-29T09:00:00Z',
      '2026-12-29T12:00:00Z',
      '2026-12-28T10:00:00Z',
      '2026-12-28T11:00:00Z',
      '2026-12-27T10:00:00Z', // only 1 session, below target 2
    ],
    2,
    now
  );

  assert.equal(progress.completedToday, 2);
  assert.equal(progress.progressPct, 100);
  assert.equal(progress.reachedToday, true);
  assert.equal(progress.daysMetInLast7, 2);
});

test('metronome: clamps BPM, computes interval ms, and averages valid tap tempos', () => {
  assert.equal(clampBpm(10), MIN_BPM);
  assert.equal(clampBpm(300), MAX_BPM);
  assert.equal(bpmToIntervalMs(120), 500);

  // 500ms spacing = 120 BPM
  assert.equal(computeTapTempoBpm([1000, 1500, 2000, 2500]), 120);
  // Stale gap (>2500ms) ignored cleanly
  assert.equal(computeTapTempoBpm([1000, 8000, 8600, 9200]), 100);
  assert.equal(computeTapTempoBpm([1000]), null);
});
