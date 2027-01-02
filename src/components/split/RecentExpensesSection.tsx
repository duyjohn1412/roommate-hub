import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { Expense, RoomMember } from '../../types/domain';
import { ExpenseListItem } from './ExpenseListItem';
import { SmartSplitEmptyState } from './SmartSplitEmptyState';

interface RecentExpensesSectionProps {
  expenses: Expense[];
  members: RoomMember[];
  onPressExpense: (expense: Expense) => void;
  onViewAll: () => void;
}

export function RecentExpensesSection({
  expenses,
  members,
  onPressExpense,
  onViewAll,
}: RecentExpensesSectionProps) {
  const recent = expenses.slice(0, 3);
  const memberMap = new Map(members.map((m) => [m.userId, m.profile.displayName]));

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Recent expenses</Text>
          <Text style={styles.subtitle}>Your room's shared expenses</Text>
        </View>
        {expenses.length > 0 ? (
          <TouchableOpacity onPress={onViewAll} activeOpacity={0.75}>
            <Text style={styles.viewAllText}>View all</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {recent.length === 0 ? (
        <SmartSplitEmptyState
          icon="receipt-outline"
          title="No shared expenses yet."
          description="Scan a receipt or add an expense to get started."
        />
      ) : (
        <View>
          {recent.map((exp, idx) => (
            <ExpenseListItem
              key={exp.id}
              expense={exp}
              payerName={memberMap.get(exp.paidBy) ?? 'Roommate'}
              onPress={() => onPressExpense(exp)}
              showDivider={idx < recent.length - 1}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 18,
    marginBottom: 16,
    shadowColor: '#172B4D',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: '#172B4D',
  },
  subtitle: {
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 2,
  },
  viewAllText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0D9488',
  },
});
