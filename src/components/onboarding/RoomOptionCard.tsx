import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { welcomeColors } from '../welcome/welcomeTokens';

interface RoomOptionCardProps {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
  variant: 'create' | 'join';
  selected?: boolean;
  onPress: () => void;
}

export function RoomOptionCard({
  icon,
  title,
  description,
  variant,
  selected,
  onPress,
}: RoomOptionCardProps) {
  const isCreate = variant === 'create';
  const cardBg = isCreate ? '#EAF7F5' : '#ECF3FA';
  const iconBg = isCreate ? welcomeColors.lightTeal : '#DCEAF5';
  const iconColor = isCreate ? welcomeColors.teal : welcomeColors.navy;

  return (
    <TouchableOpacity
      activeOpacity={0.86}
      onPress={onPress}
      style={[
        styles.card,
        { backgroundColor: cardBg },
        selected && styles.cardSelected,
      ]}
      accessibilityRole="button"
      accessibilityLabel={title}
    >
      <View style={[styles.iconBox, { backgroundColor: iconBg }]}>
        <Ionicons name={icon} size={28} color={iconColor} />
      </View>

      <View style={styles.textCol}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.description}>{description}</Text>
      </View>

      <View style={styles.arrowCircle}>
        <Ionicons name="arrow-forward" size={18} color={welcomeColors.navy} />
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 22,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginBottom: 16,
    borderWidth: 1.5,
    borderColor: 'transparent',
    shadowColor: '#172B4D',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },
  cardSelected: {
    borderColor: welcomeColors.teal,
  },
  iconBox: {
    width: 58,
    height: 58,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: welcomeColors.navy,
    marginBottom: 4,
  },
  description: {
    fontSize: 13.5,
    color: welcomeColors.secondaryText,
    lineHeight: 19,
  },
  arrowCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: welcomeColors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
