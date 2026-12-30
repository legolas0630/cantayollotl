# CantaYollotl Native Pitch Engine Bridge Spec

> **Hard Boundary (`AGENTS.md`):** Do not alter pitch math, RMS gating, or median-smoothing invariants in `cpp/yin_core.cpp`. Never record, persist to disk, or upload raw microphone audio.

## Native Modules Expected by JavaScript

### 1. Synchronous JSI Binding (`globalThis.YINModule`)
Consumed by `modules/pitch-engine/yin.ts`:
```ts
interface NativeYinModule {
  isAvailable(): boolean;
  detectPitch(samples: Int16Array, sampleRate: number): {
    frequency: number;
    rms: number;
    detected: boolean;
  };
}
```

### 2. Streaming Audio Capture Module (`NativeModules.PitchEngineModule`)
Consumed by `lib/pitchEngine.ts`:
- `start(): Promise<void> | void` — opens an in-memory low-latency mono PCM tap (`AVAudioEngine` on iOS, `AudioRecord` with `VOICE_RECOGNITION` on Android), invokes `yin::detect_pitch()` / `yin::compute_rms()` on each frame, and emits `onPitchFrame` events containing only `{ frequency, rms, detected }`.
- `stop(): Promise<void> | void` — tears down the audio tap immediately.
- Emits `onAudioInterruption` on iOS `AVAudioSession.interruptionNotification` (began) or Android `AUDIOFOCUS_LOSS*` so JS clears `isRunningSv.value = false` and presents the manual **Resume** prompt.

### 3. Audio Route Module (`NativeModules.AudioRouteModule`)
Consumed by `lib/audioRoute.ts`:
- `getCurrentRoute(): Promise<{ hasHighLatency: boolean; routeName: string; routeType: string }>`
- Emits `onAudioRouteChange` whenever the active route switches (e.g., Bluetooth HFP/SCO vs built-in mic or wired headset) so the app keeps the warning banner visible and disables range-finder auto-locking on high-latency routes.
