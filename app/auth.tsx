import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import * as AppleAuthentication from 'expo-apple-authentication';
import Purchases from 'react-native-purchases';
import { WixaricaDivider, YollotlEmblem } from '../components/YollotlBrand';
import { useI18n } from '../lib/i18n';
import { supabase } from '../lib/supabase';
import { signInWithGoogleNative } from '../lib/googleAuth';

type AuthMode = 'signin' | 'signup';

function getErrorCode(err: unknown): string | undefined {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    return String((err as { code?: unknown }).code ?? '');
  }
  return undefined;
}

export default function AuthScreen() {
  const { locale, setLocale, t } = useI18n();
  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [appleAvailable, setAppleAvailable] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAppleLoading, setIsAppleLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isBusy = isSubmitting || isAppleLoading || isGoogleLoading;

  useEffect(() => {
    if (Platform.OS === 'ios') {
      AppleAuthentication.isAvailableAsync()
        .then(setAppleAvailable)
        .catch(() => setAppleAvailable(false));
    }
  }, []);

  const syncPurchasesAndRoute = async (userId: string) => {
    try {
      await Purchases.logIn(userId);
    } catch {
      // Ignore if RevenueCat SDK is unconfigured on current target
    }

    const { data: activeRange } = await supabase
      .from('vocal_ranges')
      .select('id')
      .eq('user_id', userId)
      .eq('is_active', true)
      .maybeSingle();

    if (activeRange) {
      router.replace('/(tabs)');
    } else {
      router.replace('/(onboarding)/range-finder');
    }
  };

  const handleEmailAuth = async () => {
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || password.length < 6) {
      setErrorMsg('Enter a valid email and a password of at least 6 characters.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      if (mode === 'signin') {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (error) throw error;
        if (data.user) {
          await syncPurchasesAndRoute(data.user.id);
        }
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
        });
        if (error) throw error;

        if (data.session?.user) {
          await syncPurchasesAndRoute(data.session.user.id);
        } else {
          setStatusMsg(
            'Account created. Check your inbox to confirm your email, then sign in.'
          );
          setMode('signin');
        }
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Authentication failed.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsGoogleLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const data = await signInWithGoogleNative();
      if (data.user) {
        await syncPurchasesAndRoute(data.user.id);
      }
    } catch (err: unknown) {
      const code = getErrorCode(err);
      const msg =
        err instanceof Error ? err.message : 'Google Sign-In failed.';
      const canceled =
        code === 'SIGN_IN_CANCELLED' ||
        code === '-5' ||
        msg.toLowerCase().includes('cancel');
      if (!canceled) {
        setErrorMsg(msg);
      }
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleAppleSignIn = async () => {
    setIsAppleLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });

      if (!credential.identityToken) {
        throw new Error('Apple did not return an identity token.');
      }

      const { data, error } = await supabase.auth.signInWithIdToken({
        provider: 'apple',
        token: credential.identityToken,
      });
      if (error) throw error;

      const fullName = [
        credential.fullName?.givenName,
        credential.fullName?.familyName,
      ]
        .filter(Boolean)
        .join(' ')
        .trim();

      if (fullName && data.user) {
        await supabase
          .from('profiles')
          .update({ display_name: fullName })
          .eq('id', data.user.id);
      }

      if (data.user) {
        await syncPurchasesAndRoute(data.user.id);
      }
    } catch (err: unknown) {
      const code = getErrorCode(err);
      if (code !== 'ERR_REQUEST_CANCELED') {
        const message =
          err instanceof Error ? err.message : 'Sign in with Apple failed.';
        setErrorMsg(message);
      }
    } finally {
      setIsAppleLoading(false);
    }
  };

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      <WixaricaDivider />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <YollotlEmblem size={44} />
          <Text style={styles.eyebrow}>CANTAYOLLOTL</Text>
        </View>
        <Pressable
          style={{
            borderWidth: 1,
            borderColor: '#334155',
            borderRadius: 999,
            paddingHorizontal: 12,
            paddingVertical: 5,
            backgroundColor: '#0f172a',
          }}
          onPress={() => void setLocale(locale === 'en' ? 'es' : 'en')}
        >
          <Text style={{ color: '#38bdf8', fontSize: 12, fontWeight: '800' }}>
            {locale === 'en' ? 'ES' : 'EN'}
          </Text>
        </Pressable>
      </View>

      <Text style={styles.title}>
        {mode === 'signin' ? t('authSignIn') : t('authSignUp')}
      </Text>
      <Text style={styles.subtitle}>{t('authSubtitle')}</Text>

      <View style={styles.modeRow}>
        <Pressable
          style={[styles.modeChip, mode === 'signin' && styles.modeChipActive]}
          onPress={() => {
            setMode('signin');
            setErrorMsg(null);
          }}
        >
          <Text
            style={[
              styles.modeText,
              mode === 'signin' && styles.modeTextActive,
            ]}
          >
            {t('authSignIn')}
          </Text>
        </Pressable>
        <Pressable
          style={[styles.modeChip, mode === 'signup' && styles.modeChipActive]}
          onPress={() => {
            setMode('signup');
            setErrorMsg(null);
          }}
        >
          <Text
            style={[
              styles.modeText,
              mode === 'signup' && styles.modeTextActive,
            ]}
          >
            {t('authSignUp')}
          </Text>
        </Pressable>
      </View>

      {errorMsg && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      )}
      {statusMsg && (
        <View style={styles.statusBox}>
          <Text style={styles.statusText}>{statusMsg}</Text>
        </View>
      )}

      <View style={styles.formCard}>
        <Text style={styles.label}>Email</Text>
        <TextInput
          value={email}
          onChangeText={setEmail}
          placeholder="singer@example.com"
          placeholderTextColor="#64748b"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          textContentType="emailAddress"
          style={styles.input}
        />

        <Text style={styles.label}>Password</Text>
        <TextInput
          value={password}
          onChangeText={setPassword}
          placeholder="At least 6 characters"
          placeholderTextColor="#64748b"
          secureTextEntry
          autoCapitalize="none"
          textContentType={mode === 'signin' ? 'password' : 'newPassword'}
          style={styles.input}
        />

        <Pressable
          style={[styles.primaryBtn, isBusy && styles.btnDisabled]}
          disabled={isBusy}
          onPress={handleEmailAuth}
        >
          {isSubmitting ? (
            <ActivityIndicator color="#06101d" />
          ) : (
            <Text style={styles.primaryBtnText}>
              {mode === 'signin' ? t('authContinueEmail') : t('authSignUp')}
            </Text>
          )}
        </Pressable>

        <View style={styles.dividerRow}>
          <View style={styles.divider} />
          <Text style={styles.dividerText}>or</Text>
          <View style={styles.divider} />
        </View>

        <Pressable
          style={[styles.googleBtn, isBusy && styles.btnDisabled]}
          disabled={isBusy}
          onPress={handleGoogleSignIn}
        >
          {isGoogleLoading ? (
            <ActivityIndicator color="#070b16" />
          ) : (
            <Text style={styles.googleBtnText}>{t('authContinueGoogle')}</Text>
          )}
        </Pressable>

        {Platform.OS === 'ios' && appleAvailable && (
          <>
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={
                AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN
              }
              buttonStyle={
                AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
              }
              cornerRadius={12}
              style={styles.appleBtn}
              onPress={handleAppleSignIn}
            />
            {isAppleLoading && <ActivityIndicator color="#f8fafc" />}
          </>
        )}
      </View>

      <Pressable
        style={styles.guestBtn}
        onPress={() => router.replace('/(tabs)')}
      >
        <Text style={styles.guestText}>{t('authGuest')}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, backgroundColor: '#070b16', padding: 20, justifyContent: 'center', gap: 14 },
  eyebrow: { color: '#38bdf8', fontSize: 12, fontWeight: '700', letterSpacing: 1.2 },
  title: { color: '#f8fafc', fontSize: 30, fontWeight: '800' },
  subtitle: { color: '#94a3b8', fontSize: 14, lineHeight: 20 },
  modeRow: { flexDirection: 'row', backgroundColor: '#0f172a', borderRadius: 12, borderWidth: 1, borderColor: '#1e293b', padding: 4, gap: 4 },
  modeChip: { flex: 1, paddingVertical: 10, borderRadius: 9, alignItems: 'center' },
  modeChipActive: { backgroundColor: '#1e293b' },
  modeText: { color: '#94a3b8', fontSize: 13, fontWeight: '700' },
  modeTextActive: { color: '#f8fafc' },
  formCard: { backgroundColor: '#0f172a', borderRadius: 16, borderWidth: 1, borderColor: '#1e293b', padding: 16, gap: 10 },
  label: { color: '#cbd5e1', fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  input: { backgroundColor: '#070b16', borderRadius: 12, borderWidth: 1, borderColor: '#334155', paddingHorizontal: 14, paddingVertical: 12, color: '#f8fafc', fontSize: 15 },
  primaryBtn: { backgroundColor: '#4ade80', borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 4 },
  primaryBtnText: { color: '#06101d', fontWeight: '800', fontSize: 15 },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 4 },
  divider: { flex: 1, height: 1, backgroundColor: '#1e293b' },
  dividerText: { color: '#64748b', fontSize: 12, fontWeight: '600' },
  googleBtn: { backgroundColor: '#f8fafc', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  googleBtnText: { color: '#070b16', fontWeight: '700', fontSize: 15 },
  appleBtn: { width: '100%', height: 48 },
  guestBtn: { paddingVertical: 12, alignItems: 'center' },
  guestText: { color: '#94a3b8', fontSize: 13, fontWeight: '600' },
  errorBox: { backgroundColor: 'rgba(244, 63, 94, 0.15)', borderColor: '#fb7185', borderWidth: 1, borderRadius: 12, padding: 12 },
  errorText: { color: '#fecdd3', fontSize: 13 },
  statusBox: { backgroundColor: 'rgba(74, 222, 128, 0.14)', borderColor: '#4ade80', borderWidth: 1, borderRadius: 12, padding: 12 },
  statusText: { color: '#bbf7d0', fontSize: 13 },
  btnDisabled: { opacity: 0.6 },
});
