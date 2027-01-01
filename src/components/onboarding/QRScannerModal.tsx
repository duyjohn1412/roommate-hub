import React, { useEffect, useState } from 'react';
import {
  Modal,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { welcomeColors } from '../welcome/welcomeTokens';
import {
  OnboardingPrimaryButton,
  OnboardingSecondaryButton,
} from './OnboardingFormControls';

interface QRScannerModalProps {
  visible: boolean;
  onClose: () => void;
  onScanned: (rawData: string) => void;
}

export function QRScannerModal({
  visible,
  onClose,
  onScanned,
}: QRScannerModalProps) {
  const [permission, requestPermission] = useCameraPermissions();
  const [scannedOnce, setScannedOnce] = useState(false);

  useEffect(() => {
    if (visible) {
      setScannedOnce(false);
    }
  }, [visible]);

  const handleBarcode = ({ data }: { data: string }) => {
    if (scannedOnce || !data) return;
    setScannedOnce(true);
    onScanned(data);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Scan QR Code</Text>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={22} color={welcomeColors.navy} />
          </TouchableOpacity>
        </View>

        {!permission ? (
          <View style={styles.centerBox}>
            <Text style={styles.infoText}>Checking camera permissions...</Text>
          </View>
        ) : !permission.granted ? (
          <View style={styles.centerBox}>
            <View style={styles.iconCircle}>
              <Ionicons
                name="camera-outline"
                size={34}
                color={welcomeColors.navy}
              />
            </View>
            <Text style={styles.permTitle}>Camera access needed</Text>
            <Text style={styles.infoText}>
              {permission.canAskAgain
                ? 'Allow camera access to scan your roommate’s invitation QR code.'
                : 'Camera permission was denied. You can enable it in device settings or enter the invitation code manually.'}
            </Text>
            {permission.canAskAgain ? (
              <OnboardingPrimaryButton
                label="Allow Camera"
                onPress={requestPermission}
                style={{ width: '100%', marginTop: 16 }}
              />
            ) : null}
            <OnboardingSecondaryButton
              label="Enter Code Manually"
              onPress={onClose}
              style={{ width: '100%', marginTop: 10 }}
            />
          </View>
        ) : (
          <View style={styles.cameraWrap}>
            <CameraView
              style={styles.camera}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={handleBarcode}
            />
            <View style={styles.overlay} pointerEvents="none">
              <View style={styles.reticle} />
              <Text style={styles.scanHint}>
                {Platform.OS === 'web'
                  ? 'Point your webcam at the ROOMMATE HUB QR code'
                  : 'Align the QR code inside the frame'}
              </Text>
            </View>
            <View style={styles.footerWrap}>
              <OnboardingSecondaryButton
                label="Enter Code Manually"
                onPress={onClose}
              />
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: welcomeColors.background,
    paddingTop: 18,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 14,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: welcomeColors.navy,
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: welcomeColors.white,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: welcomeColors.lightBorder,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 24,
    backgroundColor: welcomeColors.softBlue ?? '#DCEAF5',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  permTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: welcomeColors.navy,
    marginBottom: 8,
  },
  infoText: {
    fontSize: 14,
    color: welcomeColors.secondaryText,
    textAlign: 'center',
    lineHeight: 20,
  },
  cameraWrap: {
    flex: 1,
    position: 'relative',
  },
  camera: {
    flex: 1,
  },
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(23, 43, 77, 0.25)',
  },
  reticle: {
    width: 220,
    height: 220,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: welcomeColors.teal,
    backgroundColor: 'transparent',
  },
  scanHint: {
    marginTop: 18,
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    backgroundColor: 'rgba(23, 43, 77, 0.72)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  footerWrap: {
    padding: 20,
    backgroundColor: welcomeColors.white,
  },
});
