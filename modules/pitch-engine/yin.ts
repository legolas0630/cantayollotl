export type YinResult = {
  frequency: number;
  rms: number;
  detected: boolean;
};

interface NativeYinModule {
  detectPitch(samples: Int16Array, sampleRate: number): YinResult;
  isAvailable(): boolean;
}

function getNativeYinModule(): NativeYinModule | null {
  const candidate = (globalThis as { YINModule?: NativeYinModule }).YINModule;
  if (
    candidate &&
    typeof candidate.isAvailable === 'function' &&
    typeof candidate.detectPitch === 'function'
  ) {
    return candidate;
  }
  return null;
}

export function detectPitch(samples: Int16Array, sampleRate: number): YinResult {
  const mod = getNativeYinModule();
  if (mod && mod.isAvailable()) {
    return mod.detectPitch(samples, sampleRate);
  }
  return { frequency: 0, rms: 0, detected: false };
}

export function yinAvailable(): boolean {
  const mod = getNativeYinModule();
  return Boolean(mod && mod.isAvailable());
}
