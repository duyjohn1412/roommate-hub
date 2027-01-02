import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface ScanReceiptHeaderProps {
  onBack: () => void;
  disabled?: boolean;
}

export function ScanReceiptHeader({ onBack, disabled }: ScanReceiptHeaderProps) {
  return (
    <View style={styles.wrapper}>
      <View style={styles.topRow}>
        <TouchableOpacity
          onPress={onBack}
          disabled={disabled}
          activeOpacity={0.75}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Back to Smart Split"
        >
          <Ionicons name="chevron-back" size={22} color="#172B4D" />
        </TouchableOpacity>

        <Text style={styles.title}>Scan receipt</Text>

        <View style={styles.stepPill}>
          <Text style={styles.stepText}>Step 1 of 3</Text>
        </View>
      </View>

      <View style={styles.progressTrack} accessibilityRole="progressbar">
        <View style={styles.progressFill} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    paddingTop: 6,
    paddingBottom: 14,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: '#172B4D',
  },
  stepPill: {
    backgroundColor: '#D5FFFA',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  stepText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0D9488',
  },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  progressFill: {
    width: '33%',
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#0D9488',
  },
});
