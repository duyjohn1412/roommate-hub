import React, { useState } from 'react';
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
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { ModalSheet } from '../components/ui';
import {
  FormField,
  OnboardingPrimaryButton,
} from '../components/onboarding/OnboardingFormControls';
import { OnboardingTitle } from '../components/onboarding/OnboardingTitle';
import { BrandHeader } from '../components/welcome/BrandHeader';
import { WelcomeHeadline } from '../components/welcome/WelcomeHeadline';
import { FeatureList } from '../components/welcome/FeatureList';
import { NeighborhoodIllustration } from '../components/welcome/NeighborhoodIllustration';
import { AuthenticationPanel } from '../components/welcome/AuthenticationPanel';
import { welcomeColors } from '../components/welcome/welcomeTokens';
import { spacing } from '../theme/tokens';

export function AuthScreen() {
  const {
    isLiveConfigured,
    enterDemoMode,
    startDemoOnboarding,
    signInLive,
    loading,
    error,
  } = useApp();

  const [screenView, setScreenView] = useState<'landing' | 'signin'>('landing');
  const [legalDoc, setLegalDoc] = useState<'terms' | 'privacy' | null>(null);
  const [googleNoticeOpen, setGoogleNoticeOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const openSignInPage = () => {
    setLocalError(null);
    setScreenView('signin');
  };

  const handleLiveSubmit = async () => {
    setLocalError(null);
    if (!isLiveConfigured) {
      setLocalError(
        'Firebase is not configured in .env yet. Add EXPO_PUBLIC_FIREBASE_* keys, or tap "Explore Interactive Demo" below.',
      );
      return;
    }
    if (!email.trim() || !password) {
      setLocalError('Enter your email and password.');
      return;
    }
    try {
      await signInLive(email, password);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Authentication failed');
    }
  };

  const handleGoogleAuth = async () => {
    setGoogleNoticeOpen(true);
  };

  if (screenView === 'signin') {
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
              <View style={styles.signInTopBar}>
                <TouchableOpacity
                  onPress={() => setScreenView('landing')}
                  activeOpacity={0.75}
                  style={styles.signInBackBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Back to welcome"
                >
                  <Ionicons
                    name="chevron-back"
                    size={24}
                    color={welcomeColors.navy}
                  />
                </TouchableOpacity>
                <Text style={styles.signInTopTitle}>SIGN IN</Text>
                <View style={{ width: 36 }} />
              </View>

              <OnboardingTitle
                centered
                icon="log-in-outline"
                iconBg={welcomeColors.lightTeal}
                iconColor="#128A78"
                title="Welcome back!"
                subtitle="Sign in to check your room status, chores, and shared expenses."
              />

              <View style={styles.signInCard}>
                {!isLiveConfigured ? (
                  <View style={styles.infoBanner}>
                    <Ionicons
                      name="information-circle-outline"
                      size={18}
                      color={welcomeColors.navy}
                    />
                    <Text style={styles.infoBannerText}>
                      Firebase `.env` is not connected yet. You can still explore
                      the full 4-roommate experience in Demo Mode below.
                    </Text>
                  </View>
                ) : null}

                <FormField
                  label="Email"
                  required
                  leftIcon="mail-outline"
                  placeholder="student@university.edu"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                />

                <FormField
                  label="Password"
                  required
                  leftIcon="lock-closed-outline"
                  placeholder="Enter your password"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  autoCapitalize="none"
                />

                {localError || error ? (
                  <Text style={styles.errorText}>{localError ?? error}</Text>
                ) : null}

                <OnboardingPrimaryButton
                  label="Sign In"
                  showArrow
                  onPress={handleLiveSubmit}
                  loading={loading}
                  style={{ marginTop: 6 }}
                />

                <TouchableOpacity
                  activeOpacity={0.85}
                  style={styles.demoBtn}
                  onPress={enterDemoMode}
                  disabled={loading}
                >
                  <Ionicons
                    name="sparkles-outline"
                    size={16}
                    color={welcomeColors.teal}
                  />
                  <Text style={styles.demoBtnText}>
                    Explore Interactive Demo (4 Roommates)
                  </Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => {
                  if (!isLiveConfigured) {
                    startDemoOnboarding();
                  } else {
                    setScreenView('landing');
                  }
                }}
                style={styles.switchAuthLink}
              >
                <Text style={styles.switchAuthText}>
                  Don't have an account?{' '}
                  <Text style={styles.switchAuthBold}>Create Account</Text>
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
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
            {/* Upper Section (~65%): Brand, Headline, Features & Neighborhood */}
            <View style={styles.upperSection}>
              <View style={styles.blobTopLeft} />
              <View style={styles.blobMidRight} />
              <View style={styles.dotLeft} />

              <BrandHeader />
              <WelcomeHeadline />
              <FeatureList />
              <NeighborhoodIllustration />
            </View>

            {/* Lower Section (~35%): Rounded Authentication Panel */}
            <AuthenticationPanel
              onSignIn={openSignInPage}
              onCreateAccount={() => {
                if (!isLiveConfigured) {
                  startDemoOnboarding();
                } else {
                  startDemoOnboarding();
                }
              }}
              onGoogle={handleGoogleAuth}
              onPressTerms={() => setLegalDoc('terms')}
              onPressPrivacy={() => setLegalDoc('privacy')}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Google OAuth Integration Notice Modal */}
      <ModalSheet
        visible={googleNoticeOpen}
        title="Continue with Google"
        onClose={() => setGoogleNoticeOpen(false)}
      >
        <View style={styles.infoBanner}>
          <Ionicons
            name="logo-google"
            size={18}
            color={welcomeColors.navy}
          />
          <Text style={styles.infoBannerText}>
            {isLiveConfigured
              ? 'Enable Google Sign-In under Firebase Console → Authentication → Sign-in method → Google to turn on one-tap Google login. Use Email / Password or Interactive Demo for now.'
              : 'Google OAuth requires enabling Google Sign-In in your Firebase project. No fake login is performed.'}
          </Text>
        </View>
        <TouchableOpacity
          activeOpacity={0.85}
          style={styles.demoBtn}
          onPress={() => {
            setGoogleNoticeOpen(false);
            enterDemoMode();
          }}
        >
          <Ionicons name="sparkles-outline" size={16} color={welcomeColors.teal} />
          <Text style={styles.demoBtnText}>
            Explore Interactive Demo (4 Roommates)
          </Text>
        </TouchableOpacity>
      </ModalSheet>

      {/* Terms of Service / Privacy Policy Modal */}
      <ModalSheet
        visible={legalDoc !== null}
        title={legalDoc === 'terms' ? 'Terms of Service' : 'Privacy Policy'}
        onClose={() => setLegalDoc(null)}
      >
        <Text style={styles.legalBody}>
          {legalDoc === 'terms'
            ? 'ROOMMATE HUB is a shared-living coordination platform for students. Expense payment statuses are manual self-reports and do not verify external bank transfers. Chore completion photos are user-submitted evidence visible only to active members of your room.'
            : 'ROOMMATE HUB enforces privacy by default using room-scoped Row Level Security (RLS) and private storage buckets for receipt scans and chore completion photos. Your data is accessible only to active members of your shared room.'}
        </Text>
      </ModalSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: welcomeColors.background,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    backgroundColor: welcomeColors.background,
  },
  responsiveFrame: {
    flex: 1,
    width: '100%',
    maxWidth: 460,
    justifyContent: 'space-between',
    backgroundColor: welcomeColors.background,
  },
  upperSection: {
    flexGrow: 1,
    position: 'relative',
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 122,
    overflow: 'hidden',
  },
  blobTopLeft: {
    position: 'absolute',
    top: -65,
    left: -55,
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: '#E5F2F6',
  },
  blobMidRight: {
    position: 'absolute',
    top: 46,
    right: -70,
    width: 210,
    height: 210,
    borderRadius: 105,
    backgroundColor: '#E8F4F7',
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
  demoBtn: {
    marginTop: spacing.md,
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
  legalBody: {
    fontSize: 14,
    color: welcomeColors.secondaryText,
    lineHeight: 21,
  },
  signInScroll: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 32,
  },
  signInFrame: {
    width: '100%',
    maxWidth: 460,
  },
  signInTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    paddingBottom: 14,
  },
  signInBackBtn: {
    width: 36,
    height: 36,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  signInTopTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: welcomeColors.secondaryText,
    letterSpacing: 0.7,
  },
  signInCard: {
    backgroundColor: welcomeColors.white,
    borderRadius: 24,
    padding: 18,
    shadowColor: '#172B4D',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 3,
  },
  switchAuthLink: {
    marginTop: 18,
    alignItems: 'center',
  },
  switchAuthText: {
    fontSize: 13.5,
    color: welcomeColors.secondaryText,
  },
  switchAuthBold: {
    color: welcomeColors.teal,
    fontWeight: '700',
  },
});
