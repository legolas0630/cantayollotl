import assert from 'node:assert/strict';
import test from 'node:test';
import {
  VOCAL_ROUTINES,
  buildKeyboardNotes,
  getRoutineById,
  getRoutineExercises,
  isRoutineLockedForTier,
  recommendRoutineForSafety,
} from '../lib/routines.ts';

test('routines: enforces tier gating and resolves routine exercises', () => {
  assert.equal(VOCAL_ROUTINES.length, 3);

  const foundation = getRoutineById('routine-daily-foundation');
  assert.equal(isRoutineLockedForTier(foundation, false), false);
  assert.equal(getRoutineExercises(foundation).length, 4);

  const proCircuit = getRoutineById('routine-pro-mastery');
  assert.equal(isRoutineLockedForTier(proCircuit, false), true);
  assert.equal(isRoutineLockedForTier(proCircuit, true), false);
  assert.equal(getRoutineExercises(proCircuit).length, 5);
});

test('routines: recommends gentle recovery on strain/dryness and scales by tier when clear', () => {
  assert.equal(recommendRoutineForSafety('rest', true).id, 'routine-gentle-recovery');
  assert.equal(recommendRoutineForSafety('hydrate', false).id, 'routine-gentle-recovery');
  assert.equal(recommendRoutineForSafety('clear', false).id, 'routine-daily-foundation');
  assert.equal(recommendRoutineForSafety('clear', true).id, 'routine-pro-mastery');
});

test('routines: buildKeyboardNotes generates 15 chromatic notes with safe-range flags', () => {
  const keys = buildKeyboardNotes(60, 57, 65);
  assert.equal(keys.length, 15);
  assert.equal(keys[0]?.midi, 55); // G3
  assert.equal(keys[0]?.inSafeRange, false);

  const c4 = keys.find((k) => k.midi === 60);
  assert.ok(c4);
  assert.equal(c4.isSharp, false);
  assert.equal(c4.inSafeRange, true);

  const cSharp4 = keys.find((k) => k.midi === 61);
  assert.ok(cSharp4);
  assert.equal(cSharp4.isSharp, true);
  assert.equal(cSharp4.inSafeRange, true);
});
