import React from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { welcomeColors } from '../welcome/welcomeTokens';

interface InvitationCodeInputProps {
  value: string;
  onChangeText: (text: string) => void;
  error?: string | null;
}

export function InvitationCodeInput({
  value,
  onChangeText,
  error,
}: InvitationCodeInputProps) {
  return (
    <View style={styles.group}>
      <Text style={styles.label}>Invitation link or code</Text>
      <View style={[styles.inputRow, error ? styles.inputRowError : null]}>
        <Ionicons
          name="link-outline"
          size={19}
          color={welcomeColors.secondaryText}
        />
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder="Paste your invitation link or enter code"
          placeholderTextColor="#94A3B8"
          autoCapitalize="characters"
          autoCorrect={false}
          style={styles.input}
        />
        {value.length > 0 ? (
          <TouchableOpacity onPress={() => onChangeText('')}>
            <Ionicons
              name="close-circle"
              size={18}
              color={welcomeColors.secondaryText}
            />
          </TouchableOpacity>
        ) : null}
      </View>
      {error ? (
        <Text style={styles.errorText}>{error}</Text>
      ) : (
        <Text style={styles.hintText}>
          Example: AB12CD or roommatehub.app/join/AB12CD
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    marginBottom: 16,
  },
  label: {
    fontSize: 13.5,
    fontWeight: '700',
    color: welcomeColors.navy,
    marginBottom: 7,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: welcomeColors.white,
    borderWidth: 1.5,
    borderColor: welcomeColors.lightBorder,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  inputRowError: {
    borderColor: '#DC2626',
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: welcomeColors.navy,
    fontWeight: '600',
  },
  errorText: {
    fontSize: 12.5,
    color: '#DC2626',
    fontWeight: '600',
    marginTop: 5,
  },
  hintText: {
    fontSize: 12,
    color: welcomeColors.secondaryText,
    marginTop: 5,
  },
});
