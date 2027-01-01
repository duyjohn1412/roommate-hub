import React from 'react';
import { Image, StyleSheet, View } from 'react-native';

/**
 * Exact Flat Residential Neighborhood Illustration matching the reference mockup.
 * Uses exact image aspectRatio (473 / 178) so it always spans 100% width edge-to-edge
 * with zero horizontal gap and zero roof clipping.
 */
export function NeighborhoodIllustration() {
  return (
    <View style={styles.container} pointerEvents="none">
      <Image
        source={require('../../../assets/neighborhood.png')}
        style={styles.image}
        resizeMode="stretch"
        accessibilityLabel="Residential neighborhood illustration"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: -2,
    zIndex: 1,
  },
  image: {
    width: '100%',
    height: undefined,
    aspectRatio: 473 / 178,
  },
});
