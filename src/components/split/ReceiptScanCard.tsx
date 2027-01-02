import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface ReceiptScanCardProps {
  onScanReceipt: () => void;
  onAddManual: () => void;
}

export function ReceiptScanCard({
  onScanReceipt,
  onAddManual,
}: ReceiptScanCardProps) {
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Split a bill, effortlessly.</Text>
      <Text style={styles.description}>
        Scan a receipt or enter an expense to split it with your roommates.
      </Text>

      <TouchableOpacity
        activeOpacity={0.88}
        onPress={onScanReceipt}
        style={styles.scanBtn}
        accessibilityRole="button"
        accessibilityLabel="Scan a receipt"
      >
        <Ionicons name="camera" size={20} color="#0D9488" />
        <Text style={styles.scanBtnText}>Scan a receipt</Text>
      </TouchableOpacity>

      <TouchableOpacity
        activeOpacity={0.85}
        onPress={onAddManual}
        style={styles.manualBtn}
        accessibilityRole="button"
        accessibilityLabel="Add expense manually"
      >
        <Ionicons name="add" size={20} color="#FFFFFF" />
        <Text style={styles.manualBtnText}>Add expense manually</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#0D9488',
    borderRadius: 24,
    padding: 20,
    marginBottom: 18,
    shadowColor: '#0D9488',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 14,
    elevation: 4,
  },
  title: {
    fontSize: 21,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  description: {
    fontSize: 13.5,
    color: '#D5FFFA',
    marginTop: 6,
    lineHeight: 19,
    marginBottom: 16,
  },
  scanBtn: {
    height: 52,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 10,
  },
  scanBtnText: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#172B4D',
  },
  manualBtn: {
    height: 46,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(213, 255, 250, 0.45)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  manualBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
