import { NativeEventEmitter, NativeModules, Platform } from 'react-native';

export type AudioRouteType =
  | 'built-in'
  | 'wired'
  | 'bluetooth-a2dp'
  | 'bluetooth-hfp'
  | 'usb'
  | 'unknown';

export interface AudioRouteInfo {
  hasHighLatency: boolean;
  routeName: string;
  routeType: AudioRouteType;
}

interface NativeAudioRouteBridge {
  getCurrentRoute?: () => Promise<Partial<AudioRouteInfo> | null>;
}

const HIGH_LATENCY_PATTERNS = [
  'bluetooth',
  'hfp',
  'sco',
  'airpods',
  'buds',
  'hands-free',
  'headset',
];

let simulatedHighLatency: boolean | null = null;
const routeListeners = new Set<(info: AudioRouteInfo) => void>();

export function isHighLatencyRouteName(routeName: string): boolean {
  const lower = routeName.toLowerCase();
  return HIGH_LATENCY_PATTERNS.some((pattern) => lower.includes(pattern));
}

export function setSimulatedHighLatency(enabled: boolean | null): void {
  simulatedHighLatency = enabled;
  getAudioRouteInfo()
    .then((info) => {
      routeListeners.forEach((listener) => listener(info));
    })
    .catch(() => {});
}

export async function getAudioRouteInfo(): Promise<AudioRouteInfo> {
  if (simulatedHighLatency !== null) {
    return simulatedHighLatency
      ? {
          hasHighLatency: true,
          routeName: 'Bluetooth HFP/SCO',
          routeType: 'bluetooth-hfp',
        }
      : {
          hasHighLatency: false,
          routeName: Platform.OS === 'ios' ? 'Built-in Receiver' : 'Device Microphone',
          routeType: 'built-in',
        };
  }

  const nativeBridge = (
    NativeModules as Record<string, NativeAudioRouteBridge | undefined>
  ).AudioRouteModule;

  if (nativeBridge?.getCurrentRoute) {
    try {
      const nativeInfo = await nativeBridge.getCurrentRoute();
      if (nativeInfo) {
        const routeName = nativeInfo.routeName ?? 'Unknown Route';
        const routeType =
          nativeInfo.routeType ??
          (isHighLatencyRouteName(routeName) ? 'bluetooth-hfp' : 'built-in');
        const hasHighLatency =
          typeof nativeInfo.hasHighLatency === 'boolean'
            ? nativeInfo.hasHighLatency
            : routeType === 'bluetooth-hfp' ||
              routeType === 'bluetooth-a2dp' ||
              isHighLatencyRouteName(routeName);
        return { hasHighLatency, routeName, routeType };
      }
    } catch {
      // Fall through to safe default
    }
  }

  return {
    hasHighLatency: false,
    routeName: Platform.OS === 'ios' ? 'Built-in Mic' : 'Default Mic',
    routeType: 'built-in',
  };
}

export function subscribeAudioRoute(
  onChange: (info: AudioRouteInfo) => void
): () => void {
  routeListeners.add(onChange);

  let active = true;
  getAudioRouteInfo()
    .then((info) => {
      if (active) onChange(info);
    })
    .catch(() => {});

  const nativeModule = (NativeModules as Record<string, unknown>).AudioRouteModule;
  let nativeSub: { remove: () => void } | null = null;
  if (nativeModule) {
    try {
      const emitter = new NativeEventEmitter(nativeModule as never);
      nativeSub = emitter.addListener('onAudioRouteChange', (raw: Partial<AudioRouteInfo>) => {
        if (!active) return;
        const routeName = raw?.routeName ?? 'Unknown Route';
        const routeType = raw?.routeType ?? 'unknown';
        const hasHighLatency =
          typeof raw?.hasHighLatency === 'boolean'
            ? raw.hasHighLatency
            : isHighLatencyRouteName(routeName);
        onChange({ hasHighLatency, routeName, routeType });
      });
    } catch {
      // Native emitter optional when running without custom native route module
    }
  }

  return () => {
    active = false;
    routeListeners.delete(onChange);
    nativeSub?.remove();
  };
}
