import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { welcomeColors } from '../welcome/welcomeTokens';

interface ProgressIndicatorProps {
  step: 1 | 2 | 3;
}

export function ProgressIndicator({ step }: ProgressIndicatorProps) {
  const percent = step === 1 ? 33 : step === 2 ? 66 : 100;
  return (
    <View style={styles.track} accessibilityRole="progressbar">
      <View style={[styles.fill, { width: `${percent}%` }]} />
    </View>
  );
}

interface OnboardingHeaderProps {
  step: 1 | 2 | 3;
  onBack: () => void;
  backLabel?: string;
}

export function OnboardingHeader({
  step,
  onBack,
  backLabel = 'Back',
}: OnboardingHeaderProps) {
  return (
    <View style={styles.wrapper}>
      <View style={styles.topRow}>
        <TouchableOpacity
          onPress={onBack}
          activeOpacity={0.75}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel={backLabel}
        >
          <Ionicons name="arrow-back" size={20} color={welcomeColors.navy} />
        </TouchableOpacity>

        <Text style={styles.stepText}>Step {step} of 3</Text>

        <View style={styles.rightSpacer} />
      </View>

      <ProgressIndicator step={step} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    paddingTop: 8,
    paddingBottom: 16,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: welcomeColors.white,
    borderWidth: 1,
    borderColor: welcomeColors.lightBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: {
    fontSize: 13,
    fontWeight: '700',
    color: welcomeColors.secondaryText,
    letterSpacing: 0.3,
  },
  rightSpacer: {
    width: 40,
  },
  track: {
    height: 7,
    borderRadius: 999,
    backgroundColor: '#E2EBF2',
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: welcomeColors.teal,
  },
});
