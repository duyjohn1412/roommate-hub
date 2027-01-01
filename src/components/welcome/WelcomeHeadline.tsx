import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { welcomeColors } from './welcomeTokens';

export function WelcomeHeadline() {
  return (
    <View style={styles.container}>
      <Text style={styles.headline}>
        Better living{'\n'}starts together.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    marginBottom: 16,
  },
  headline: {
    fontSize: 30,
    lineHeight: 35,
    fontWeight: '800',
    color: welcomeColors.navy,
    textAlign: 'center',
    letterSpacing: -0.6,
  },
});
