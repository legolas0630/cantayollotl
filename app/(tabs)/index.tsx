import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { supabase } from '../../lib/supabase';
import { hasProEntitlement, getCustomerInfo } from '../../lib/purchases';

export default function HomeScreen() {
  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>Home</Text>
        <Text style={styles.muted}>Pick an exercise to begin.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#070b16', padding: 20 },
  card: { backgroundColor: '#0f172a', borderRadius: 16, borderWidth: 1, borderColor: '#1e293b', padding: 24, alignItems: 'center' },
  title: { color: '#f8fafc', fontSize: 24, fontWeight: '800', marginBottom: 8 },
  muted: { color: '#94a3b8', fontSize: 14 },
});
