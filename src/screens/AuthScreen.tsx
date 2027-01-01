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
import { getSupabaseClient } from '../lib/supabase';
import { ModalSheet, PrimaryButton, TextField } from '../components/ui';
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
    signUpLive,
    loading,
    error,
  } = useApp();

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [legalDoc, setLegalDoc] = useState<'terms' | 'privacy' | null>(null);
  const [googleNoticeOpen, setGoogleNoticeOpen] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const openAuthModal = (mode: 'signin' | 'signup') => {
    setAuthMode(mode);
    setLocalError(null);
    setAuthModalOpen(true);
  };

  const handleLiveSubmit = async () => {
    setLocalError(null);
    if (!isLiveConfigured) {
      setLocalError(
        'Supabase is not configured in .env yet. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY, or tap "Explore Interactive Demo" below.',
      );
      return;
    }
    if (!email.trim() || !password) {
      setLocalError('Enter your email and password.');
      return;
    }
    try {
      if (authMode === 'signup') {
        if (!displayName.trim()) {
          setLocalError('Enter your display name.');
          return;
        }
        await signUpLive(email, password, displayName);
      } else {
        await signInLive(email, password);
      }
      setAuthModalOpen(false);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Authentication failed');
    }
  };

  const handleGoogleAuth = async () => {
    if (!isLiveConfigured) {
      setGoogleNoticeOpen(true);
      return;
    }
    try {
      const supabase = getSupabaseClient();
      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: 'google',
      });
      if (oauthErr) {
        setLocalError(oauthErr.message);
        setGoogleNoticeOpen(true);
      }
    } catch {
      setGoogleNoticeOpen(true);
    }
  };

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
              onSignIn={() => openAuthModal('signin')}
              onCreateAccount={() => openAuthModal('signup')}
              onGoogle={handleGoogleAuth}
              onPressTerms={() => setLegalDoc('terms')}
              onPressPrivacy={() => setLegalDoc('privacy')}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Sign In / Create Account Modal */}
      <ModalSheet
        visible={authModalOpen}
        title={authMode === 'signin' ? 'Sign In' : 'Create Account'}
        onClose={() => setAuthModalOpen(false)}
      >
        {!isLiveConfigured ? (
          <View style={styles.infoBanner}>
            <Ionicons
              name="information-circle-outline"
              size={18}
              color={welcomeColors.navy}
            />
            <Text style={styles.infoBannerText}>
              Live Supabase credentials are not configured in `.env`. You can still
              explore the full 4-roommate experience in Demo Mode below.
            </Text>
          </View>
        ) : null}

        {authMode === 'signup' ? (
          <TextField
            label="Display Name"
            placeholder="e.g., Alex"
            value={displayName}
            onChangeText={setDisplayName}
            autoCapitalize="words"
          />
        ) : null}
        <TextField
          label="Email"
          placeholder="student@university.edu"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
        />
        <TextField
          label="Password"
          placeholder="••••••••"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
        />
        {localError || error ? (
          <Text style={styles.errorText}>{localError ?? error}</Text>
        ) : null}
        <PrimaryButton
          label={authMode === 'signin' ? 'Sign In' : 'Create Account'}
          onPress={handleLiveSubmit}
          loading={loading}
        />

        <TouchableOpacity
          activeOpacity={0.85}
          style={styles.demoBtn}
          onPress={() => {
            setAuthModalOpen(false);
            if (authMode === 'signup') {
              startDemoOnboarding();
            } else {
              enterDemoMode();
            }
          }}
          disabled={loading}
        >
          <Ionicons name="sparkles-outline" size={16} color={welcomeColors.teal} />
          <Text style={styles.demoBtnText}>
            {authMode === 'signup'
              ? 'Try 3-Step Onboarding Flow (Demo)'
              : 'Explore Interactive Demo (4 Roommates)'}
          </Text>
        </TouchableOpacity>
      </ModalSheet>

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
              ? 'Configure Google OAuth Client ID/Secret under Supabase → Authentication → Providers → Google to enable one-tap Google sign-in.'
              : 'Google OAuth requires a configured Supabase project (.env) with Google provider enabled. No fake login is performed.'}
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
});
