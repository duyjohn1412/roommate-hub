import React, { useEffect, useRef, useState } from 'react';
import {
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  CameraView,
  useCameraPermissions,
  type CameraType,
  type FlashMode,
} from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import {
  validateReceiptImageAsset,
  type AllowedReceiptMime,
} from '../domain/receiptValidation';
import type { RoommateRepository } from '../services/repository';
import type { ReceiptExtractionResult } from '../types/domain';
import { ScanReceiptHeader } from '../components/split/scan/ScanReceiptHeader';
import { ReceiptCameraPreview } from '../components/split/scan/ReceiptCameraPreview';
import { ReceiptImagePreview } from '../components/split/scan/ReceiptImagePreview';
import { ReceiptScanTips } from '../components/split/scan/ReceiptScanTips';
import { ReceiptProcessingState } from '../components/split/scan/ReceiptProcessingState';
import {
  ReceiptScanErrorState,
  type ReceiptScanErrorKind,
} from '../components/split/scan/ReceiptScanErrorState';

export interface SelectedReceipt {
  uri: string;
  mimeType: AllowedReceiptMime;
  sourceLabel: 'Camera' | 'Photos';
}

interface ScanReceiptScreenProps {
  roomId: string;
  repository: RoommateRepository;
  initialSelected?: SelectedReceipt | null;
  onBack: () => void;
  onSubmitReceipt?: (asset: SelectedReceipt) => void;
  onExtractionComplete: (
    result: ReceiptExtractionResult,
    localUri: string,
  ) => void;
}

