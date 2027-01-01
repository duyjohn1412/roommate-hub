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
  const percent = step === 1 ? 33 : step === 2 ? 66 : 100;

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
          <Ionicons name="chevron-back" size={24} color={welcomeColors.navy} />
        </TouchableOpacity>

        <Text style={styles.stepText}>STEP {step} OF 3</Text>

        <Text style={styles.percentText}>{percent}%</Text>
      </View>

      <ProgressIndicator step={step} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    paddingTop: 6,
    paddingBottom: 18,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  backBtn: {
    width: 36,
    height: 36,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  stepText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: welcomeColors.secondaryText,
    letterSpacing: 0.7,
  },
  percentText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: welcomeColors.teal,
    minWidth: 36,
    textAlign: 'right',
  },
  track: {
    height: 6,
    borderRadius: 999,
    backgroundColor: '#DCEAF5',
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: welcomeColors.teal,
  },
});
