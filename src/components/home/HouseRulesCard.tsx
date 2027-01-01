import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { welcomeColors } from '../welcome/welcomeTokens';

interface HouseRulesCardProps {
  rules: string[];
  onViewAllRules: () => void;
}

const RULE_ICONS: Array<keyof typeof Ionicons.glyphMap> = [
  'moon-outline',
  'sparkles-outline',
  'people-outline',
];

export function HouseRulesCard({ rules, onViewAllRules }: HouseRulesCardProps) {
  const preview = rules.slice(0, 3);

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.cardTitle}>House Rules</Text>
        <TouchableOpacity onPress={onViewAllRules} activeOpacity={0.75}>
          <Text style={styles.linkText}>View all house rules</Text>
        </TouchableOpacity>
      </View>

      {preview.length === 0 ? (
        <Text style={styles.emptyText}>
          No house rules have been set for this room yet.
        </Text>
      ) : (
        <View style={styles.list}>
          {preview.map((rule, idx) => (
            <View
              key={`${rule}-${idx}`}
              style={[
                styles.ruleRow,
                idx < preview.length - 1 && styles.rowDivider,
              ]}
            >
              <View style={styles.iconBox}>
                <Ionicons
                  name={RULE_ICONS[idx % RULE_ICONS.length]}
                  size={16}
                  color={welcomeColors.teal}
                />
              </View>
              <Text style={styles.ruleText}>{rule}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: welcomeColors.white,
    borderRadius: 28,
    padding: 18,
    marginBottom: 12,
    shadowColor: '#172B4D',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  cardTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    color: welcomeColors.navy,
  },
  linkText: {
    fontSize: 13,
    fontWeight: '700',
    color: welcomeColors.teal,
  },
  emptyText: {
    fontSize: 13.5,
    color: welcomeColors.secondaryText,
    paddingVertical: 8,
  },
  list: {},
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  iconBox: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: welcomeColors.lightTeal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ruleText: {
    flex: 1,
    fontSize: 13.5,
    color: welcomeColors.navy,
    lineHeight: 19,
    fontWeight: '500',
  },
});
