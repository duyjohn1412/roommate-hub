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
  centered?: boolean;
}

export function OnboardingTitle({
  icon,
  iconBg = welcomeColors.lightTeal,
  iconColor = welcomeColors.teal,
  title,
  subtitle,
  centered = false,
}: OnboardingTitleProps) {
  return (
    <View style={[styles.container, centered && styles.centeredContainer]}>
      <View
        style={[
          styles.iconBox,
          centered && styles.iconCircle,
          { backgroundColor: iconBg },
        ]}
      >
        <Ionicons name={icon} size={centered ? 28 : 26} color={iconColor} />
      </View>
      <Text style={[styles.title, centered && styles.centeredText]}>{title}</Text>
      <Text style={[styles.subtitle, centered && styles.centeredSubtitle]}>
        {subtitle}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 20,
  },
  centeredContainer: {
    alignItems: 'center',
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
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    marginBottom: 14,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: welcomeColors.navy,
    letterSpacing: -0.5,
  },
  centeredText: {
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14.5,
    color: welcomeColors.secondaryText,
    marginTop: 6,
    lineHeight: 21,
  },
  centeredSubtitle: {
    textAlign: 'center',
    paddingHorizontal: 12,
  },
});
