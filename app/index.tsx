import { useEffect, useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { supabase } from '../lib/supabase';
import { router } from 'expo-router';

export default function IndexScreen() {
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        try {
          const { data: { user } } = await supabase.auth.getUser();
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
          if (!cancelled) SplashScreen.hideAsync();
        }
      })();
      return () => { cancelled = true; };
    }, [])
  );
  return null;
}
