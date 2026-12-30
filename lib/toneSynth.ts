import { midiToFreq } from './music.ts';

const DEFAULT_SAMPLE_RATE = 22050;

/**
 * Generates a warm, click-free 16-bit mono PCM WAV buffer in memory.
 * Playback-only synthesis for reference tones and count-in metronome cues.
 */
export function synthesizeWavBytes(
  freqHz: number,
  durationMs: number,
  options: {
    sampleRate?: number;
    volume?: number;
    warmHarmonics?: boolean;
  } = {}
): Uint8Array {
  const sampleRate = options.sampleRate ?? DEFAULT_SAMPLE_RATE;
  const volume = Math.min(0.85, Math.max(0.05, options.volume ?? 0.35));
  const warmHarmonics = options.warmHarmonics ?? true;

  const numSamples = Math.max(1, Math.floor((sampleRate * durationMs) / 1000));
  const dataByteLength = numSamples * 2; // 16-bit mono
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  // RIFF header
  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(view, 8, 'WAVE');

  // fmt chunk
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // AudioFormat = PCM
  view.setUint16(22, 1, true); // NumChannels = 1 (mono)
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // ByteRate
  view.setUint16(32, 2, true); // BlockAlign
  view.setUint16(34, 16, true); // BitsPerSample

  // data chunk
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataByteLength, true);

  const attackSamples = Math.min(Math.floor(sampleRate * 0.02), Math.floor(numSamples * 0.25));
  const releaseSamples = Math.min(Math.floor(sampleRate * 0.06), Math.floor(numSamples * 0.35));
  const safeFreq = Math.max(55, Math.min(2000, freqHz));

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const fundamental = Math.sin(2 * Math.PI * safeFreq * t);
    const wave = warmHarmonics
      ? fundamental * 0.78 +
        Math.sin(2 * Math.PI * safeFreq * 2 * t) * 0.16 +
        Math.sin(2 * Math.PI * safeFreq * 3 * t) * 0.06
      : fundamental;

    let env = 1;
    if (attackSamples > 0 && i < attackSamples) {
      env = i / attackSamples;
    } else if (releaseSamples > 0 && i > numSamples - releaseSamples) {
      env = Math.max(0, (numSamples - i) / releaseSamples);
    }

    const clamped = Math.max(-1, Math.min(1, wave * env * volume));
    view.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
  }

  return new Uint8Array(buffer);
}

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i++) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

const BASE64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i] ?? 0;
    const hasB1 = i + 1 < bytes.length;
    const hasB2 = i + 2 < bytes.length;
    const b1 = hasB1 ? (bytes[i + 1] ?? 0) : 0;
    const b2 = hasB2 ? (bytes[i + 2] ?? 0) : 0;

    const triple = (b0 << 16) | (b1 << 8) | b2;
    out += BASE64_ALPHABET[(triple >> 18) & 0x3f];
    out += BASE64_ALPHABET[(triple >> 12) & 0x3f];
    out += hasB1 ? BASE64_ALPHABET[(triple >> 6) & 0x3f] : '=';
    out += hasB2 ? BASE64_ALPHABET[triple & 0x3f] : '=';
  }
  return out;
}

export function midiToWavDataUri(midi: number, durationMs = 700): string {
  const freq = midiToFreq(midi);
  const bytes = synthesizeWavBytes(freq, durationMs, {
    volume: 0.35,
    warmHarmonics: true,
  });
  return `data:audio/wav;base64,${bytesToBase64(bytes)}`;
}

export function synthesizeClickDataUri(accent = false): string {
  const freq = accent ? 1100 : 780;
  const bytes = synthesizeWavBytes(freq, 55, {
    volume: accent ? 0.36 : 0.24,
    warmHarmonics: false,
  });
  return `data:audio/wav;base64,${bytesToBase64(bytes)}`;
}

/**
 * Synthesizes an entire sequence of MIDI notes into a single continuous
 * 16-bit mono PCM WAV buffer in memory (zero timer jitter during playback).
 */
export function synthesizeMelodyWavBytes(
  midiNotes: ReadonlyArray<number>,
  noteDurationMs = 340,
  gapMs = 45,
  sampleRate = DEFAULT_SAMPLE_RATE
): Uint8Array {
  const safeNotes = midiNotes.slice(0, 16);
  if (safeNotes.length === 0) {
    return synthesizeWavBytes(midiToFreq(60), 200, { sampleRate });
  }

  const noteSamples = Math.max(1, Math.floor((sampleRate * noteDurationMs) / 1000));
  const gapSamples = Math.max(0, Math.floor((sampleRate * gapMs) / 1000));
  const totalSamples =
    safeNotes.length * noteSamples + Math.max(0, safeNotes.length - 1) * gapSamples;
  const dataByteLength = totalSamples * 2;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataByteLength, true);

  const attack = Math.min(Math.floor(sampleRate * 0.015), Math.floor(noteSamples * 0.25));
  const release = Math.min(Math.floor(sampleRate * 0.045), Math.floor(noteSamples * 0.35));
  const volume = 0.34;

  let writeIdx = 0;
  for (let n = 0; n < safeNotes.length; n++) {
    const freq = Math.max(55, Math.min(2000, midiToFreq(safeNotes[n]!)));
    for (let i = 0; i < noteSamples; i++) {
      const t = i / sampleRate;
      const wave =
        Math.sin(2 * Math.PI * freq * t) * 0.8 +
        Math.sin(2 * Math.PI * freq * 2 * t) * 0.14 +
        Math.sin(2 * Math.PI * freq * 3 * t) * 0.06;

      let env = 1;
      if (attack > 0 && i < attack) {
        env = i / attack;
      } else if (release > 0 && i > noteSamples - release) {
        env = Math.max(0, (noteSamples - i) / release);
      }

      const clamped = Math.max(-1, Math.min(1, wave * env * volume));
      view.setInt16(44 + writeIdx * 2, Math.round(clamped * 32767), true);
      writeIdx += 1;
    }

    if (n < safeNotes.length - 1) {
      writeIdx += gapSamples;
    }
  }

  return new Uint8Array(buffer);
}

export function melodyToWavDataUri(
  midiNotes: ReadonlyArray<number>,
  noteDurationMs = 340,
  gapMs = 45
): string {
  const bytes = synthesizeMelodyWavBytes(midiNotes, noteDurationMs, gapMs);
  return `data:audio/wav;base64,${bytesToBase64(bytes)}`;
}
