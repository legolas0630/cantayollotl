import { Platform } from 'react-native';

export interface AudioRouteInfo {
  hasHighLatency: boolean;
  routeName: string;
}

export async function getAudioRouteInfo(): Promise<AudioRouteInfo> {
  // Best-effort placeholder; native audio route detection should replace this.
  return { hasHighLatency: false, routeName: Platform.OS === 'ios' ? 'built-in' : 'default' };
}
