import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { welcomeColors } from './welcomeTokens';

export function BrandHeader() {
  return (
    <View style={styles.container}>
      <Image
        source={require('../../../assets/logo.png')}
        style={styles.logo}
        resizeMode="contain"
        accessibilityLabel="Roommate Hub logo"
      />
      <Text style={styles.brandName}>ROOMMATE HUB</Text>
      <Text style={styles.tagline}>LIVE TOGETHER. SHARE BETTER.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    marginBottom: 14,
  },
  logo: {
    width: 66,
    height: 66,
    marginBottom: 6,
  },
  brandName: {
    fontSize: 18,
    fontWeight: '800',
    color: welcomeColors.navy,
    letterSpacing: 0.9,
    textAlign: 'center',
  },
  tagline: {
    fontSize: 10,
    fontWeight: '700',
    color: welcomeColors.teal,
    letterSpacing: 1.2,
    marginTop: 2,
    textAlign: 'center',
  },
});
