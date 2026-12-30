import assert from 'node:assert/strict';
import test from 'node:test';
import {
  aggregateSessionStats,
  computeExerciseMastery,
  computeStreakStats,
} from '../lib/progressStats.ts';
import {
  bytesToBase64,
  midiToWavDataUri,
  synthesizeClickDataUri,
  synthesizeWavBytes,
} from '../lib/toneSynth.ts';
import {
  assessVocalSafety,
  parseThroatStatusFromNote,
} from '../lib/vocalSafety.ts';

test('toneSynth: produces valid 16-bit PCM RIFF/WAVE header and base64 data URI', () => {
  const bytes = synthesizeWavBytes(440, 200, { sampleRate: 22050 });
  const header = String.fromCharCode(...bytes.slice(0, 4));
  const wave = String.fromCharCode(...bytes.slice(8, 12));
  const fmt = String.fromCharCode(...bytes.slice(12, 16));
  const dataTag = String.fromCharCode(...bytes.slice(36, 40));

  assert.equal(header, 'RIFF');
  assert.equal(wave, 'WAVE');
  assert.equal(fmt, 'fmt ');
  assert.equal(dataTag, 'data');

  const expectedSamples = Math.floor((22050 * 200) / 1000);
  assert.equal(bytes.length, 44 + expectedSamples * 2);

  const uri = midiToWavDataUri(60, 100);
  assert.ok(uri.startsWith('data:audio/wav;base64,'));
  assert.ok(uri.length > 100);

  const clickUri = synthesizeClickDataUri(true);
  assert.ok(clickUri.startsWith('data:audio/wav;base64,'));
  assert.equal(bytesToBase64(new Uint8Array([77, 97, 110])), 'TWFu');
});

test('progressStats: computes consecutive streaks, deduplicates same-day sessions, and builds 7-day buckets', () => {
  const now = new Date('2026-12-29T18:00:00Z');
  const timestamps = [
    '2026-12-29T15:00:00Z',
    '2026-12-29T11:00:00Z', // same day
    '2026-12-28T10:00:00Z',
    '2026-12-27T09:00:00Z',
    // gap on Dec 26
    '2026-12-25T10:00:00Z',
    '2026-12-24T10:00:00Z',
    '2026-12-23T10:00:00Z',
    '2026-12-22T10:00:00Z',
  ];

  const stats = computeStreakStats(timestamps, now);
  assert.equal(stats.practicedToday, true);
  assert.equal(stats.currentStreakDays, 3);
  assert.equal(stats.longestStreakDays, 4);
  assert.equal(stats.last7Days.length, 7);
  assert.equal(stats.last7Days[6]?.dateKey, '2026-12-29');
  assert.equal(stats.last7Days[6]?.count, 2);
});

test('progressStats: computes mastery levels and session aggregates', () => {
  const sessions = [
    { id: '1', exercise_id: 'pitch-single-note-04', score: 92, created_at: '2026-12-29T10:00:00Z' },
    { id: '2', exercise_id: 'pitch-single-note-04', score: 95, created_at: '2026-12-28T10:00:00Z' },
    { id: '3', exercise_id: 'pitch-breath-center-01', score: 80, created_at: '2026-12-28T09:00:00Z' },
    { id: '4', exercise_id: 'pitch-hummingbird-02', score: 62, created_at: '2026-12-27T09:00:00Z' },
  ];

  const mastery = computeExerciseMastery(sessions);
  assert.equal(mastery['pitch-single-note-04']?.level, 'mastered');
  assert.equal(mastery['pitch-single-note-04']?.bestScore, 95);
  assert.equal(mastery['pitch-breath-center-01']?.level, 'steady');
  assert.equal(mastery['pitch-hummingbird-02']?.level, 'learning');

  const agg = aggregateSessionStats(sessions);
  assert.equal(agg.totalSessions, 4);
  assert.equal(agg.bestScore, 95);
  assert.equal(agg.averageScore, 82);
  assert.equal(agg.recentScores.length, 4);
});

test('vocalSafety: recommends rest on recent strain, hydrate on dryness, and ignores stale logs', () => {
  const now = Date.parse('2026-12-29T18:00:00Z');

  assert.equal(parseThroatStatusFromNote('[strained] tight high notes'), 'strained');
  assert.equal(parseThroatStatusFromNote('[dry] need water'), 'dry');
  assert.equal(parseThroatStatusFromNote('[comfortable] smooth'), 'comfortable');

  const rest = assessVocalSafety(
    [{ checked_in_at: '2026-12-29T12:00:00Z', notes: '[strained] sore' }],
    now
  );
  assert.equal(rest.level, 'rest');
  assert.equal(rest.recommendedMaxExerciseOrder, 2);

  const hydrate = assessVocalSafety(
    [{ checked_in_at: '2026-12-29T08:00:00Z', notes: '[dry] mild' }],
    now
  );
  assert.equal(hydrate.level, 'hydrate');

  const stale = assessVocalSafety(
    [{ checked_in_at: '2026-12-20T08:00:00Z', notes: '[strained] old' }],
    now
  );
  assert.equal(stale.level, 'clear');
});
