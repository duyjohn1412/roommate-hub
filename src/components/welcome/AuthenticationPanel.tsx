import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Path } from 'react-native-svg';
import { welcomeColors } from './welcomeTokens';

interface AuthButtonProps {
  label: string;
  variant: 'primary' | 'outline';
  onPress: () => void;
}

export function AuthButton({ label, variant, onPress }: AuthButtonProps) {
  const isPrimary = variant === 'primary';
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      style={[
        styles.authButton,
        isPrimary ? styles.primaryButton : styles.outlineButton,
      ]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <View style={styles.arrowSpacer} />
      <Text style={isPrimary ? styles.primaryText : styles.outlineText}>
        {label}
      </Text>
      <Ionicons
        name="arrow-forward"
        size={18}
        color={isPrimary ? welcomeColors.white : welcomeColors.navy}
      />
    </TouchableOpacity>
  );
}

export function GoogleAuthButton({ onPress }: { onPress: () => void }) {
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      style={styles.googleButton}
      accessibilityRole="button"
      accessibilityLabel="Continue with Google"
    >
      <Svg width={20} height={20} viewBox="0 0 24 24">
        <Path
          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
          fill="#4285F4"
        />
        <Path
          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
          fill="#34A853"
        />
        <Path
          d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
          fill="#FBBC05"
        />
        <Path
          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
          fill="#EA4335"
        />
      </Svg>
      <Text style={styles.googleText}>Continue with Google</Text>
    </TouchableOpacity>
  );
}

export function LegalFooter({
  onPressTerms,
  onPressPrivacy,
}: {
  onPressTerms: () => void;
  onPressPrivacy: () => void;
}) {
  return (
    <Text style={styles.legalText}>
      By continuing, you agree to our{' '}
      <Text style={styles.legalLink} onPress={onPressTerms}>
        Terms of Service
      </Text>{' '}
      and{' '}
      <Text style={styles.legalLink} onPress={onPressPrivacy}>
        Privacy Policy
      </Text>
      .
    </Text>
  );
}

interface AuthenticationPanelProps {
  onSignIn: () => void;
  onCreateAccount: () => void;
  onGoogle: () => void;
  onPressTerms: () => void;
  onPressPrivacy: () => void;
}

export function AuthenticationPanel({
  onSignIn,
  onCreateAccount,
  onGoogle,
  onPressTerms,
  onPressPrivacy,
}: AuthenticationPanelProps) {
  return (
    <View style={styles.panel}>
      <Text style={styles.heading}>Get started</Text>
      <Text style={styles.subtitle}>
        Your shared home is just one step away.
      </Text>

      <AuthButton label="Sign In" variant="primary" onPress={onSignIn} />
      <AuthButton
        label="Create Account"
        variant="outline"
        onPress={onCreateAccount}
      />

      <View style={styles.orRow}>
        <View style={styles.orLine} />
        <Text style={styles.orText}>OR</Text>
        <View style={styles.orLine} />
      </View>

      <GoogleAuthButton onPress={onGoogle} />
      <LegalFooter onPressTerms={onPressTerms} onPressPrivacy={onPressPrivacy} />
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: welcomeColors.white,
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 20,
    marginTop: -18,
    zIndex: 5,
    shadowColor: '#0F2537',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.06,
    shadowRadius: 14,
    elevation: 6,
  },
  heading: {
    fontSize: 22,
    fontWeight: '800',
    color: welcomeColors.navy,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13.5,
    color: welcomeColors.secondaryText,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 18,
  },
  authButton: {
    height: 54,
    borderRadius: 27,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  primaryButton: {
    backgroundColor: welcomeColors.navy,
  },
  outlineButton: {
    backgroundColor: welcomeColors.white,
    borderWidth: 1.8,
    borderColor: welcomeColors.navy,
  },
  arrowSpacer: {
    width: 18,
  },
  primaryText: {
    color: welcomeColors.white,
    fontSize: 15.5,
    fontWeight: '700',
  },
  outlineText: {
    color: welcomeColors.navy,
    fontSize: 15.5,
    fontWeight: '700',
  },
  orRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginVertical: 10,
  },
  orLine: {
    flex: 1,
    height: 1,
    backgroundColor: welcomeColors.lightBorder,
  },
  orText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#94A3B8',
    letterSpacing: 0.6,
  },
  googleButton: {
    height: 52,
    borderRadius: 22,
    backgroundColor: welcomeColors.googleButtonBg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginBottom: 14,
  },
  googleText: {
    fontSize: 15,
    fontWeight: '700',
    color: welcomeColors.navy,
  },
  legalText: {
    fontSize: 11.5,
    color: welcomeColors.secondaryText,
    textAlign: 'center',
    lineHeight: 17,
  },
  legalLink: {
    color: welcomeColors.teal,
    textDecorationLine: 'underline',
    fontWeight: '600',
  },
});
