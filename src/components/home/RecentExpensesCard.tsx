import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatMinorUnits } from '../../domain/currency';
import type { Expense, RoomMember } from '../../types/domain';
import { welcomeColors } from '../welcome/welcomeTokens';

interface RecentExpensesCardProps {
  expenses: Expense[];
  members: RoomMember[];
  onSeeAll: () => void;
}

export function RecentExpensesCard({
  expenses,
  members,
  onSeeAll,
}: RecentExpensesCardProps) {
  const recent = expenses.slice(0, 3);
  const memberMap = new Map(members.map((m) => [m.userId, m.profile.displayName]));

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.cardTitle}>Recent Expenses</Text>
        <TouchableOpacity onPress={onSeeAll} activeOpacity={0.75}>
          <Text style={styles.linkText}>See all</Text>
        </TouchableOpacity>
      </View>

      {recent.length === 0 ? (
        <Text style={styles.emptyText}>
          No shared expenses recorded for this room yet.
        </Text>
      ) : (
        <View>
          {recent.map((exp, idx) => {
            const payerFull = memberMap.get(exp.paidBy) ?? 'Roommate';
            const payerFirst = payerFull.split(/\s+/)[0];
            const dateLabel = exp.transactionDate
              ? exp.transactionDate
              : new Date(exp.createdAt).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                });

            return (
              <TouchableOpacity
                key={exp.id}
                activeOpacity={0.8}
                onPress={onSeeAll}
                style={[
                  styles.expRow,
                  idx < recent.length - 1 && styles.rowDivider,
                ]}
              >
                <View style={styles.iconBox}>
                  <Ionicons
                    name="receipt-outline"
                    size={18}
                    color={welcomeColors.navy}
                  />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.expTitle} numberOfLines={1}>
                    {exp.title}
                  </Text>
                  <Text style={styles.expMeta}>
                    Paid by {payerFirst} · {dateLabel}
                  </Text>
                </View>

                <View style={styles.amountCol}>
                  <Text style={styles.amountText}>
                    {formatMinorUnits(exp.totalMinor, exp.currencyCode)}
                  </Text>
                  <Text style={styles.currencyCode}>{exp.currencyCode}</Text>
                </View>
              </TouchableOpacity>
            );
          })}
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
  expRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: welcomeColors.softBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  expTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: welcomeColors.navy,
  },
  expMeta: {
    fontSize: 12,
    color: welcomeColors.secondaryText,
    marginTop: 2,
  },
  amountCol: {
    alignItems: 'flex-end',
  },
  amountText: {
    fontSize: 14.5,
    fontWeight: '800',
    color: welcomeColors.navy,
  },
  currencyCode: {
    fontSize: 10.5,
    fontWeight: '700',
    color: welcomeColors.secondaryText,
    marginTop: 1,
  },
});
