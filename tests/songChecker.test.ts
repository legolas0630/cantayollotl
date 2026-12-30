import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DAILY_HYDRATION_GOAL,
  adjustHydrationGlasses,
  createFreshHydrationState,
  hydrationProgressPct,
  normalizeHydrationState,
} from '../lib/hydration.ts';
import {
  CURATED_VOCAL_BENCHMARKS,
  evaluateSongFit,
} from '../lib/songKeyChecker.ts';

test('songKeyChecker: classifies comfortable, stretch, too-high, too-low, and span-too-wide accurately', () => {
  assert.ok(CURATED_VOCAL_BENCHMARKS.length >= 5);

  const comfy = evaluateSongFit(55, 67, 48, 72);
  assert.equal(comfy.status, 'comfortable');
  assert.equal(comfy.recommendedShiftSemitones, 0);

  const stretch = evaluateSongFit(55, 74, 48, 72);
  assert.equal(stretch.status, 'stretch');
  assert.equal(stretch.recommendedShiftSemitones, -2);
  assert.equal(stretch.transposedHighMidi, 72);

  const tooHigh = evaluateSongFit(60, 76, 48, 70);
  assert.equal(tooHigh.status, 'too-high');
  assert.ok(tooHigh.recommendedShiftSemitones <= -6);
  assert.ok(tooHigh.transposedHighMidi <= 70);
  assert.ok(tooHigh.transposedLowMidi >= 48);

  const tooLow = evaluateSongFit(42, 54, 50, 74);
  assert.equal(tooLow.status, 'too-low');
  assert.ok(tooLow.recommendedShiftSemitones >= 8);
  assert.ok(tooLow.transposedLowMidi >= 50);

  const tooWide = evaluateSongFit(45, 78, 52, 68);
  assert.equal(tooWide.status, 'span-too-wide');
});

test('hydration: resets on new day, clamps glass adjustments, and computes progress %', () => {
  const day1 = new Date('2026-12-28T15:00:00Z');
  const day2 = new Date('2026-12-29T15:00:00Z');

  let state = createFreshHydrationState(day1);
  state = adjustHydrationGlasses(state, 4, day1);
  assert.equal(state.glasses, 4);
  assert.equal(hydrationProgressPct(state.glasses), 50);

  // Decrement below zero clamps at 0
  const zeroed = adjustHydrationGlasses(state, -10, day1);
  assert.equal(zeroed.glasses, 0);

  // New day resets automatically to 0
  const nextDay = normalizeHydrationState(state, day2);
  assert.equal(nextDay.dateKey, '2026-12-29');
  assert.equal(nextDay.glasses, 0);
  assert.equal(hydrationProgressPct(DAILY_HYDRATION_GOAL), 100);
});
