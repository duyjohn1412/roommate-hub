import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

export function ReceiptProcessingState() {
  return (
    <View style={styles.card}>
      <View style={styles.spinnerCircle}>
        <ActivityIndicator size="large" color="#0D9488" />
      </View>
      <Text style={styles.title}>Reading your receipt...</Text>
      <Text style={styles.description}>This may take a few seconds.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 8,
    shadowColor: '#172B4D',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
  },
  spinnerCircle: {
    width: 68,
    height: 68,
    borderRadius: 24,
    backgroundColor: '#D5FFFA',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#172B4D',
    textAlign: 'center',
  },
  description: {
    fontSize: 13.5,
    color: '#64748B',
    marginTop: 5,
    textAlign: 'center',
  },
});
