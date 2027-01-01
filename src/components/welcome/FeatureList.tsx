import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { welcomeColors } from './welcomeTokens';

interface FeatureItemProps {
  icon: keyof typeof Ionicons.glyphMap;
  iconBg: string;
  iconColor: string;
  title: string;
  description: string;
}

export function FeatureItem({
  icon,
  iconBg,
  iconColor,
  title,
  description,
}: FeatureItemProps) {
  return (
    <View style={styles.row}>
      <View style={[styles.iconBox, { backgroundColor: iconBg }]}>
        <Ionicons name={icon} size={22} color={iconColor} />
      </View>
      <View style={styles.textCol}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.description}>{description}</Text>
      </View>
    </View>
  );
}

export function FeatureList() {
  return (
    <View style={styles.list}>
      <FeatureItem
        icon="people"
        iconBg={welcomeColors.communityBg}
        iconColor={welcomeColors.communityIcon}
        title="One home, one community"
        description="Connect with your roommates."
      />
      <FeatureItem
        icon="calendar-outline"
        iconBg={welcomeColors.choresBg}
        iconColor={welcomeColors.choresIcon}
        title="Chores made simple"
        description="Share tasks and keep things organized."
      />
      <FeatureItem
        icon="wallet"
        iconBg={welcomeColors.expensesBg}
        iconColor={welcomeColors.expensesIcon}
        title="Expenses without the stress"
        description="Split bills and track payments easily."
      />
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 13,
    paddingHorizontal: 6,
    zIndex: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: welcomeColors.navy,
    letterSpacing: -0.1,
  },
  description: {
    fontSize: 13,
    color: welcomeColors.secondaryText,
    marginTop: 1,
    lineHeight: 17,
  },
});
