import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface SmartSplitHeaderProps {
  roomName: string;
  memberCount: number;
}

export function SmartSplitHeader({
  roomName,
  memberCount,
}: SmartSplitHeaderProps) {
  return (
    <View style={styles.container}>
      <View style={{ flex: 1, paddingRight: 12 }}>
        <Text style={styles.title}>Smart Split</Text>
        <Text style={styles.subtitle}>
          {roomName} · {memberCount} {memberCount === 1 ? 'member' : 'members'}
        </Text>
      </View>
      <View style={styles.iconBox}>
        <Ionicons name="receipt-outline" size={22} color="#0D9488" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: '#172B4D',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 13.5,
    color: '#64748B',
    marginTop: 3,
    fontWeight: '500',
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#D5FFFA',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
