export type VoiceCategory =
  | 'bass'
  | 'baritone'
  | 'tenor'
  | 'alto'
  | 'mezzo'
  | 'soprano';

const NOTE_NAMES = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
] as const;

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function freqToMidi(freq: number): number {
  if (!Number.isFinite(freq) || freq <= 0) return 0;
  return 69 + 12 * Math.log2(freq / 440);
}

export function midiToNoteName(midi: number): string {
  if (!Number.isFinite(midi)) return '—';
  const rounded = Math.round(midi);
  const idx = ((rounded % 12) + 12) % 12;
  const name = NOTE_NAMES[idx] ?? 'C';
  const octave = Math.floor(rounded / 12) - 1;
  return `${name}${octave}`;
}

export function midiToCentsOffset(detectedMidi: number, targetMidi: number): number {
  return Math.round((detectedMidi - targetMidi) * 100);
}

export function classifyVoiceCategory(
  comfortRootMidi: number,
  safeMinMidi: number,
  safeMaxMidi: number
): VoiceCategory {
  const center = Number.isFinite(comfortRootMidi)
    ? comfortRootMidi
    : (safeMinMidi + safeMaxMidi) / 2;

  if (center < 49) return 'bass';
  if (center < 54) return 'baritone';
  if (center < 59) return 'tenor';
  if (center < 63) return 'alto';
  if (center < 67) return 'mezzo';
  return 'soprano';
}

export interface PitchScoreFrame {
  detectedMidi: number | null;
  targetMidi: number;
  isCountIn?: boolean;
}

export interface SessionScoreSummary {
  score: number;
  scoredFrames: number;
  inTuneFrames: number;
  averageAbsCents: number;
}

/**
 * Computes a 0-100 session accuracy score.
 * Count-in frames (`isCountIn === true`) are strictly excluded.
 */
export function scorePitchFrames(
  frames: ReadonlyArray<PitchScoreFrame>,
  toleranceCents = 50
): SessionScoreSummary {
  let scoredFrames = 0;
  let inTuneFrames = 0;
  let totalAbsCents = 0;
  let totalQuality = 0;

  for (const frame of frames) {
    if (frame.isCountIn) continue;
    if (frame.detectedMidi == null || !Number.isFinite(frame.detectedMidi)) continue;

    scoredFrames += 1;
    const absCents = Math.abs(midiToCentsOffset(frame.detectedMidi, frame.targetMidi));
    totalAbsCents += absCents;

    if (absCents <= toleranceCents) {
      inTuneFrames += 1;
    }

    // Smooth per-frame credit: 100% within 15 cents, linear decay to 0% at 150 cents
    const quality =
      absCents <= 15
        ? 1
        : absCents >= 150
          ? 0
          : 1 - (absCents - 15) / (150 - 15);
    totalQuality += quality;
  }

  if (scoredFrames === 0) {
    return {
      score: 0,
      scoredFrames: 0,
      inTuneFrames: 0,
      averageAbsCents: 0,
    };
  }

  return {
    score: Math.round((totalQuality / scoredFrames) * 100),
    scoredFrames,
    inTuneFrames,
    averageAbsCents: Math.round(totalAbsCents / scoredFrames),
  };
}

/**
 * Transposes relative semitone offsets onto a root MIDI note while keeping
 * every note inside optional safe vocal range bounds (shifting octaves if needed).
 */
export function transposeSequence(
  semitoneOffsets: ReadonlyArray<number>,
  rootMidi: number,
  safeMinMidi = 36,
  safeMaxMidi = 88
): number[] {
  if (semitoneOffsets.length === 0) return [];
  let minOffset = Infinity;
  let maxOffset = -Infinity;
  for (const o of semitoneOffsets) {
    if (o < minOffset) minOffset = o;
    if (o > maxOffset) maxOffset = o;
  }

  let adjustedRoot = Math.round(rootMidi);
  while (adjustedRoot + maxOffset > safeMaxMidi && adjustedRoot - 12 + minOffset >= safeMinMidi) {
    adjustedRoot -= 12;
  }
  while (adjustedRoot + minOffset < safeMinMidi && adjustedRoot + 12 + maxOffset <= safeMaxMidi) {
    adjustedRoot += 12;
  }

  return semitoneOffsets.map((offset) => {
    const raw = adjustedRoot + offset;
    return Math.min(safeMaxMidi, Math.max(safeMinMidi, raw));
  });
}
