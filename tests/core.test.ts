import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifyVoiceCategory,
  freqToMidi,
  midiToCentsOffset,
  midiToFreq,
  midiToNoteName,
  scorePitchFrames,
  transposeSequence,
} from '../lib/music.ts';
import {
  VOCAL_EXERCISES,
  getExerciseById,
  isExerciseLockedForTier,
} from '../lib/exercises.ts';
import {
  enqueueCheckinItem,
  enqueueSessionItem,
  flushOfflineQueues,
  getOfflineQueueCounts,
  type KeyValueStorage,
} from '../lib/offlineQueue.ts';

function createMemoryStorage(): KeyValueStorage {
  const map = new Map<string, string>();
  return {
    async getItem(key) {
      return map.get(key) ?? null;
    },
    async setItem(key, value) {
      map.set(key, value);
    },
    async deleteItem(key) {
      map.delete(key);
    },
  };
}

test('music: MIDI/frequency conversions and note names', () => {
  assert.equal(Math.round(midiToFreq(69)), 440);
  assert.equal(Math.round(freqToMidi(440)), 69);
  assert.equal(midiToNoteName(60), 'C4');
  assert.equal(midiToNoteName(48), 'C3');
  assert.equal(midiToCentsOffset(60.5, 60), 50);
  assert.equal(classifyVoiceCategory(50, 44, 62), 'baritone');
  assert.equal(classifyVoiceCategory(69, 60, 81), 'soprano');
});

test('music: scorePitchFrames strictly excludes count-in frames', () => {
  const countInOnly = scorePitchFrames([
    { detectedMidi: 60, targetMidi: 60, isCountIn: true },
    { detectedMidi: 60, targetMidi: 60, isCountIn: true },
  ]);
  assert.equal(countInOnly.scoredFrames, 0);
  assert.equal(countInOnly.score, 0);

  const mixed = scorePitchFrames([
    { detectedMidi: 48, targetMidi: 60, isCountIn: true },
    { detectedMidi: 60.05, targetMidi: 60, isCountIn: false },
    { detectedMidi: 59.95, targetMidi: 60, isCountIn: false },
  ]);
  assert.equal(mixed.scoredFrames, 2);
  assert.equal(mixed.inTuneFrames, 2);
  assert.equal(mixed.score, 100);
});

test('music: transposeSequence keeps notes inside calibrated safe bounds', () => {
  const transposed = transposeSequence([0, 4, 7, 12], 70, 50, 74);
  for (const midi of transposed) {
    assert.ok(midi >= 50 && midi <= 74, `expected ${midi} in [50, 74]`);
  }
});

test('exercises: enforces free tier for 1-4 and Pro gating for 5+', () => {
  assert.equal(VOCAL_EXERCISES.length, 8);
  const ex4 = getExerciseById('pitch-single-note-04');
  assert.equal(ex4.order, 4);
  assert.equal(isExerciseLockedForTier(ex4, false), false);

  for (const ex of VOCAL_EXERCISES) {
    if (ex.order <= 4) {
      assert.equal(isExerciseLockedForTier(ex, false), false);
    } else {
      assert.equal(isExerciseLockedForTier(ex, false), true);
      assert.equal(isExerciseLockedForTier(ex, true), false);
    }
  }
});

test('offlineQueue: buffers sessions and checkins, preserves failures, and flushes cleanly', async () => {
  const storage = createMemoryStorage();
  await enqueueSessionItem(storage, {
    exercise_id: 'pitch-single-note-04',
    score: 94,
    scored_frames: 120,
  });
  await enqueueCheckinItem(storage, {
    throat_status: 'comfortable',
    notes: 'felt relaxed',
  });

  const before = await getOfflineQueueCounts(storage);
  assert.deepEqual(before, { sessions: 1, checkins: 1 });

  // Simulate offline failure: nothing should be lost
  const offlineFlush = await flushOfflineQueues(storage, 'user-123', {
    insertSession: async () => ({ error: new Error('network down') }),
    insertCheckin: async () => ({ error: new Error('network down') }),
  });
  assert.equal(offlineFlush.flushedSessions, 0);
  assert.equal(offlineFlush.remainingSessions, 1);
  assert.equal(offlineFlush.remainingCheckins, 1);

  // Reconnect: verify sanitized payloads flush and queues empty
  const insertedSessions: Array<Record<string, unknown>> = [];
  const insertedCheckins: Array<Record<string, unknown>> = [];

  const onlineFlush = await flushOfflineQueues(storage, 'user-123', {
    insertSession: async (row) => {
      insertedSessions.push(row);
      return { error: null };
    },
    insertCheckin: async (row) => {
      insertedCheckins.push(row);
      return { error: null };
    },
  });

  assert.equal(onlineFlush.flushedSessions, 1);
  assert.equal(onlineFlush.flushedCheckins, 1);
  assert.equal(onlineFlush.remainingSessions, 0);
  assert.equal(onlineFlush.remainingCheckins, 0);
  assert.deepEqual(insertedSessions[0], {
    user_id: 'user-123',
    exercise_id: 'pitch-single-note-04',
    score: 94,
  });
  assert.deepEqual(insertedCheckins[0], {
    user_id: 'user-123',
    notes: '[comfortable] felt relaxed',
  });

  const after = await getOfflineQueueCounts(storage);
  assert.deepEqual(after, { sessions: 0, checkins: 0 });
});
