import { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from '../../lib/supabase';
import { restorePurchases } from '../../lib/purchases';

export default function PaywallScreen() {
  const router = useRouter();
  const [isRestoring, setIsRestoring] = useState(false);

  const handleSubscribe = async () => {
    Alert.alert('Subscribe', 'Pro unlocks exercises 5+, range calibration history, and offline sync.');
  };

  const handleRestore = async () => {
    setIsRestoring(true);
    try {
      const { isPro } = await restorePurchases();
      Alert.alert(isPro ? 'Restored' : 'Restore', isPro ? 'Pro entitlement restored.' : 'No active Pro subscription found.');
      if (isPro) router.replace('/(tabs)');
    } catch {
      Alert.alert('Restore', 'Unable to restore purchases.');
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.eyebrow}>CantaYollotl Pro</Text>
        <Text style={styles.title}>Unlock Pro Exercises</Text>
        <Text style={styles.subtitle}>
          Exercises 5 and beyond require a Pro subscription. Includes range calibration history, offline session buffering, and priority support.
        </Text>
        <View style={styles.features}>
          <Text style={styles.feature}>&#10004; Exercises 5+</Text>
          <Text style={styles.feature}>&#10004; Range calibration history</Text>
          <Text style={styles.feature}>&#10004; Offline session buffering</Text>
          <Text style={styles.feature}>&#10004; Restore Purchases</Text>
        </View>
        <TouchableOpacity style={styles.btnPrimary} onPress={handleSubscribe}>
          <Text style={styles.btnText}>Subscribe to Pro</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.btnSecondary} onPress={handleRestore} disabled={isRestoring}>
          <Text style={styles.btnText}>{isRestoring ? 'Restoring…' : 'Restore Purchases'}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.btnSkip} onPress={() => router.replace('/(tabs)')}>
          <Text style={styles.btnTextSkip}>Maybe later</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#070b16', justifyContent: 'center', padding: 24 },
  card: { backgroundColor: '#0f172a', borderRadius: 20, borderWidth: 1, borderColor: '#1e293b', padding: 28, alignItems: 'center' },
  eyebrow: { color: '#38bdf8', fontSize: 12, fontWeight: '700', letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 12 },
  title: { color: '#f8fafc', fontSize: 26, fontWeight: '800', textAlign: 'center', marginBottom: 10 },
  subtitle: { color: '#94a3b8', fontSize: 14, lineHeight: 20, textAlign: 'center', marginBottom: 22 },
  features: { gap: 8, marginBottom: 22, alignItems: 'flex-start', width: '100%' },
  feature: { color: '#cbd5e1', fontSize: 14, paddingLeft: 4 },
  btnPrimary: { backgroundColor: '#4ade80', borderRadius: 12, paddingVertical: 16, alignItems: 'center', width: '100%', marginBottom: 10 },
  btnText: { color: '#06101d', fontSize: 15, fontWeight: '800' },
  btnSecondary: { borderWidth: 1, borderColor: '#334155', borderRadius: 12, paddingVertical: 14, alignItems: 'center', width: '100%', marginBottom: 10, backgroundColor: '#0f172a' },
  btnSkip: { marginTop: 8 },
  btnTextSkip: { color: '#94a3b8', fontSize: 13, fontWeight: '600' },
});
