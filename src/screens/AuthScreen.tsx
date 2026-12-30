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
import {
  Card,
  PrimaryButton,
  SecondaryButton,
  StatusBadge,
  TextField,
} from '../components/ui';
import { strings } from '../lib/i18n';
import { colors, radii, spacing } from '../theme/tokens';

export function AuthScreen() {
  const { isLiveConfigured, enterDemoMode, signInLive, signUpLive, loading, error } =
    useApp();

  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const handleLiveSubmit = async () => {
    setLocalError(null);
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
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Authentication failed');
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.container}>
          <View style={styles.hero}>
            <View style={styles.logoCircle}>
              <Ionicons name="home" size={34} color={colors.white} />
            </View>
            <Text style={styles.title}>{strings.appName}</Text>
            <Text style={styles.tagline}>{strings.tagline}</Text>
            <View style={styles.pillRow}>
              <StatusBadge label="Global-First" tone="info" />
              <StatusBadge label="ISO 4217" tone="success" />
              <StatusBadge label="AI Receipt Scan" tone="warning" />
            </View>
          </View>

          <Card>
            <Text style={styles.featureHeading}>
              One shared-living workspace for dorms & apartments worldwide
            </Text>
            <View style={styles.featureList}>
              <FeatureItem
                icon="camera-outline"
                text="Photo-based chore completion — no approval bottlenecks"
              />
              <FeatureItem
                icon="receipt-outline"
                text="AI receipt extraction with mandatory human review"
              />
              <FeatureItem
                icon="calculator-outline"
                text="Deterministic multi-currency splits in integer minor units"
              />
              <FeatureItem
                icon="notifications-outline"
                text="Automatic overdue reminders targeting unpaid roommates only"
              />
            </View>

            <PrimaryButton
              label="Explore Interactive Demo (4 Roommates)"
              icon="play-circle-outline"
              onPress={enterDemoMode}
              loading={loading}
              style={{ marginTop: spacing.md }}
            />
            <Text style={styles.demoNote}>
              Pre-seeded with Alex (US), Mia (Germany), Kenji (Japan), and An (Vietnam).
              Switch between roommates anytime with one tap.
            </Text>
          </Card>

          <Card>
            <View style={styles.liveHeader}>
              <Text style={styles.cardTitle}>Live Supabase Account</Text>
              <StatusBadge
                label={isLiveConfigured ? 'Connected' : 'Setup Needed'}
                tone={isLiveConfigured ? 'success' : 'neutral'}
              />
            </View>

            {isLiveConfigured ? (
              <>
                <View style={styles.modeToggle}>
                  <TouchableOpacity
                    onPress={() => setAuthMode('signin')}
                    style={[
                      styles.modeBtn,
                      authMode === 'signin' && styles.modeBtnActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.modeBtnText,
                        authMode === 'signin' && styles.modeBtnTextActive,
                      ]}
                    >
                      Sign In
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setAuthMode('signup')}
                    style={[
                      styles.modeBtn,
                      authMode === 'signup' && styles.modeBtnActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.modeBtnText,
                        authMode === 'signup' && styles.modeBtnTextActive,
                      ]}
                    >
                      Create Account
                    </Text>
                  </TouchableOpacity>
                </View>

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
                <SecondaryButton
                  label={authMode === 'signup' ? 'Sign Up with Supabase' : 'Sign In'}
                  onPress={handleLiveSubmit}
                  disabled={loading}
                />
              </>
            ) : (
              <Text style={styles.setupHint}>
                Add `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` to
                `.env` (see `docs/SETUP_SUPABASE_GEMINI.md`) to enable live accounts and
                server-side Gemini receipt extraction.
              </Text>
            )}
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function FeatureItem({
  icon,
  text,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  text: string;
}) {
  return (
    <View style={styles.featureRow}>
      <Ionicons name={icon} size={18} color={colors.primary} style={{ marginTop: 1 }} />
      <Text style={styles.featureText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  container: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  hero: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
  },
  logoCircle: {
    width: 68,
    height: 68,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  title: {
    fontSize: 30,
    fontWeight: '800',
    color: colors.primaryDark,
    letterSpacing: -0.5,
  },
  tagline: {
    fontSize: 15,
    color: colors.textSecondary,
    marginTop: 4,
    fontWeight: '500',
  },
  pillRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: spacing.md,
  },
  featureHeading: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  featureList: {
    gap: 10,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  featureText: {
    flex: 1,
    fontSize: 14,
    color: colors.textSecondary,
    lineHeight: 20,
  },
  demoNote: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.sm,
    lineHeight: 17,
  },
  liveHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  modeToggle: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.md,
    padding: 4,
    marginBottom: spacing.md,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: radii.sm,
    alignItems: 'center',
  },
  modeBtnActive: {
    backgroundColor: colors.white,
  },
  modeBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  modeBtnTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  errorText: {
    color: colors.danger,
    fontSize: 13,
    marginBottom: spacing.sm,
    fontWeight: '500',
  },
  setupHint: {
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 19,
  },
});
