import { AppState, NativeEventEmitter, NativeModules } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import { freqToMidi, midiToFreq } from './music';
import { detectPitch, yinAvailable } from '../modules/pitch-engine/yin';

export interface PitchFrame {
  frequency: number;
  midi: number | null;
  rms: number;
  detected: boolean;
  timestampMs: number;
  source: 'native-yin' | 'practice-sim';
}

export interface PitchEngineCallbacks {
  onFrame: (frame: PitchFrame) => void;
  onInterrupted?: (reason: 'audio-interruption' | 'background') => void;
}

export interface PitchEngineOptions {
  /** Reanimated shared value synced with engine running state (cleared to false on interruption). */
  isRunningSv?: SharedValue<boolean>;
  /** Target MIDI note used only when native audio capture is unavailable (practice simulation). */
  getTargetMidi?: () => number;
  /** Frame interval in milliseconds (~60 FPS default). */
  frameIntervalMs?: number;
}

interface NativePitchStreamBridge {
  start?: () => Promise<void> | void;
  stop?: () => Promise<void> | void;
}

/**
 * Privacy-safe real-time pitch engine wrapper.
 * Never records, buffers to disk, or uploads raw microphone audio.
 * On audio interruptions or app backgrounding, stops immediately, sets
 * `isRunningSv.value = false`, and notifies the caller to show a manual Resume prompt.
 */
export class PitchEngine {
  private running = false;
  private rafId: number | null = null;
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private appStateSub: { remove: () => void } | null = null;
  private nativeFrameSub: { remove: () => void } | null = null;
  private nativeInterruptSub: { remove: () => void } | null = null;
  private simPhase = 0;

  private readonly callbacks: PitchEngineCallbacks;
  private readonly options: PitchEngineOptions;

  constructor(callbacks: PitchEngineCallbacks, options: PitchEngineOptions = {}) {
    this.callbacks = callbacks;
    this.options = options;
  }

  public isNativeAvailable(): boolean {
    return yinAvailable() || Boolean(this.getNativeStreamModule());
  }

  public isRunning(): boolean {
    return this.running;
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    if (this.options.isRunningSv) {
      this.options.isRunningSv.value = true;
    }

    this.attachInterruptionListeners();

    const nativeStream = this.getNativeStreamModule();
    if (nativeStream?.start) {
      this.attachNativeFrameListener(nativeStream);
      try {
        nativeStream.start();
      } catch {
        // Fallback to frame loop if native start throws
        this.startPracticeLoop();
      }
      return;
    }

    this.startPracticeLoop();
  }

  public stop(): void {
    if (!this.running) {
      if (this.options.isRunningSv) {
        this.options.isRunningSv.value = false;
      }
      return;
    }

    this.running = false;
    if (this.options.isRunningSv) {
      this.options.isRunningSv.value = false;
    }

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }

    const nativeStream = this.getNativeStreamModule();
    if (nativeStream?.stop) {
      try {
        nativeStream.stop();
      } catch {}
    }

    this.detachListeners();
  }

  public handleExternalInterruption(reason: 'audio-interruption' | 'background' = 'audio-interruption'): void {
    if (!this.running) return;
    this.stop();
    this.callbacks.onInterrupted?.(reason);
  }

  public feedPcmFrame(samples: Int16Array, sampleRate: number): void {
    if (!this.running) return;
    const result = detectPitch(samples, sampleRate);
    this.callbacks.onFrame({
      frequency: result.frequency,
      midi: result.detected && result.frequency > 0 ? freqToMidi(result.frequency) : null,
      rms: result.rms,
      detected: result.detected,
      timestampMs: Date.now(),
      source: 'native-yin',
    });
  }

  private getNativeStreamModule(): NativePitchStreamBridge | null {
    const mod = (NativeModules as Record<string, NativePitchStreamBridge | undefined>).PitchEngineModule;
    return mod ?? null;
  }

  private attachNativeFrameListener(nativeStream: NativePitchStreamBridge): void {
    try {
      const emitter = new NativeEventEmitter(nativeStream as never);
      this.nativeFrameSub = emitter.addListener(
        'onPitchFrame',
        (event: { frequency?: number; rms?: number; detected?: boolean }) => {
          if (!this.running) return;
          const freq = typeof event.frequency === 'number' ? event.frequency : 0;
          const detected = Boolean(event.detected && freq > 0);
          this.callbacks.onFrame({
            frequency: freq,
            midi: detected ? freqToMidi(freq) : null,
            rms: typeof event.rms === 'number' ? event.rms : 0,
            detected,
            timestampMs: Date.now(),
            source: 'native-yin',
          });
        }
      );
      this.nativeInterruptSub = emitter.addListener('onAudioInterruption', () => {
        this.handleExternalInterruption('audio-interruption');
      });
    } catch {
      // Optional native emitter
    }
  }

  private attachInterruptionListeners(): void {
    this.appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active' && this.running) {
        this.handleExternalInterruption('background');
      }
    });
  }

  private detachListeners(): void {
    this.appStateSub?.remove();
    this.appStateSub = null;
    this.nativeFrameSub?.remove();
    this.nativeFrameSub = null;
    this.nativeInterruptSub?.remove();
    this.nativeInterruptSub = null;
  }

  private startPracticeLoop(): void {
    const intervalMs = this.options.frameIntervalMs ?? 33;
    this.intervalId = setInterval(() => {
      if (!this.running) return;
      this.simPhase += 0.14;
      const target = this.options.getTargetMidi?.() ?? 60;
      // Gentle vibrato + subtle drift around the target for realistic UI testing
      const vibratoSemitones = Math.sin(this.simPhase) * 0.14 + Math.cos(this.simPhase * 0.37) * 0.08;
      const simMidi = target + vibratoSemitones;
      this.callbacks.onFrame({
        frequency: midiToFreq(simMidi),
        midi: simMidi,
        rms: 0.35,
        detected: true,
        timestampMs: Date.now(),
        source: 'practice-sim',
      });
    }, intervalMs);
  }
}
