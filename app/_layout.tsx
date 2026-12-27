import { Stack } from 'expo-router';
import { SplashScreen } from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { supabase } from '../lib/supabase';

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  const [userLoaded, setUserLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await SplashScreen.preventAutoHideAsync();
      try {
        await supabase.auth.getUser();
      } catch {}
      if (!cancelled) setUserLoaded(true);
      if (!cancelled) setReady(true);
    })();
    return () => { cancelled = true; };
  }, []);

  if (!ready) {
    return (
      <View style={{ flex: 1, backgroundColor: '#070b16' }}>
        <StatusBar style="light" />
      </View>
    );
  }

  return (
    <Stack>
      <Stack.Screen options={{ headerShown: false }} />
    </Stack>
  );
}
