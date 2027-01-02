import React from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { CameraView, type CameraType, type FlashMode } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';

export function ReceiptFrameGuide() {
  return (
    <View style={styles.guideLayer} pointerEvents="none">
      <View style={styles.guideFrame}>
        <View style={[styles.corner, styles.topLeft]} />
        <View style={[styles.corner, styles.topRight]} />
        <View style={[styles.corner, styles.bottomLeft]} />
        <View style={[styles.corner, styles.bottomRight]} />
      </View>
    </View>
  );
}

interface CameraControlsProps {
  ready: boolean;
  capturing: boolean;
  flash: FlashMode;
  facing: CameraType;
  onToggleFlash: () => void;
  onSwitchCamera: () => void;
  onCapture: () => void;
}

export function CameraControls({
  ready,
  capturing,
  flash,
  facing,
  onToggleFlash,
  onSwitchCamera,
  onCapture,
}: CameraControlsProps) {
  const supportsFlash = Platform.OS !== 'web' && facing === 'back';
  const supportsSwitch = Platform.OS !== 'web';

  return (
    <View style={styles.controlsRow}>
      {supportsFlash ? (
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={onToggleFlash}
          style={[styles.sideBtn, flash === 'on' && styles.sideBtnActive]}
          accessibilityLabel="Toggle flash"
        >
          <Ionicons
            name={flash === 'on' ? 'flash' : 'flash-off-outline'}
            size={20}
            color={flash === 'on' ? '#0D9488' : '#FFFFFF'}
          />
        </TouchableOpacity>
      ) : (
        <View style={styles.sideSpacer} />
      )}

      <TouchableOpacity
        activeOpacity={0.86}
        disabled={!ready || capturing}
        onPress={onCapture}
        style={[styles.shutterOuter, (!ready || capturing) && { opacity: 0.5 }]}
        accessibilityRole="button"
        accessibilityLabel="Capture receipt"
      >
        {capturing ? (
          <ActivityIndicator size="small" color="#172B4D" />
        ) : (
          <View style={styles.shutterInner} />
        )}
      </TouchableOpacity>

      {supportsSwitch ? (
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={onSwitchCamera}
          style={styles.sideBtn}
          accessibilityLabel="Switch camera"
        >
          <Ionicons name="camera-reverse-outline" size={22} color="#FFFFFF" />
        </TouchableOpacity>
      ) : (
        <View style={styles.sideSpacer} />
      )}
    </View>
  );
}

interface ReceiptCameraPreviewProps {
  cameraRef: React.RefObject<CameraView | null>;
  permissionGranted: boolean;
  cameraUnavailable: boolean;
  ready: boolean;
  capturing: boolean;
  flash: FlashMode;
  facing: CameraType;
  onCameraReady: () => void;
  onMountError: (msg?: string) => void;
  onRequestPermission: () => void;
  onToggleFlash: () => void;
  onSwitchCamera: () => void;
  onCapture: () => void;
}

export function ReceiptCameraPreview({
  cameraRef,
  permissionGranted,
  cameraUnavailable,
  ready,
  capturing,
  flash,
  facing,
  onCameraReady,
  onMountError,
  onRequestPermission,
  onToggleFlash,
  onSwitchCamera,
  onCapture,
}: ReceiptCameraPreviewProps) {
  if (!permissionGranted) {
    return (
      <View style={styles.fallbackCard}>
        <View style={styles.fallbackIcon}>
          <Ionicons name="camera-outline" size={32} color="#172B4D" />
        </View>
        <Text style={styles.fallbackTitle}>Camera access needed</Text>
        <Text style={styles.fallbackDesc}>
          Allow camera access to position and capture your receipt directly.
        </Text>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={onRequestPermission}
          style={styles.enableBtn}
        >
          <Ionicons name="camera" size={18} color="#FFFFFF" />
          <Text style={styles.enableBtnText}>Enable Camera</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (cameraUnavailable) {
    return (
      <View style={styles.fallbackCard}>
        <View style={[styles.fallbackIcon, { backgroundColor: '#FEF3C7' }]}>
          <Ionicons name="videocam-off-outline" size={30} color="#B45309" />
        </View>
        <Text style={styles.fallbackTitle}>Camera is currently unavailable</Text>
        <Text style={styles.fallbackDesc}>
          Use "Choose from Photos" below to select an existing receipt image.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.previewShell}>
      <CameraView
        ref={cameraRef}
        style={styles.camera}
        facing={facing}
        flash={flash}
        onCameraReady={onCameraReady}
        onMountError={(e) => onMountError(e?.message)}
      />
      <ReceiptFrameGuide />

      <View style={styles.controlsOverlay}>
        <CameraControls
          ready={ready}
          capturing={capturing}
          flash={flash}
          facing={facing}
          onToggleFlash={onToggleFlash}
          onSwitchCamera={onSwitchCamera}
          onCapture={onCapture}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  previewShell: {
    height: 360,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    position: 'relative',
    shadowColor: '#172B4D',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 14,
    elevation: 4,
  },
  camera: {
    flex: 1,
  },
  guideLayer: {
    position: 'absolute',
    top: 22,
    right: 26,
    bottom: 92,
    left: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guideFrame: {
    width: '100%',
    height: '100%',
    position: 'relative',
  },
  corner: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderColor: 'rgba(213, 255, 250, 0.9)',
  },
  topLeft: {
    top: 0,
    left: 0,
    borderTopWidth: 3,
    borderLeftWidth: 3,
    borderTopLeftRadius: 10,
  },
  topRight: {
    top: 0,
    right: 0,
    borderTopWidth: 3,
    borderRightWidth: 3,
    borderTopRightRadius: 10,
  },
  bottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 3,
    borderLeftWidth: 3,
    borderBottomLeftRadius: 10,
  },
  bottomRight: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 3,
    borderRightWidth: 3,
    borderBottomRightRadius: 10,
  },
  controlsOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 14,
    paddingHorizontal: 20,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sideBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(23, 43, 77, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sideBtnActive: {
    backgroundColor: '#FFFFFF',
  },
  sideSpacer: {
    width: 42,
    height: 42,
  },
  shutterOuter: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#FFFFFF',
    borderWidth: 3.5,
    borderColor: '#0D9488',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#172B4D',
  },
  fallbackCard: {
    height: 300,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackIcon: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: '#F3F6FA',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  fallbackTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#172B4D',
    textAlign: 'center',
  },
  fallbackDesc: {
    fontSize: 13.5,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 19,
  },
  enableBtn: {
    marginTop: 16,
    paddingHorizontal: 20,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#0D9488',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  enableBtnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '700',
  },
});
