import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { AllowedReceiptMime } from '../domain/receiptValidation';
import type { RoommateRepository } from '../services/repository';
import type { ReceiptExtractionResult } from '../types/domain';

export interface PendingReceiptAsset {
  uri: string;
  mimeType: AllowedReceiptMime;
}

interface ProcessingReceiptScreenProps {
  roomId: string;
  receipt: PendingReceiptAsset;
  repository: RoommateRepository;
  onBack: () => void;
  onExtractionComplete: (
    result: ReceiptExtractionResult,
    localUri: string,
  ) => void;
}

export function ProcessingReceiptScreen({
  roomId,
  receipt,
  repository,
  onBack,
  onExtractionComplete,
}: ProcessingReceiptScreenProps) {
  const [status, setStatus] = useState<'processing' | 'error'>('processing');
  const [trackWidth, setTrackWidth] = useState(220);

  const inFlightRef = useRef(false);
  const cancelledRef = useRef(false);

  const scanLineAnim = useRef(new Animated.Value(0)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    cancelledRef.current = false;
    return () => {
      cancelledRef.current = true;
    };
  }, []);

  useEffect(() => {
    if (status !== 'processing') {
      scanLineAnim.stopAnimation();
      progressAnim.stopAnimation();
      return;
    }

    scanLineAnim.setValue(0);
    const scanLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(scanLineAnim, {
          toValue: 1,
          duration: 1200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(scanLineAnim, {
          toValue: 0,
          duration: 1200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );

    progressAnim.setValue(0);
    const progressLoop = Animated.loop(
      Animated.timing(progressAnim, {
        toValue: 1,
        duration: 1300,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
    );

    scanLoop.start();
    progressLoop.start();

    return () => {
      scanLoop.stop();
      progressLoop.stop();
    };
  }, [status, scanLineAnim, progressAnim]);

  const runExtraction = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setStatus('processing');

    try {
      const result = await repository.scanReceipt({
        roomId,
        photoUri: receipt.uri,
        mimeType: receipt.mimeType,
      });
      if (cancelledRef.current) return;
      onExtractionComplete(result, receipt.uri);
    } catch {
      if (cancelledRef.current) return;
      setStatus('error');
    } finally {
      inFlightRef.current = false;
    }
  }, [roomId, receipt.uri, receipt.mimeType, repository, onExtractionComplete]);

  useEffect(() => {
    runExtraction();
  }, [runExtraction]);

  const scanTranslateY = scanLineAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-22, 22],
  });

  const barWidth = Math.max(64, Math.round(trackWidth * 0.36));
  const barTranslateX = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-barWidth, trackWidth],
  });

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.container}>
        <View style={styles.frame}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerTopRow}>
              <TouchableOpacity
                onPress={onBack}
                activeOpacity={0.75}
                style={styles.backBtn}
                accessibilityRole="button"
                accessibilityLabel="Back to Scan receipt"
              >
                <Ionicons name="chevron-back" size={22} color="#172B4D" />
              </TouchableOpacity>

              <Text style={styles.headerTitle}>Processing receipt</Text>

              <View style={styles.stepPill}>
                <Text style={styles.stepText}>Step 2 of 3</Text>
              </View>
            </View>

            {/* 3-step progress indicator: Step 1 Completed, Step 2 Active, Step 3 Inactive */}
            <View
              style={styles.stepsTrack}
              accessibilityRole="progressbar"
              accessibilityLabel="Step 2 of 3"
            >
              <View style={[styles.stepSegment, styles.stepActive]} />
              <View style={[styles.stepSegment, styles.stepActive]} />
              <View style={[styles.stepSegment, styles.stepInactive]} />
            </View>
          </View>

          {/* Main vertically centered content */}
          <View style={styles.centerContent}>
            <View style={styles.iconBox}>
              <Ionicons name="receipt-outline" size={40} color="#0D9488" />
              {status === 'processing' ? (
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.scanBeam,
                    { transform: [{ translateY: scanTranslateY }] },
                  ]}
                />
              ) : null}
            </View>

            <Text style={styles.title}>AI is reading your receipt</Text>
            <Text style={styles.subtitle}>
              Please wait while we extract the details.
            </Text>

            {status === 'processing' ? (
              <View style={styles.progressSection}>
                <Text style={styles.processingLabel}>Processing...</Text>

                <View
                  style={styles.progressTrack}
                  onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
                  accessibilityRole="progressbar"
                >
                  <Animated.View
                    style={[
                      styles.progressThumb,
                      {
                        width: barWidth,
                        transform: [{ translateX: barTranslateX }],
                      },
                    ]}
                  />
                </View>

                <Text style={styles.helperText}>
                  This usually takes a few seconds.
                </Text>
              </View>
            ) : (
              <View style={styles.errorCard}>
                <Text style={styles.errorText}>
                  Couldn&apos;t read your receipt.
                </Text>
                <TouchableOpacity
                  onPress={runExtraction}
                  activeOpacity={0.85}
                  style={styles.retryBtn}
                  accessibilityRole="button"
                >
                  <Text style={styles.retryBtnText}>Try again</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* Security Note */}
          <View style={styles.securityCard}>
            <Ionicons
              name="shield-checkmark-outline"
              size={18}
              color="#0D9488"
            />
            <Text style={styles.securityText}>
              Your receipt is being processed securely.
            </Text>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#F3F6FA',
  },
  container: {
    flex: 1,
    paddingHorizontal: 16,
    paddingBottom: 20,
    alignItems: 'center',
  },
  frame: {
    flex: 1,
    width: '100%',
    maxWidth: 520,
    justifyContent: 'space-between',
  },
  header: {
    paddingTop: 6,
    paddingBottom: 8,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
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
  headerTitle: {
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
  stepsTrack: {
    flexDirection: 'row',
    gap: 6,
  },
  stepSegment: {
    flex: 1,
    height: 5,
    borderRadius: 999,
  },
  stepActive: {
    backgroundColor: '#0D9488',
  },
  stepInactive: {
    backgroundColor: '#E2E8F0',
  },
  centerContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  iconBox: {
    width: 88,
    height: 88,
    borderRadius: 24,
    backgroundColor: '#D5FFFA',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: 22,
    shadowColor: '#172B4D',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
  },
  scanBeam: {
    position: 'absolute',
    left: 12,
    right: 12,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#0D9488',
    opacity: 0.75,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: '#172B4D',
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
  },
  progressSection: {
    width: '100%',
    maxWidth: 260,
    alignItems: 'center',
    marginTop: 28,
  },
  processingLabel: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#172B4D',
    marginBottom: 10,
  },
  progressTrack: {
    width: '100%',
    height: 5,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  progressThumb: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#0D9488',
  },
  helperText: {
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 10,
    textAlign: 'center',
  },
  errorCard: {
    marginTop: 24,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 22,
    paddingVertical: 18,
    alignItems: 'center',
    width: '100%',
    maxWidth: 280,
    shadowColor: '#172B4D',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  errorText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#172B4D',
    textAlign: 'center',
    marginBottom: 14,
  },
  retryBtn: {
    backgroundColor: '#0D9488',
    borderRadius: 12,
    paddingHorizontal: 22,
    paddingVertical: 11,
  },
  retryBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  securityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    shadowColor: '#172B4D',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  securityText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#64748B',
  },
});
