import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface ReceiptCaptureActionsProps {
  disabled?: boolean;
  onRetakeOrReplace: () => void;
  onContinue: () => void;
}

export function ReceiptCaptureActions({
  disabled,
  onRetakeOrReplace,
  onContinue,
}: ReceiptCaptureActionsProps) {
  return (
    <View style={styles.actionsRow}>
      <TouchableOpacity
        activeOpacity={0.84}
        disabled={disabled}
        onPress={onRetakeOrReplace}
        style={[styles.secondaryBtn, disabled && { opacity: 0.5 }]}
      >
        <Ionicons name="refresh-outline" size={18} color="#172B4D" />
        <Text style={styles.secondaryText}>Retake / Replace</Text>
      </TouchableOpacity>

      <TouchableOpacity
        activeOpacity={0.86}
        disabled={disabled}
        onPress={onContinue}
        style={[styles.primaryBtn, disabled && { opacity: 0.6 }]}
      >
        <Text style={styles.primaryText}>Continue</Text>
        <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
      </TouchableOpacity>
    </View>
  );
}

interface ReceiptImagePreviewProps {
  imageUri: string;
  sourceLabel: 'Camera' | 'Photos';
  disabled?: boolean;
  onRetakeOrReplace: () => void;
  onContinue: () => void;
}

export function ReceiptImagePreview({
  imageUri,
  sourceLabel,
  disabled,
  onRetakeOrReplace,
  onContinue,
}: ReceiptImagePreviewProps) {
  return (
    <View>
      <View style={styles.previewCard}>
        <Image
          source={{ uri: imageUri }}
          style={styles.image}
          resizeMode="contain"
        />
        <View style={styles.sourcePill}>
          <Ionicons
            name={sourceLabel === 'Camera' ? 'camera' : 'images'}
            size={13}
            color="#FFFFFF"
          />
          <Text style={styles.sourceText}>{sourceLabel}</Text>
        </View>
      </View>

      <ReceiptCaptureActions
        disabled={disabled}
        onRetakeOrReplace={onRetakeOrReplace}
        onContinue={onContinue}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  previewCard: {
    height: 360,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    position: 'relative',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  sourcePill: {
    position: 'absolute',
    top: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(23, 43, 77, 0.82)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  sourceText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  secondaryBtn: {
    flex: 1,
    height: 50,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#172B4D',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secondaryText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#172B4D',
  },
  primaryBtn: {
    flex: 1,
    height: 50,
    borderRadius: 16,
    backgroundColor: '#0D9488',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
