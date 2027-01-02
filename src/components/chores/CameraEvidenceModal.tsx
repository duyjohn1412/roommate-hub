import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { createCameraCaptureSession } from '../../domain/choreRules';
import type { ChoreCaptureSession } from '../../types/domain';
import { welcomeColors } from '../welcome/welcomeTokens';

interface CameraEvidenceContentProps {
  assignmentId: string;
  actorId: string;
  choreTitle: string;
  submitting: boolean;
  submitError: string | null;
  onCancel: () => void;
  onSubmitCapture: (session: ChoreCaptureSession) => Promise<void>;
}

/**
 * Strict Camera-Only Evidence Capture View (renders inline inside ModalSheet
 * to avoid iOS nested-modal presentation issues):
 * - Requests camera permission automatically when mounted.
 * - Captures a fresh photo directly via CameraView (never Gallery / File Picker).
 * - Displays preview with Retake Photo / Submit Photo.
 */
export function CameraEvidenceContent({
  assignmentId,
  actorId,
  choreTitle,
  submitting,
  submitError,
  onCancel,
  onSubmitCapture,
}: CameraEvidenceContentProps) {
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView | null>(null);
  const [capturedSession, setCapturedSession] =
    useState<ChoreCaptureSession | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [capturing, setCapturing] = useState(false);

  useEffect(() => {
    setCapturedSession(null);
    setCameraError(null);
    setCameraReady(false);
    setCapturing(false);
    if (permission && !permission.granted && permission.canAskAgain) {
      requestPermission().catch(() => {});
    }
  }, [assignmentId, permission?.granted, permission?.canAskAgain]);

  const handleRequestPermission = async () => {
    setCameraError(null);
    const res = await requestPermission();
    if (!res.granted) {
      setCameraError(
        'Camera access is required so roommates can verify you captured a fresh photo of the completed chore.',
      );
    }
  };

  const handleOpenSettings = async () => {
    try {
      await Linking.openSettings();
    } catch {
      setCameraError(
        'Unable to open device settings automatically. Please enable Camera permission for Expo Go / Roommate Hub in Settings.',
      );
    }
  };

  const handleCapture = async () => {
    if (!cameraRef.current || capturing || submitting) return;
    setCameraError(null);
    setCapturing(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.75,
        skipProcessing: false,
      });
      if (!photo?.uri) {
        throw new Error('Camera did not return a photo. Please try again.');
      }
      const session = createCameraCaptureSession(
        assignmentId,
        actorId,
        photo.uri,
      );
      setCapturedSession(session);
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? err.message
          : 'Could not capture photo. Please ensure your camera is available.',
      );
    } finally {
      setCapturing(false);
    }
  };

  const handleRetake = () => {
    if (submitting) return;
    setCapturedSession(null);
    setCameraError(null);
    setCameraReady(false);
  };

  const handleSubmit = async () => {
    if (!capturedSession || submitting) return;
    await onSubmitCapture(capturedSession);
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerBlock}>
        <TouchableOpacity
          onPress={onCancel}
          disabled={submitting}
          style={styles.backLink}
        >
          <Ionicons name="arrow-back" size={16} color={welcomeColors.teal} />
          <Text style={styles.backLinkText}>Back to chore details</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Take a photo of your completed chore</Text>
        <Text style={styles.subtitle}>
          Only photos captured with your camera can be submitted as completion
          evidence.
        </Text>
      </View>

      <View style={styles.choreTagRow}>
        <Ionicons name="checkbox-outline" size={15} color={welcomeColors.teal} />
        <Text style={styles.choreTagText} numberOfLines={1}>
          {choreTitle}
        </Text>
      </View>

      {!permission ? (
        <View style={styles.centerCard}>
          <ActivityIndicator size="large" color={welcomeColors.teal} />
          <Text style={styles.centerText}>Checking camera permission...</Text>
        </View>
      ) : !permission.granted ? (
        <View style={styles.centerCard}>
          <View style={styles.iconCircle}>
            <Ionicons
              name="camera-outline"
              size={34}
              color={welcomeColors.navy}
            />
          </View>
          <Text style={styles.permTitle}>Camera permission required</Text>
          <Text style={styles.centerText}>
            {permission.canAskAgain
              ? 'Camera access is required to capture live completion evidence. Gallery or file uploads are disabled.'
              : 'Camera access was denied. Enable camera access for Expo Go in iPhone Settings to submit completion evidence.'}
          </Text>

          {cameraError ? (
            <Text style={styles.errorBanner}>{cameraError}</Text>
          ) : null}

          {permission.canAskAgain ? (
            <TouchableOpacity
              activeOpacity={0.86}
              onPress={handleRequestPermission}
              style={styles.primaryBtn}
            >
              <Ionicons name="camera" size={18} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>Open Camera</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              activeOpacity={0.86}
              onPress={handleOpenSettings}
              style={styles.primaryBtn}
            >
              <Ionicons name="settings-outline" size={18} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>Open Device Settings</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : capturedSession ? (
        <View style={styles.previewWrap}>
          <View style={styles.previewFrame}>
            <Image
              source={{ uri: capturedSession.photoUri }}
              style={styles.previewImage}
              resizeMode="cover"
            />
            <View style={styles.cameraVerifiedPill}>
              <Ionicons name="camera" size={13} color="#FFFFFF" />
              <Text style={styles.cameraVerifiedText}>Live Camera Capture</Text>
            </View>
          </View>

          {submitError ? (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={17} color="#B42318" />
              <Text style={styles.errorBoxText}>{submitError}</Text>
            </View>
          ) : null}

          <View style={styles.actionRow}>
            <TouchableOpacity
              activeOpacity={0.84}
              disabled={submitting}
              onPress={handleRetake}
              style={[styles.secondaryBtn, submitting && { opacity: 0.5 }]}
            >
              <Ionicons
                name="refresh-outline"
                size={18}
                color={welcomeColors.navy}
              />
              <Text style={styles.secondaryBtnText}>Retake Photo</Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.86}
              disabled={submitting}
              onPress={handleSubmit}
              style={[styles.submitBtn, submitting && { opacity: 0.7 }]}
            >
              {submitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons name="checkmark-circle" size={18} color="#FFFFFF" />
              )}
              <Text style={styles.primaryBtnText}>
                {submitting ? 'Submitting...' : 'Submit Photo'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <View style={styles.cameraContainer}>
          <View style={styles.cameraFrame}>
            <CameraView
              ref={cameraRef}
              style={styles.camera}
              facing="back"
              onCameraReady={() => setCameraReady(true)}
              onMountError={(e) => {
                setCameraError(
                  e?.message ||
                    'Camera is unavailable on this device or browser.',
                );
              }}
            />
            {cameraError ? (
              <View style={styles.cameraErrOverlay}>
                <Ionicons
                  name="alert-circle-outline"
                  size={28}
                  color="#FFFFFF"
                />
                <Text style={styles.cameraErrText}>{cameraError}</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.captureBar}>
            <TouchableOpacity
              activeOpacity={0.85}
              disabled={capturing || !cameraReady || Boolean(cameraError)}
              onPress={handleCapture}
              style={[
                styles.shutterBtn,
                (capturing || !cameraReady || Boolean(cameraError)) && {
                  opacity: 0.5,
                },
              ]}
              accessibilityLabel="Capture completion photo"
            >
              {capturing ? (
                <ActivityIndicator size="small" color={welcomeColors.navy} />
              ) : (
                <View style={styles.shutterInner} />
              )}
            </TouchableOpacity>
            <Text style={styles.shutterHint}>
              {cameraReady ? 'Tap to capture a new photo' : 'Initializing camera...'}
            </Text>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 12,
  },
  headerBlock: {
    marginBottom: 10,
  },
  backLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 10,
    alignSelf: 'flex-start',
  },
  backLinkText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: welcomeColors.teal,
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    color: welcomeColors.navy,
  },
  subtitle: {
    fontSize: 13,
    color: welcomeColors.secondaryText,
    marginTop: 4,
    lineHeight: 18,
  },
  choreTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 14,
    backgroundColor: welcomeColors.lightTeal,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  choreTagText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: welcomeColors.navy,
  },
  centerCard: {
    backgroundColor: welcomeColors.background,
    borderRadius: 20,
    padding: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: welcomeColors.lightBorder,
  },
  iconCircle: {
    width: 68,
    height: 68,
    borderRadius: 22,
    backgroundColor: welcomeColors.softBlue,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  permTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: welcomeColors.navy,
    marginBottom: 8,
  },
  centerText: {
    fontSize: 13.5,
    color: welcomeColors.secondaryText,
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 16,
  },
  errorBanner: {
    fontSize: 13,
    color: '#B42318',
    backgroundColor: '#FEECEB',
    padding: 10,
    borderRadius: 12,
    textAlign: 'center',
    marginBottom: 14,
    width: '100%',
  },
  cameraContainer: {},
  cameraFrame: {
    height: 340,
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    position: 'relative',
  },
  camera: {
    flex: 1,
  },
  cameraErrOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(23, 43, 77, 0.88)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 10,
  },
  cameraErrText: {
    color: '#FFFFFF',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  captureBar: {
    alignItems: 'center',
    paddingTop: 16,
  },
  shutterBtn: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: welcomeColors.white,
    borderWidth: 4,
    borderColor: welcomeColors.teal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: welcomeColors.navy,
  },
  shutterHint: {
    fontSize: 12.5,
    fontWeight: '600',
    color: welcomeColors.secondaryText,
    marginTop: 8,
  },
  previewWrap: {},
  previewFrame: {
    height: 340,
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    position: 'relative',
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  cameraVerifiedPill: {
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
  cameraVerifiedText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEECEB',
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
  },
  errorBoxText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#B42318',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  primaryBtn: {
    width: '100%',
    height: 50,
    borderRadius: 25,
    backgroundColor: welcomeColors.navy,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  submitBtn: {
    flex: 1,
    height: 50,
    borderRadius: 25,
    backgroundColor: welcomeColors.teal,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '700',
  },
  secondaryBtn: {
    flex: 1,
    height: 50,
    borderRadius: 25,
    backgroundColor: welcomeColors.white,
    borderWidth: 1.5,
    borderColor: welcomeColors.navy,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secondaryBtnText: {
    color: welcomeColors.navy,
    fontSize: 14.5,
    fontWeight: '700',
  },
});
