import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import * as AppleAuthentication from 'expo-apple-authentication';
import Purchases from 'react-native-purchases';
import { ALLOWED_DAILY_GOALS, type DailyGoalTarget } from '../../lib/dailyGoal';
import { useI18n } from '../../lib/i18n';
import { midiToNoteName } from '../../lib/music';
import { hasProEntitlement, restorePurchases } from '../../lib/purchases';
import {
  getDailyGoalTarget,
  getLocalVocalRange,
  isSupabaseConfigured,
  setDailyGoalTarget,
  supabase,
} from '../../lib/supabase';
import { signInWithGoogleNative } from '../../lib/googleAuth';

interface ProfileRow {
  display_name: string | null;
  preferred_locale: 'en' | 'es';
  subscription_tier: 'free' | 'pro';
  subscription_expires_at: string | null;
  current_streak_days: number;
  longest_streak_days: number;
}

interface ActiveRangeRow {
  voice_category: string;
  comfort_root_midi: number;
  safe_min_midi: number;
  safe_max_midi: number;
}

function getErrorCode(err: unknown): string | undefined {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    return String((err as { code?: unknown }).code ?? '');
  }
  return undefined;
}

export default function ProfileTabScreen() {
  const { locale, setLocale, t } = useI18n();
  const [email, setEmail] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [activeRange, setActiveRange] = useState<ActiveRangeRow | null>(null);
  const [dailyGoal, setDailyGoal] = useState<DailyGoalTarget>(2);
  const [isPro, setIsPro] = useState(false);
  const [appleAvailable, setAppleAvailable] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isGoogleSigningIn, setIsGoogleSigningIn] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isAuthBusy = isSigningIn || isGoogleSigningIn;

  useEffect(() => {
    if (Platform.OS === 'ios') {
      AppleAuthentication.isAvailableAsync()
        .then(setAppleAvailable)
        .catch(() => setAppleAvailable(false));
    }
  }, []);

  const loadProfileData = useCallback(async () => {
    setErrorMsg(null);
    try {
      let proActive = false;
      try {
        const customerInfo = await Purchases.getCustomerInfo();
        proActive = hasProEntitlement(customerInfo);
      } catch {
        // SDK may not be configured before login
      }

      const [localRange, savedGoal] = await Promise.all([
        getLocalVocalRange(),
        getDailyGoalTarget(),
      ]);
      setDailyGoal(savedGoal);

      if (!isSupabaseConfigured) {
        setUserId(null);
        setEmail(null);
        setProfile(null);
        setActiveRange(localRange);
        setIsPro(proActive);
        return;
      }

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setUserId(null);
        setEmail(null);
        setProfile(null);
        setActiveRange(localRange);
        setIsPro(proActive);
        return;
      }

      setUserId(user.id);
      setEmail(user.email ?? null);

      const [{ data: prof }, { data: range }] = await Promise.all([
        supabase
          .from('profiles')
          .select('display_name, preferred_locale, subscription_tier, subscription_expires_at, current_streak_days, longest_streak_days')
          .eq('id', user.id)
          .maybeSingle(),
        supabase
          .from('vocal_ranges')
          .select('voice_category, comfort_root_midi, safe_min_midi, safe_max_midi')
          .eq('user_id', user.id)
          .eq('is_active', true)
          .maybeSingle(),
      ]);

      const typedProfile = (prof as ProfileRow | null) ?? null;
      setProfile(typedProfile);
      setActiveRange((range as ActiveRangeRow | null) ?? localRange);
      setIsPro(proActive || typedProfile?.subscription_tier === 'pro');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load profile.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { loadProfileData(); }, [loadProfileData]);
  useFocusEffect(useCallback(() => { loadProfileData(); }, [loadProfileData]));

  const handleUpdateDailyGoal = async (target: DailyGoalTarget) => {
    setDailyGoal(target);
    await setDailyGoalTarget(target);
  };

  const handleGoogleSignIn = async () => {
    setIsGoogleSigningIn(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const data = await signInWithGoogleNative();
      if (data.user) {
        try { await Purchases.logIn(data.user.id); } catch {}
      }
      setStatusMsg('Signed in with Google.');
      await loadProfileData();
    } catch (err: unknown) {
      const code = getErrorCode(err);
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      const canceled = code === 'SIGN_IN_CANCELLED' || code === '-5' || msg.toLowerCase().includes('cancel');
      if (!canceled) setErrorMsg(msg);
    } finally {
      setIsGoogleSigningIn(false);
    }
  };

  const handleAppleSignIn = async () => {
    setIsSigningIn(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
      if (!credential.identityToken) throw new Error('Apple did not return an identity token.');
      const { data, error } = await supabase.auth.signInWithIdToken({
        provider: 'apple',
        token: credential.identityToken,
      });
      if (error) throw error;
      const fullName = [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean).join(' ').trim();
      if (fullName && data.user) {
        await supabase.from('profiles').update({ display_name: fullName }).eq('id', data.user.id);
      }
      if (data.user) {
        try { await Purchases.logIn(data.user.id); } catch {}
      }
      setStatusMsg('Signed in with Apple.');
      await loadProfileData();
    } catch (err: unknown) {
      if (getErrorCode(err) !== 'ERR_REQUEST_CANCELED') {
        setErrorMsg(err instanceof Error ? err.message : 'Sign in with Apple failed.');
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleRestorePurchases = async () => {
    setIsRestoring(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const { isPro: restoredPro } = await restorePurchases();
      setIsPro(restoredPro);
      setStatusMsg(restoredPro ? 'Pro entitlement restored.' : 'No active Pro subscription found.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to restore purchases.');
    } finally {
      setIsRestoring(false);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    try { await Purchases.logOut(); } catch {}
    await loadProfileData();
  };

  const executeDeleteAccount = async () => {
    setIsDeleting(true);
    try {
      const { error } = await supabase.rpc('delete_user_account');
      if (error) throw error;
      await supabase.auth.signOut();
      try { await Purchases.logOut(); } catch {}
      router.replace('/(onboarding)/range-finder');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Account deletion failed.');
    } finally {
      setIsDeleting(false);
    }
  };

  const confirmDeleteAccount = () => {
    Alert.alert(
      'Delete Account Permanently?',
      'This deletes your CantaYollotl profile, vocal range history, exercise scores, and safety check-ins. It cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete Account', style: 'destructive', onPress: executeDeleteAccount },
      ]
    );
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.eyebrow}>ACCOUNT & CALIBRATION</Text>
      <Text style={styles.title}>{t('tabProfile')}</Text>
      {errorMsg && <View style={styles.errorBox}><Text style={styles.errorText}>{errorMsg}</Text></View>}
      {statusMsg && <View style={styles.statusBox}><Text style={styles.statusText}>{statusMsg}</Text></View>}
      {isLoading ? (
        <View style={styles.loaderBox}><ActivityIndicator color="#4ade80" /></View>
      ) : (
        <>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>{t('languageLabel')}</Text>
            <View style={styles.statsRow}>
              <Pressable
                style={[styles.secondaryBtn, { flex: 1 }, locale === 'en' && { borderColor: '#4ade80', backgroundColor: 'rgba(74, 222, 128, 0.12)' }]}
                onPress={() => void setLocale('en')}
              >
                <Text style={[styles.secondaryBtnText, locale === 'en' && { color: '#4ade80' }]}>English</Text>
              </Pressable>
              <Pressable
                style={[styles.secondaryBtn, { flex: 1 }, locale === 'es' && { borderColor: '#4ade80', backgroundColor: 'rgba(74, 222, 128, 0.12)' }]}
                onPress={() => void setLocale('es')}
              >
                <Text style={[styles.secondaryBtnText, locale === 'es' && { color: '#4ade80' }]}>Español</Text>
              </Pressable>
            </View>
          </View>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>{t('dailyGoalLabel')} ({dailyGoal} {t('dailyGoalSessions')})</Text>
            <View style={styles.statsRow}>
              {ALLOWED_DAILY_GOALS.map((goal) => (
                <Pressable
                  key={goal}
                  style={[
                    styles.secondaryBtn,
                    { flex: 1 },
                    dailyGoal === goal && { borderColor: '#38bdf8', backgroundColor: 'rgba(56, 189, 248, 0.14)' },
                  ]}
                  onPress={() => void handleUpdateDailyGoal(goal)}
                >
                  <Text style={[styles.secondaryBtnText, dailyGoal === goal && { color: '#38bdf8' }]}>
                    {goal}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>Account</Text>
            {userId ? (
              <>
                <Text style={styles.primaryValue}>{profile?.display_name || email || 'Signed-in Singer'}</Text>
                {email && <Text style={styles.mutedValue}>{email}</Text>}
                <View style={styles.statsRow}>
                  <View style={styles.statBox}><Text style={styles.statNum}>{profile?.current_streak_days ?? 0}d</Text><Text style={styles.statCaption}>Streak</Text></View>
                  <View style={styles.statBox}><Text style={styles.statNum}>{profile?.longest_streak_days ?? 0}d</Text><Text style={styles.statCaption}>Best</Text></View>
                  <View style={styles.statBox}><Text style={styles.statNum}>{isPro ? 'PRO' : 'FREE'}</Text><Text style={styles.statCaption}>Plan</Text></View>
                </View>
              </>
            ) : (
              <>
                <Text style={styles.mutedValue}>Sign in to sync your vocal range, streaks, and benchmarks across devices.</Text>
                <Pressable style={[styles.googleBtn, isAuthBusy && styles.btnDisabled]} disabled={isAuthBusy} onPress={handleGoogleSignIn}>
                  {isGoogleSigningIn ? <ActivityIndicator color="#070b16" /> : <Text style={styles.googleBtnText}>Continue with Google</Text>}
                </Pressable>
                {Platform.OS === 'ios' && appleAvailable && (
                  <AppleAuthentication.AppleAuthenticationButton
                    buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
                    buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
                    cornerRadius={12}
                    style={styles.appleBtn}
                    onPress={handleAppleSignIn}
                  />
                )}
                {isSigningIn && <ActivityIndicator color="#f8fafc" />}
                <Pressable style={styles.secondaryBtn} disabled={isAuthBusy} onPress={() => router.push('/auth')}>
                  <Text style={styles.secondaryBtnText}>Sign In with Email Instead</Text>
                </Pressable>
              </>
            )}
          </View>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>Vocal Range</Text>
            <Text style={styles.primaryValue}>
              {activeRange ? `${midiToNoteName(activeRange.safe_min_midi)} - ${midiToNoteName(activeRange.safe_max_midi)} (${activeRange.voice_category.toUpperCase()})` : 'Not calibrated yet'}
            </Text>
            {activeRange && <Text style={styles.mutedValue}>Comfort root: {midiToNoteName(activeRange.comfort_root_midi)}</Text>}
            <Pressable style={styles.secondaryBtn} onPress={() => router.push('/(onboarding)/range-finder')}>
              <Text style={styles.secondaryBtnText}>Recalibrate Vocal Range (800ms Lock)</Text>
            </Pressable>
            <Pressable style={styles.secondaryBtn} onPress={() => router.push('/range-history')}>
              <Text style={styles.secondaryBtnText}>{t('rangeHistoryBtn')}</Text>
            </Pressable>
          </View>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>Subscription & Data</Text>
            {!isPro && (
              <Pressable style={styles.primaryBtn} onPress={() => router.push('/paywall')}>
                <Text style={styles.primaryBtnText}>Upgrade to CantaYollotl Pro</Text>
              </Pressable>
            )}
            <Pressable style={styles.secondaryBtn} disabled={isRestoring} onPress={handleRestorePurchases}>
              {isRestoring ? <ActivityIndicator color="#e2e8f0" /> : <Text style={styles.secondaryBtnText}>Restore Purchases</Text>}
            </Pressable>
            <Pressable style={styles.secondaryBtn} onPress={() => router.push('/diagnostics')}>
              <Text style={styles.secondaryBtnText}>{t('diagnosticsTitle')}</Text>
            </Pressable>
            {userId && (
              <>
                <Pressable style={styles.secondaryBtn} onPress={handleSignOut}><Text style={styles.secondaryBtnText}>Sign Out</Text></Pressable>
                <Pressable style={styles.dangerBtn} disabled={isDeleting} onPress={confirmDeleteAccount}>
                  {isDeleting ? <ActivityIndicator color="#fecdd3" /> : <Text style={styles.dangerBtnText}>Delete Account</Text>}
                </Pressable>
              </>
            )}
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, backgroundColor: '#070b16', padding: 20, paddingBottom: 40, gap: 14 },
  eyebrow: { color: '#38bdf8', fontSize: 12, fontWeight: '700', letterSpacing: 1.2 },
  title: { color: '#f8fafc', fontSize: 28, fontWeight: '800' },
  card: { backgroundColor: '#0f172a', borderRadius: 16, borderWidth: 1, borderColor: '#1e293b', padding: 16, gap: 10 },
  cardLabel: { color: '#94a3b8', fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8 },
  primaryValue: { color: '#f8fafc', fontSize: 18, fontWeight: '700' },
  mutedValue: { color: '#94a3b8', fontSize: 13, lineHeight: 19 },
  statsRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  statBox: { flex: 1, backgroundColor: '#070b16', borderRadius: 12, borderWidth: 1, borderColor: '#1e293b', paddingVertical: 10, alignItems: 'center' },
  statNum: { color: '#4ade80', fontSize: 16, fontWeight: '800' },
  statCaption: { color: '#94a3b8', fontSize: 11, marginTop: 2 },
  googleBtn: { backgroundColor: '#f8fafc', borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 4 },
  googleBtnText: { color: '#070b16', fontWeight: '700', fontSize: 15 },
  appleBtn: { width: '100%', height: 48 },
  btnDisabled: { opacity: 0.6 },
  primaryBtn: { backgroundColor: '#4ade80', borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
  primaryBtnText: { color: '#06101d', fontWeight: '800', fontSize: 14 },
  secondaryBtn: { borderRadius: 12, borderWidth: 1, borderColor: '#334155', paddingVertical: 12, alignItems: 'center' },
  secondaryBtnText: { color: '#e2e8f0', fontWeight: '600', fontSize: 14 },
  dangerBtn: { borderRadius: 12, borderWidth: 1, borderColor: '#fb7185', backgroundColor: 'rgba(244, 63, 94, 0.12)', paddingVertical: 12, alignItems: 'center', marginTop: 4 },
  dangerBtnText: { color: '#fecdd3', fontWeight: '700', fontSize: 14 },
  errorBox: { backgroundColor: 'rgba(244, 63, 94, 0.15)', borderColor: '#fb7185', borderWidth: 1, borderRadius: 12, padding: 12 },
  errorText: { color: '#fecdd3', fontSize: 13 },
  statusBox: { backgroundColor: 'rgba(74, 222, 128, 0.14)', borderColor: '#4ade80', borderWidth: 1, borderRadius: 12, padding: 12 },
  statusText: { color: '#bbf7d0', fontSize: 13 },
  loaderBox: { paddingVertical: 40, alignItems: 'center' },
});
