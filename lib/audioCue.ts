import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import {
  melodyToWavDataUri,
  midiToWavDataUri,
  synthesizeClickDataUri,
} from './toneSynth';

let activePlayer: AudioPlayer | null = null;
let releaseTimer: ReturnType<typeof setTimeout> | null = null;
let sequenceTimer: ReturnType<typeof setTimeout> | null = null;

function playDataUri(uri: string, autoReleaseMs: number): void {
  try {
    if (releaseTimer !== null) {
      clearTimeout(releaseTimer);
      releaseTimer = null;
    }
    if (activePlayer) {
      try {
        activePlayer.remove();
      } catch {}
      activePlayer = null;
    }
    const player = createAudioPlayer({ uri });
    activePlayer = player;
    player.play();
    releaseTimer = setTimeout(() => {
      if (activePlayer === player) {
        try {
          player.remove();
        } catch {}
        activePlayer = null;
      }
    }, autoReleaseMs);
  } catch {
    // Audio playback optional on unsupported targets/simulators
  }
}

export function playReferenceNote(midi: number, durationMs = 700): void {
  const uri = midiToWavDataUri(midi, durationMs);
  playDataUri(uri, durationMs + 350);
  void Haptics.selectionAsync().catch(() => {});
}

export function playMelodyPreview(
  midiNotes: ReadonlyArray<number>,
  noteDurationMs = 340,
  gapMs = 45
): void {
  if (midiNotes.length === 0) return;
  const totalMs = midiNotes.length * (noteDurationMs + gapMs) + 450;
  const uri = melodyToWavDataUri(midiNotes, noteDurationMs, gapMs);
  playDataUri(uri, totalMs);
  void Haptics.selectionAsync().catch(() => {});
}

export function playIntervalSequence(
  rootMidi: number,
  targetMidi: number,
  noteDurationMs = 560,
  gapMs = 640
): void {
  if (sequenceTimer !== null) {
    clearTimeout(sequenceTimer);
    sequenceTimer = null;
  }
  playReferenceNote(rootMidi, noteDurationMs);
  sequenceTimer = setTimeout(() => {
    sequenceTimer = null;
    playReferenceNote(targetMidi, noteDurationMs + 140);
  }, gapMs);
}

export function playCountInCue(beat: number, soundEnabled = true): void {
  const isAccent = beat === 1;
  if (soundEnabled) {
    const uri = synthesizeClickDataUri(isAccent);
    playDataUri(uri, 250);
  }
  void Haptics.impactAsync(
    isAccent ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light
  ).catch(() => {});
}

export function playLockHaptic(): void {
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

export function playErrorHaptic(): void {
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
}

export function playBreathPhaseHaptic(): void {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

export function stopAudioCue(): void {
  if (sequenceTimer !== null) {
    clearTimeout(sequenceTimer);
    sequenceTimer = null;
  }
  if (releaseTimer !== null) {
    clearTimeout(releaseTimer);
    releaseTimer = null;
  }
  if (activePlayer) {
    try {
      activePlayer.pause();
      activePlayer.remove();
    } catch {}
    activePlayer = null;
  }
}
