import React, { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { I18nProvider } from '../lib/i18n';
import { configurePurchases } from '../lib/purchases';
import { flushOfflineQueue, isSupabaseConfigured, supabase } from '../lib/supabase';

export default function RootLayout() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await SplashScreen.preventAutoHideAsync();
      } catch {}

      let userId: string | undefined;
      try {
        if (isSupabaseConfigured) {
          const {
            data: { user },
          } = await supabase.auth.getUser();
          userId = user?.id;
        }
      } catch {}

      configurePurchases(userId);
      if (!cancelled) setReady(true);
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const sub = AppState.addEventListener('change', (state: string) => {
      if (state === 'active') {
        void flushOfflineQueue();
      }
    });
    void flushOfflineQueue();
    return () => sub.remove();
  }, [ready]);

  if (!ready) {
    return (
      <View style={{ flex: 1, backgroundColor: '#070b16' }}>
        <StatusBar style="light" />
      </View>
    );
  }

  return (
    <ErrorBoundary>
      <I18nProvider>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: '#070b16' },
          }}
        />
      </I18nProvider>
    </ErrorBoundary>
  );
}
