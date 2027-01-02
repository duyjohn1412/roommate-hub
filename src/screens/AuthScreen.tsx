import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/LanguageContext';
import { appConfig } from '../lib/config';
import { ModalSheet, PrimaryButton } from '../components/ui';
import { FormField, OnboardingPrimaryButton } from '../components/onboarding/OnboardingFormControls';
import { BrandHeader } from '../components/welcome/BrandHeader';
import { WelcomeHeadline } from '../components/welcome/WelcomeHeadline';
import { FeatureList } from '../components/welcome/FeatureList';
import { NeighborhoodIllustration } from '../components/welcome/NeighborhoodIllustration';
import { AuthenticationPanel } from '../components/welcome/AuthenticationPanel';
import { welcomeColors } from '../components/welcome/welcomeTokens';
import { spacing } from '../theme/tokens';

WebBrowser.maybeCompleteAuthSession();

type ScreenView = 'landing' | 'signin' | 'signup';

export function AuthScreen() {
  const {
    isLiveConfigured,
    enterDemoMode,
    startDemoOnboarding,
    signInLive,
    signUpLive,
    signInWithGoogle,
    sendPasswordReset,
    loading,
    error,
  } = useApp();
  const { language, setLanguage, languages, t } = useI18n();

  const [screenView, setScreenView] = useState<ScreenView>('landing');
  const [legalDoc, setLegalDoc] = useState<'terms' | 'privacy' | null>(null);
  const [googleNoticeOpen, setGoogleNoticeOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const [resetEmail, setResetEmail] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetStatus, setResetStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  // Native mobile Google Sign-In via expo-auth-session (used when OAuth client IDs are configured)
  const [googleRequest, googleResponse, promptGoogleAsync] = Google.useIdTokenAuthRequest({
    webClientId: appConfig.googleAuth.webClientId || undefined,
    iosClientId: appConfig.googleAuth.iosClientId || undefined,
    androidClientId: appConfig.googleAuth.androidClientId || undefined,
  });

  useEffect(() => {
    if (googleResponse?.type === 'success') {
      const idToken = googleResponse.params?.id_token;
      if (idToken) {
        signInWithGoogle(idToken).catch((err) => {
          setLocalError(err instanceof Error ? err.message : 'Google Sign-In failed');
        });
      }
    }
  }, [googleResponse, signInWithGoogle]);

  const openSignInPage = () => {
    setLocalError(null);
    setScreenView('signin');
  };

  const openSignUpPage = () => {
    setLocalError(null);
    if (!isLiveConfigured) {
      startDemoOnboarding();
    } else {
      setScreenView('signup');
    }
  };

  const handleSignInSubmit = async () => {
    setLocalError(null);
    if (!isLiveConfigured) {
      setLocalError('Firebase is not configured. Use Interactive Demo Mode below.');
      return;
    }
    if (!email.trim() || !password) {
      setLocalError('Enter your email and password.');
      return;
    }
    try {
      await signInLive(email, password);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Sign in failed');
    }
  };

  const handleSignUpSubmit = async () => {
    setLocalError(null);
    if (!fullName.trim()) {
      setLocalError('Enter your full name.');
      return;
    }
    if (!email.trim()) {
      setLocalError('Enter your email address.');
      return;
    }
    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('Passwords do not match.');
      return;
    }
    try {
      await signUpLive(email, password, fullName);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Sign up failed');
    }
  };

  const handleGoogleAuth = async () => {
    setLocalError(null);
    if (!isLiveConfigured) {
      setGoogleNoticeOpen(true);
      return;
    }
    if (Platform.OS === 'web') {
      try {
        await signInWithGoogle();
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Google Sign-In failed';
        setLocalError(msg);
        setGoogleNoticeOpen(true);
      }
      return;
    }
    if (appConfig.googleAuth.isMobileConfigured && googleRequest) {
      await promptGoogleAsync();
      return;
    }
    setGoogleNoticeOpen(true);
  };

  const handleSendPasswordReset = async () => {
    setResetStatus(null);
    if (!resetEmail.trim()) {
      setResetStatus({ type: 'err', text: 'Please enter your email address.' });
      return;
    }
    setResetBusy(true);
    try {
      await sendPasswordReset(resetEmail);
      setResetStatus({ type: 'ok', text: t.auth.resetSentMessage });
    } catch (err) {
      setResetStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not send reset email.',
      });
    } finally {
      setResetBusy(false);
    }
  };

  const renderLanguageBar = () => (
    <View style={styles.langRow}>
      {languages.map((opt) => {
        const active = opt.code === language;
        return (
          <TouchableOpacity
            key={opt.code}
            onPress={() => setLanguage(opt.code).catch(() => {})}
            style={[styles.langPill, active && styles.langPillActive]}
          >
            <Text style={[styles.langPillText, active && styles.langPillTextActive]}>
              {opt.short}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );

  if (screenView === 'signin' || screenView === 'signup') {
    const isSignUp = screenView === 'signup';
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.flex}
        >
          <ScrollView
            contentContainerStyle={styles.signInScroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.signInFrame}>
              <View style={styles.topActionRow}>
                <TouchableOpacity
                  onPress={() => {
                    setLocalError(null);
                    setScreenView('landing');
                  }}
                  style={styles.backBtn}
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  accessibilityLabel="Back to Welcome"
                >
                  <Ionicons name="chevron-back" size={22} color={welcomeColors.navy} />
                </TouchableOpacity>
                {renderLanguageBar()}
              </View>

              <View style={styles.signInBrandWrap}>
                <BrandHeader />
              </View>

              <Text style={styles.signInHeading}>
                {isSignUp ? t.auth.createAccount : 'Welcome back'}
              </Text>
              <Text style={styles.signInSubtitle}>
                {isSignUp
                  ? 'Set up your Firebase account to create or join a shared room.'
                  : 'Sign in to access your room, chores, chat, and shared expenses.'}
              </Text>

              <View style={styles.signInCard}>
                {isSignUp ? (
                  <FormField
                    label={t.auth.fullName}
                    required
                    leftIcon="person-outline"
                    placeholder="e.g., Alex Nguyen"
                    value={fullName}
                    onChangeText={setFullName}
                    autoCapitalize="words"
                  />
                ) : null}

                <FormField
                  label={t.auth.email}
                  required
                  leftIcon="mail-outline"
                  placeholder="student@university.edu"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                />

                <FormField
                  label={t.auth.password}
                  required
                  leftIcon="lock-closed-outline"
                  placeholder={
                    isSignUp ? 'Minimum 6 characters' : 'Enter your password'
                  }
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  autoCapitalize="none"
                />

                {isSignUp ? (
                  <FormField
                    label={t.auth.confirmPassword}
                    required
                    leftIcon="lock-closed-outline"
                    placeholder="Re-enter your password"
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    secureTextEntry
                    autoCapitalize="none"
                  />
                ) : (
                  <TouchableOpacity
                    style={styles.forgotLink}
                    onPress={() => {
                      setResetEmail(email);
                      setResetStatus(null);
                      setResetOpen(true);
                    }}
                  >
                    <Text style={styles.forgotLinkText}>{t.auth.forgotPassword}</Text>
                  </TouchableOpacity>
                )}

                {localError || error ? (
                  <Text style={styles.errorText}>{localError ?? error}</Text>
                ) : null}

                <OnboardingPrimaryButton
                  label={isSignUp ? t.auth.createAccount : t.auth.signIn}
                  showArrow
                  onPress={isSignUp ? handleSignUpSubmit : handleSignInSubmit}
                  loading={loading}
                  style={{ marginTop: 6 }}
                />

                <TouchableOpacity
                  activeOpacity={0.85}
                  style={styles.googleInlineBtn}
                  onPress={handleGoogleAuth}
                  disabled={loading}
                >
                  <Ionicons name="logo-google" size={16} color={welcomeColors.navy} />
                  <Text style={styles.googleInlineText}>{t.auth.continueGoogle}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.85}
                  style={styles.demoBtn}
                  onPress={enterDemoMode}
                  disabled={loading}
                >
                  <Ionicons name="sparkles-outline" size={16} color={welcomeColors.teal} />
                  <Text style={styles.demoBtnText}>{t.auth.tryDemo}</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => {
                  setLocalError(null);
                  setScreenView(isSignUp ? 'signin' : 'signup');
                }}
                style={styles.switchAuthLink}
              >
                <Text style={styles.switchAuthText}>
                  {isSignUp ? 'Already have an account? ' : "Don't have an account? "}
                  <Text style={styles.switchAuthBold}>
                    {isSignUp ? t.auth.signIn : t.auth.createAccount}
                  </Text>
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>

        {renderForgotPasswordModal()}
        {renderGoogleNoticeModal()}
      </SafeAreaView>
    );
  }

  function renderForgotPasswordModal() {
    return (
      <ModalSheet
        visible={resetOpen}
        title={t.auth.resetTitle}
        onClose={() => setResetOpen(false)}
      >
        <Text style={styles.legalBody}>{t.auth.resetSubtitle}</Text>
        <View style={{ marginTop: spacing.md }}>
          <FormField
            label={t.auth.email}
            required
            leftIcon="mail-outline"
            placeholder="student@university.edu"
            value={resetEmail}
            onChangeText={setResetEmail}
            autoCapitalize="none"
            keyboardType="email-address"
          />
        </View>
        {resetStatus ? (
          <View
            style={[
              styles.infoBanner,
              resetStatus.type === 'ok'
                ? { backgroundColor: '#E6F5F0' }
                : { backgroundColor: '#FEECEB' },
            ]}
          >
            <Ionicons
              name={
                resetStatus.type === 'ok'
                  ? 'checkmark-circle-outline'
                  : 'alert-circle-outline'
              }
              size={18}
              color={resetStatus.type === 'ok' ? '#13795B' : '#B42318'}
            />
            <Text
              style={[
                styles.infoBannerText,
                { color: resetStatus.type === 'ok' ? '#13795B' : '#B42318' },
              ]}
            >
              {resetStatus.text}
            </Text>
          </View>
        ) : null}
        <PrimaryButton
          label={t.auth.sendResetLink}
          icon="mail-outline"
          loading={resetBusy}
          onPress={handleSendPasswordReset}
        />
      </ModalSheet>
    );
  }

  function renderGoogleNoticeModal() {
    return (
      <ModalSheet
        visible={googleNoticeOpen}
        title={t.auth.continueGoogle}
        onClose={() => setGoogleNoticeOpen(false)}
      >
        <View style={styles.infoBanner}>
          <Ionicons name="logo-google" size={18} color={welcomeColors.navy} />
          <Text style={styles.infoBannerText}>
            On Web, Google Sign-In launches Firebase popup OAuth directly (make sure the
            Google provider is enabled in Firebase Console → Authentication → Sign-in
            method). On mobile Expo Go, add EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID (or iOS /
            Android client IDs) in `.env`.
          </Text>
        </View>
        <PrimaryButton
          label={t.auth.tryDemo}
          icon="play-circle-outline"
          onPress={() => {
            setGoogleNoticeOpen(false);
            enterDemoMode();
          }}
        />
      </ModalSheet>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          bounces={false}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.responsiveFrame}>
            <View style={styles.upperSection}>
              <View style={styles.blobTopLeft} />
              <View style={styles.blobMidRight} />
              <View style={styles.dotLeft} />

              <View style={styles.landingLangWrap}>{renderLanguageBar()}</View>
              <BrandHeader />
              <WelcomeHeadline />
              <FeatureList />
              <NeighborhoodIllustration />
            </View>

            <AuthenticationPanel
              onSignIn={openSignInPage}
              onCreateAccount={openSignUpPage}
              onGoogle={handleGoogleAuth}
              onPressTerms={() => setLegalDoc('terms')}
              onPressPrivacy={() => setLegalDoc('privacy')}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {renderGoogleNoticeModal()}
      {renderForgotPasswordModal()}

      <ModalSheet
        visible={legalDoc !== null}
        title={legalDoc === 'terms' ? 'Terms of Service' : 'Privacy Policy'}
        onClose={() => setLegalDoc(null)}
      >
        <Text style={styles.legalBody}>
          {legalDoc === 'terms'
            ? 'Roommate Hub helps students coordinate shared chores and expenses globally. Payment statuses are manually self-reported and do not constitute banking or escrow services.'
            : 'Roommate Hub keeps room data strictly scoped to authenticated room members via Firebase Authentication and Cloud Firestore Security Rules.'}
        </Text>
      </ModalSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: welcomeColors.background },
  flex: { flex: 1 },
  scrollContent: { flexGrow: 1, justifyContent: 'space-between' },
  responsiveFrame: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center' },
  upperSection: { paddingTop: 14, position: 'relative', overflow: 'hidden' },
  landingLangWrap: { alignItems: 'flex-end', paddingHorizontal: 18, marginBottom: 4 },
  topActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  langRow: { flexDirection: 'row', gap: 5 },
  langPill: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#E8F0F3',
  },
  langPillActive: { backgroundColor: welcomeColors.navy },
  langPillText: { fontSize: 11, fontWeight: '700', color: welcomeColors.navy },
  langPillTextActive: { color: welcomeColors.white },
  blobTopLeft: {
    position: 'absolute',
    top: -40,
    left: -40,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: '#EAF4F6',
  },
  blobMidRight: {
    position: 'absolute',
    top: 120,
    right: -35,
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: '#F4F1FA',
  },
  dotLeft: {
    position: 'absolute',
    top: 82,
    left: 22,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#E0EEF4',
  },
  signInScroll: {
    flexGrow: 1,
    padding: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  signInFrame: { width: '100%', maxWidth: 440 },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: welcomeColors.white,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: welcomeColors.lightBorder,
  },
  signInBrandWrap: { alignItems: 'flex-start', marginBottom: 4 },
  signInHeading: {
    fontSize: 28,
    fontWeight: '800',
    color: welcomeColors.navy,
    letterSpacing: -0.4,
  },
  signInSubtitle: {
    fontSize: 14.5,
    color: welcomeColors.secondaryText,
    marginTop: 6,
    marginBottom: 18,
    lineHeight: 21,
  },
  signInCard: {
    backgroundColor: welcomeColors.white,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: welcomeColors.lightBorder,
  },
  forgotLink: {
    alignSelf: 'flex-end',
    marginTop: -6,
    marginBottom: 10,
  },
  forgotLinkText: {
    fontSize: 13,
    fontWeight: '700',
    color: welcomeColors.teal,
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    padding: 12,
    marginBottom: spacing.md,
  },
  infoBannerText: {
    flex: 1,
    fontSize: 13,
    color: welcomeColors.navy,
    lineHeight: 19,
  },
  errorText: {
    color: '#B42318',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: spacing.sm,
  },
  googleInlineBtn: {
    marginTop: 10,
    backgroundColor: welcomeColors.white,
    borderWidth: 1,
    borderColor: welcomeColors.lightBorder,
    borderRadius: 999,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  googleInlineText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: welcomeColors.navy,
  },
  demoBtn: {
    marginTop: 10,
    backgroundColor: welcomeColors.lightTeal,
    borderRadius: 999,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  demoBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: welcomeColors.navy,
  },
  switchAuthLink: {
    marginTop: 18,
    alignItems: 'center',
  },
  switchAuthText: { fontSize: 14, color: welcomeColors.secondaryText },
  switchAuthBold: { color: welcomeColors.teal, fontWeight: '700' },
  legalBody: {
    fontSize: 14,
    color: welcomeColors.secondaryText,
    lineHeight: 21,
  },
});
