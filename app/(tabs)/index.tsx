import { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { supabase } from '../../lib/supabase';
import { hasProEntitlement, getCustomerInfo } from '../../lib/purchases';

export default function HomeScreen() {
  const [isPro, setIsPro] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const info = await getCustomerInfo();
        if (info) setIsPro(hasProEntitlement(info));
      } catch {}
    })();
  }, []);

  const openExercise = (n: number) => {
    if (n >= 5 && !isPro) {
      router.push('/paywall');
      return;
    }
    router.push('/session/pitch-single-note-04');
  };

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>Home</Text>
        <Text style={styles.muted}>Pick an exercise to begin.</Text>
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <TouchableOpacity
            key={n}
            style={styles.exerciseBtn}
            onPress={() => openExercise(n)}
          >
            <Text style={styles.exerciseText}>
              Exercise {n} {n >= 5 && !isPro ? '(Pro)' : ''}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#070b16', padding: 20 },
  card: { backgroundColor: '#0f172a', borderRadius: 16, borderWidth: 1, borderColor: '#1e293b', padding: 24, alignItems: 'center', gap: 10 },
  title: { color: '#f8fafc', fontSize: 24, fontWeight: '800', marginBottom: 8 },
  muted: { color: '#94a3b8', fontSize: 14, marginBottom: 8 },
  exerciseBtn: { width: '100%', backgroundColor: '#070b16', borderRadius: 12, borderWidth: 1, borderColor: '#334155', paddingVertical: 12, alignItems: 'center' },
  exerciseText: { color: '#f8fafc', fontSize: 15, fontWeight: '700' },
});
