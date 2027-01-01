import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import QRCode from 'qrcode';
import Svg, { Path, Rect } from 'react-native-svg';
import { welcomeColors } from '../welcome/welcomeTokens';

interface QRCodeCardProps {
  value: string;
  size?: number;
}

/**
 * Generates an actual, scannable QR code matrix with high contrast,
 * white background, and a 4-module quiet zone.
 */
export function QRCodeCard({ value, size = 188 }: QRCodeCardProps) {
  const { pathData, totalModules } = useMemo(() => {
    const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
    const count = qr.modules.size;
    const quiet = 4;
    const total = count + quiet * 2;
    let d = '';
    for (let r = 0; r < count; r += 1) {
      for (let c = 0; c < count; c += 1) {
        if (qr.modules.get(r, c)) {
          const x = c + quiet;
          const y = r + quiet;
          d += `M${x},${y}h1v1h-1z`;
        }
      }
    }
    return { pathData: d, totalModules: total };
  }, [value]);

  return (
    <View style={styles.card}>
      <Svg
        width={size}
        height={size}
        viewBox={`0 0 ${totalModules} ${totalModules}`}
        accessibilityLabel={`QR code for ${value}`}
      >
        <Rect
          x={0}
          y={0}
          width={totalModules}
          height={totalModules}
          fill="#FFFFFF"
        />
        <Path d={pathData} fill={welcomeColors.navy} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    padding: 14,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: welcomeColors.lightBorder,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    shadowColor: '#172B4D',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
  },
});
