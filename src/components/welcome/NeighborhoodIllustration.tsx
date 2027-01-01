import React from 'react';
import { Image, StyleSheet, View } from 'react-native';

/**
 * Exact Flat Residential Neighborhood Illustration matching the reference mockup.
 */
export function NeighborhoodIllustration() {
  return (
    <View style={styles.container} pointerEvents="none">
      <Image
        source={require('../../../assets/neighborhood.png')}
        style={styles.image}
        resizeMode="contain"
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
    height: 152,
    zIndex: 1,
    justifyContent: 'flex-end',
  },
  image: {
    width: '100%',
    height: '100%',
  },
});
