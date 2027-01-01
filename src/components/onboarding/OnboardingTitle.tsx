import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { welcomeColors } from '../welcome/welcomeTokens';

interface OnboardingTitleProps {
  icon: keyof typeof Ionicons.glyphMap;
  iconBg?: string;
  iconColor?: string;
  title: string;
  subtitle: string;
}

export function OnboardingTitle({
  icon,
  iconBg = welcomeColors.lightTeal,
  iconColor = welcomeColors.teal,
  title,
  subtitle,
}: OnboardingTitleProps) {
  return (
    <View style={styles.container}>
      <View style={[styles.iconBox, { backgroundColor: iconBg }]}>
        <Ionicons name={icon} size={26} color={iconColor} />
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.subtitle}>{subtitle}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 22,
  },
  iconBox: {
    width: 54,
    height: 54,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: welcomeColors.navy,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 14.5,
    color: welcomeColors.secondaryText,
    marginTop: 6,
    lineHeight: 21,
  },
});
