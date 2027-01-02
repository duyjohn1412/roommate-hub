import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface SmartSplitEmptyStateProps {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
  tone?: 'neutral' | 'success';
}

export function SmartSplitEmptyState({
  icon,
  title,
  description,
  tone = 'neutral',
}: SmartSplitEmptyStateProps) {
  const isSuccess = tone === 'success';
  return (
    <View style={styles.container}>
      <View
        style={[
          styles.iconCircle,
          { backgroundColor: isSuccess ? '#DCFCE7' : '#D5FFFA' },
        ]}
      >
        <Ionicons
          name={icon}
          size={24}
          color={isSuccess ? '#15803D' : '#0D9488'}
        />
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.description}>{description}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    paddingVertical: 18,
    paddingHorizontal: 12,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  title: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#172B4D',
    textAlign: 'center',
  },
  description: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
  },
});
