import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export type ReceiptScanErrorKind =
  | 'permission_denied'
  | 'camera_unavailable'
  | 'upload_failed'
  | 'extraction_failed'
  | 'invalid_image'
  | 'network_failed';

interface ReceiptScanErrorStateProps {
  kind: ReceiptScanErrorKind;
  message?: string;
  onRetry?: () => void;
  onReplacePhoto?: () => void;
  onOpenSettings?: () => void;
  onChooseFromPhotos?: () => void;
}

const DEFAULT_TITLES: Record<ReceiptScanErrorKind, string> = {
  permission_denied: 'Camera access is needed to scan a receipt.',
  camera_unavailable: 'Camera is currently unavailable.',
  upload_failed: "Couldn't upload your receipt.",
  extraction_failed: "We couldn't read this receipt.",
  invalid_image: 'Please select a valid receipt image.',
  network_failed: 'Network connection error.',
};

export function ReceiptScanErrorState({
  kind,
  message,
  onRetry,
  onReplacePhoto,
  onOpenSettings,
  onChooseFromPhotos,
}: ReceiptScanErrorStateProps) {
  const isWarning =
    kind === 'permission_denied' || kind === 'camera_unavailable';
  const accentBg = isWarning ? '#FEF3C7' : '#FEE2E2';
  const accentFg = isWarning ? '#B45309' : '#DC2626';

  return (
    <View style={[styles.card, { borderColor: accentBg }]}>
      <View style={styles.topRow}>
        <View style={[styles.iconBox, { backgroundColor: accentBg }]}>
          <Ionicons
            name={isWarning ? 'warning-outline' : 'alert-circle-outline'}
            size={20}
            color={accentFg}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{DEFAULT_TITLES[kind]}</Text>
          {message ? <Text style={styles.desc}>{message}</Text> : null}
        </View>
      </View>

      <View style={styles.actionsRow}>
        {onRetry ? (
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={onRetry}
            style={styles.primaryBtn}
          >
            <Text style={styles.primaryText}>Try again</Text>
          </TouchableOpacity>
        ) : null}

        {onReplacePhoto ? (
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={onReplacePhoto}
            style={styles.secondaryBtn}
          >
            <Text style={styles.secondaryText}>Replace photo</Text>
          </TouchableOpacity>
        ) : null}

        {onOpenSettings ? (
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={onOpenSettings}
            style={styles.primaryBtn}
          >
            <Text style={styles.primaryText}>Open Settings</Text>
          </TouchableOpacity>
        ) : null}

        {onChooseFromPhotos ? (
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={onChooseFromPhotos}
            style={styles.secondaryBtn}
          >
            <Text style={styles.secondaryText}>Choose from Photos</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1.5,
    marginTop: 12,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    color: '#172B4D',
  },
  desc: {
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 2,
    lineHeight: 17,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  primaryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: '#172B4D',
  },
  primaryText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  secondaryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: '#F3F6FA',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  secondaryText: {
    color: '#172B4D',
    fontSize: 13,
    fontWeight: '700',
  },
});