export function ScanReceiptScreen({
  roomId,
  repository,
  initialSelected = null,
  onBack,
  onSubmitReceipt,
  onExtractionComplete,
}: ScanReceiptScreenProps) {
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView | null>(null);
  const submitLockRef = useRef(false);

  const [cameraReady, setCameraReady] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [cameraUnavailable, setCameraUnavailable] = useState(false);
  const [flash, setFlash] = useState<FlashMode>('off');
  const [facing, setFacing] = useState<CameraType>('back');

  const [selected, setSelected] = useState<SelectedReceipt | null>(
    initialSelected,
  );
  const [processing, setProcessing] = useState(false);
  const [errorState, setErrorState] = useState<{
    kind: ReceiptScanErrorKind;
    message?: string;
  } | null>(null);

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) {
      requestPermission().catch(() => {});
    }
  }, [permission?.granted, permission?.canAskAgain]);

  const handleRequestPermission = async () => {
    setErrorState(null);
    const res = await requestPermission();
    if (!res.granted) {
      setErrorState({
        kind: 'permission_denied',
        message: !res.canAskAgain
          ? 'Enable camera permission in device settings or choose a receipt from Photos.'
          : undefined,
      });
    }
  };

  const handleOpenSettings = async () => {
    try {
      await Linking.openSettings();
    } catch {
      setErrorState({
        kind: 'permission_denied',
        message: 'Open device settings and allow Camera for Roommate Hub.',
      });
    }
  };

  const handleCapture = async () => {
    if (!cameraRef.current || capturing || processing) return;
    setErrorState(null);
    setCapturing(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.78,
      });
      if (!photo?.uri) {
        throw new Error('Could not capture receipt photo.');
      }
      const check = validateReceiptImageAsset({
        uri: photo.uri,
        mimeType: 'image/jpeg',
      });
      if (!check.ok) {
        setErrorState({ kind: 'invalid_image', message: check.reason });
        return;
      }
      setSelected({
        uri: photo.uri,
        mimeType: check.mimeType,
        sourceLabel: 'Camera',
      });
    } catch (err) {
      setErrorState({
        kind: 'camera_unavailable',
        message:
          err instanceof Error
            ? err.message
            : 'Use Choose from Photos below to select a receipt.',
      });
    } finally {
      setCapturing(false);
    }
  };

  const handleChooseFromPhotos = async () => {
    if (processing) return;
    setErrorState(null);
    const libPerm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!libPerm.granted) {
      setErrorState({
        kind: 'invalid_image',
        message: 'Photo library access is needed to select an existing receipt.',
      });
      return;
    }

    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });

    if (picked.canceled || !picked.assets[0]) return;
    const asset = picked.assets[0];
    const check = validateReceiptImageAsset({
      uri: asset.uri,
      mimeType: asset.mimeType,
      fileSize: asset.fileSize,
    });
    if (!check.ok) {
      setErrorState({ kind: 'invalid_image', message: check.reason });
      return;
    }

    setSelected({
      uri: asset.uri,
      mimeType: check.mimeType,
      sourceLabel: 'Photos',
    });
  };

  const handleRetakeOrReplace = () => {
    if (processing) return;
    setSelected(null);
    setErrorState(null);
    setCameraReady(false);
  };

  const handleContinue = async () => {
    if (!selected || processing || submitLockRef.current) return;
    const check = validateReceiptImageAsset({
      uri: selected.uri,
      mimeType: selected.mimeType,
    });
    if (!check.ok) {
      setErrorState({ kind: 'invalid_image', message: check.reason });
      return;
    }

    if (onSubmitReceipt) {
      onSubmitReceipt({
        uri: selected.uri,
        mimeType: check.mimeType,
        sourceLabel: selected.sourceLabel,
      });
      return;
    }

    submitLockRef.current = true;
    setProcessing(true);
    setErrorState(null);

    try {
      const result = await repository.scanReceipt({
        roomId,
        photoUri: selected.uri,
        mimeType: selected.mimeType,
      });
      onExtractionComplete(result, selected.uri);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Request failed';
      const lower = msg.toLowerCase();
      if (lower.includes('upload')) {
        setErrorState({ kind: 'upload_failed', message: msg });
      } else if (lower.includes('network') || lower.includes('fetch')) {
        setErrorState({ kind: 'network_failed', message: msg });
      } else {
        setErrorState({ kind: 'extraction_failed', message: msg });
      }
    } finally {
      setProcessing(false);
      submitLockRef.current = false;
    }
  };

  const permissionDenied = Boolean(permission && !permission.granted);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.frame}>
          <ScanReceiptHeader onBack={onBack} disabled={processing} />

          <View style={styles.intro}>
            <Text style={styles.introTitle}>Capture your receipt</Text>
            <Text style={styles.introDesc}>
              Position the receipt inside the frame. Make sure all details are
              visible.
            </Text>
          </View>

          {processing ? (
            <ReceiptProcessingState />
          ) : selected ? (
            <ReceiptImagePreview
              imageUri={selected.uri}
              sourceLabel={selected.sourceLabel}
              disabled={processing}
              onRetakeOrReplace={handleRetakeOrReplace}
              onContinue={handleContinue}
            />
          ) : (
            <>
              <ReceiptCameraPreview
                cameraRef={cameraRef}
                permissionGranted={Boolean(permission?.granted)}
                cameraUnavailable={cameraUnavailable}
                ready={cameraReady}
                capturing={capturing}
                flash={flash}
                facing={facing}
                onCameraReady={() => setCameraReady(true)}
                onMountError={(msg) => {
                  setCameraUnavailable(true);
                  setErrorState({
                    kind: 'camera_unavailable',
                    message: msg,
                  });
                }}
                onRequestPermission={handleRequestPermission}
                onToggleFlash={() =>
                  setFlash((f) => (f === 'off' ? 'on' : 'off'))
                }
                onSwitchCamera={() =>
                  setFacing((f) => (f === 'back' ? 'front' : 'back'))
                }
                onCapture={handleCapture}
              />

              <TouchableOpacity
                activeOpacity={0.84}
                onPress={handleChooseFromPhotos}
                style={styles.photosBtn}
              >
                <Ionicons name="images-outline" size={18} color="#172B4D" />
                <Text style={styles.photosBtnText}>Choose from Photos</Text>
              </TouchableOpacity>
            </>
          )}

          {errorState ? (
            <ReceiptScanErrorState
              kind={errorState.kind}
              message={errorState.message}
              onRetry={
                selected &&
                (errorState.kind === 'upload_failed' ||
                  errorState.kind === 'extraction_failed' ||
                  errorState.kind === 'network_failed')
                  ? handleContinue
                  : undefined
              }
              onReplacePhoto={selected ? handleRetakeOrReplace : undefined}
              onOpenSettings={
                permissionDenied && permission && !permission.canAskAgain
                  ? handleOpenSettings
                  : undefined
              }
              onChooseFromPhotos={
                !selected &&
                (errorState.kind === 'permission_denied' ||
                  errorState.kind === 'camera_unavailable')
                  ? handleChooseFromPhotos
                  : undefined
              }
            />
          ) : null}

          <ReceiptScanTips />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#F3F6FA',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 28,
    alignItems: 'center',
  },
  frame: {
    width: '100%',
    maxWidth: 520,
  },
  intro: {
    marginBottom: 14,
  },
  introTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#172B4D',
    letterSpacing: -0.4,
  },
  introDesc: {
    fontSize: 13.5,
    color: '#64748B',
    marginTop: 4,
    lineHeight: 19,
  },
  photosBtn: {
    marginTop: 12,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  photosBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#172B4D',
  },
});
