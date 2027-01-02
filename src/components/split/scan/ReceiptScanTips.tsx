import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const TIPS = [
  'Keep the entire receipt inside the frame.',
  'Avoid shadows and reflections.',
  'Make sure the text is readable.',
] as const;

export function ReceiptScanTips() {
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Tips for a better scan</Text>
      <View style={styles.list}>
        {TIPS.map((tip) => (
          <View key={tip} style={styles.row}>
            <View style={styles.checkBadge}>
              <Ionicons name="checkmark" size={12} color="#0D9488" />
            </View>
            <Text style={styles.tipText}>{tip}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    marginTop: 14,
    shadowColor: '#172B4D',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  title: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#172B4D',
    marginBottom: 10,
  },
  list: {
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  checkBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#D5FFFA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipText: {
    flex: 1,
    fontSize: 13,
    color: '#64748B',
    lineHeight: 18,
  },
});
