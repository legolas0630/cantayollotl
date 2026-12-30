import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import type { PurchasesPackage } from 'react-native-purchases';
import { useI18n } from '../lib/i18n';
import {
  getProOfferingPackage,
  purchaseProPackage,
  restorePurchases,
} from '../lib/purchases';

export default function PaywallScreen() {
  const router = useRouter();
  const { t } = useI18n();

  const [proPackage, setProPackage] = useState<PurchasesPackage | null>(null);
  const [isLoadingOfferings, setIsLoadingOfferings] = useState(true);
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const pkg = await getProOfferingPackage();
        if (active) setProPackage(pkg);
      } finally {
        if (active) setIsLoadingOfferings(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleSubscribe = async () => {
    setErrorMsg(null);
    if (!proPackage) {
      Alert.alert(
        'StoreKit / Play Billing Unavailable',
        'Configure EXPO_PUBLIC_RC_IOS_API_KEY / EXPO_PUBLIC_RC_ANDROID_API_KEY and a RevenueCat "pro" offering in your EAS dev build to test live purchases.'
      );
      return;
    }

    setIsPurchasing(true);
    try {
      const { isPro, cancelled } = await purchaseProPackage(proPackage);
      if (cancelled) return;
      if (isPro) {
        Alert.alert('CantaYollotl Pro', 'Pro entitlement unlocked.');
        router.replace('/(tabs)');
      } else {
        setErrorMsg('Purchase completed, waiting for RevenueCat entitlement sync.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to complete purchase.');
    } finally {
      setIsPurchasing(false);
    }
  };

  const handleRestore = async () => {
    setIsRestoring(true);
    setErrorMsg(null);
    try {
      const { isPro } = await restorePurchases();
      Alert.alert(
        isPro ? 'Restored' : 'Restore Purchases',
        isPro ? 'Pro entitlement restored.' : 'No active Pro subscription found.'
      );
      if (isPro) {
        router.replace('/(tabs)');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to restore purchases.');
    } finally {
      setIsRestoring(false);
    }
  };

  const isBusy = isPurchasing || isRestoring;
  const priceLabel = proPackage?.product?.priceString;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <View style={styles.motifBar}>
          <View style={[styles.motifSeg, { backgroundColor: '#4ade80' }]} />
          <View style={[styles.motifSeg, { backgroundColor: '#38bdf8' }]} />
          <View style={[styles.motifSeg, { backgroundColor: '#fbbf24' }]} />
          <View style={[styles.motifSeg, { backgroundColor: '#fb7185' }]} />
        </View>

        <Text style={styles.eyebrow}>{t('paywallEyebrow')}</Text>
        <Text style={styles.title}>{t('paywallTitle')}</Text>
        <Text style={styles.subtitle}>{t('paywallSubtitle')}</Text>

        <View style={styles.features}>
          <Text style={styles.feature}>◆ Exercises 5–8 (Sun Scale, Pyramid, Eagle, Blue Deer)</Text>
          <Text style={styles.feature}>◆ Personalized transposition across calibrated vocal range</Text>
          <Text style={styles.feature}>◆ Offline SecureStore buffering & automatic cloud sync</Text>
          <Text style={styles.feature}>◆ Verified server-side billing via RevenueCat</Text>
        </View>

        {errorMsg && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorMsg}</Text>
          </View>
        )}

        <Pressable
          style={[styles.btnPrimary, isBusy && styles.btnDisabled]}
          onPress={handleSubscribe}
          disabled={isBusy || isLoadingOfferings}
        >
          {isPurchasing || isLoadingOfferings ? (
            <ActivityIndicator color="#06101d" />
          ) : (
            <Text style={styles.btnPrimaryText}>
              {priceLabel ? `${t('paywallSubscribe')} • ${priceLabel}` : t('paywallSubscribe')}
            </Text>
          )}
        </Pressable>

        <Pressable
          style={[styles.btnSecondary, isBusy && styles.btnDisabled]}
          onPress={handleRestore}
          disabled={isBusy}
        >
          {isRestoring ? (
            <ActivityIndicator color="#e2e8f0" />
          ) : (
            <Text style={styles.btnSecondaryText}>{t('paywallRestore')}</Text>
          )}
        </Pressable>

        <Pressable style={styles.btnSkip} onPress={() => router.replace('/(tabs)')}>
          <Text style={styles.btnTextSkip}>{t('paywallLater')}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: '#070b16',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    backgroundColor: '#0f172a',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1e293b',
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  motifBar: {
    flexDirection: 'row',
    width: '100%',
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
    gap: 4,
    marginBottom: 4,
  },
  motifSeg: { flex: 1, borderRadius: 2 },
  eyebrow: {
    color: '#38bdf8',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  title: { color: '#f8fafc', fontSize: 26, fontWeight: '800', textAlign: 'center' },
  subtitle: { color: '#94a3b8', fontSize: 14, lineHeight: 20, textAlign: 'center' },
  features: { gap: 8, width: '100%', paddingVertical: 8 },
  feature: { color: '#cbd5e1', fontSize: 14, lineHeight: 20 },
  errorBox: {
    width: '100%',
    backgroundColor: 'rgba(244, 63, 94, 0.15)',
    borderColor: '#fb7185',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  errorText: { color: '#fecdd3', fontSize: 13 },
  btnPrimary: {
    backgroundColor: '#4ade80',
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
    width: '100%',
  },
  btnPrimaryText: { color: '#06101d', fontSize: 15, fontWeight: '800' },
  btnSecondary: {
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    width: '100%',
    backgroundColor: '#070b16',
  },
  btnSecondaryText: { color: '#e2e8f0', fontSize: 15, fontWeight: '700' },
  btnDisabled: { opacity: 0.6 },
  btnSkip: { marginTop: 4, paddingVertical: 6 },
  btnTextSkip: { color: '#94a3b8', fontSize: 13, fontWeight: '600' },
});
