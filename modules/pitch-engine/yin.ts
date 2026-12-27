export type YinResult = {
  frequency: number;
  rms: number;
  detected: boolean;
};

declare const YINModule: {
  detectPitch(samples: Int16Array, sampleRate: number): YinResult;
  isAvailable(): boolean;
};

export function detectPitch(samples: Int16Array, sampleRate: number): YinResult {
  if (YINModule.isAvailable()) {
    return YINModule.detectPitch(samples, sampleRate);
  }
  return { frequency: 0, rms: 0, detected: false };
}

export function yinAvailable(): boolean {
  return YINModule.isAvailable();
}
