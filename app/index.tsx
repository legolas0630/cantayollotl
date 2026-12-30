import { useCallback } from 'react';
import { router, useFocusEffect } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

export default function IndexScreen() {
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        try {
          if (!isSupabaseConfigured) {
            if (!cancelled) router.replace('/auth');
            return;
          }
          const {
            data: { user },
          } = await supabase.auth.getUser();
          if (!cancelled) {
            if (user) {
              const { data: range } = await supabase
                .from('vocal_ranges')
                .select('id')
                .eq('user_id', user.id)
                .eq('is_active', true)
                .maybeSingle();
              router.replace(range ? '/(tabs)' : '/(onboarding)/range-finder');
            } else {
              router.replace('/auth');
            }
          }
        } catch {
          if (!cancelled) router.replace('/auth');
        } finally {
          if (!cancelled) {
            try {
              await SplashScreen.hideAsync();
            } catch {}
          }
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [])
  );
  return null;
}
