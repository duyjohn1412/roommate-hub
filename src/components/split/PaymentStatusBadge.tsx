import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { Expense } from '../../types/domain';

export type ExpensePaymentState =
  | { kind: 'all_paid'; label: string }
  | { kind: 'unpaid'; unpaidCount: number; label: string }
  | { kind: 'pending'; label: string };

export function deriveExpensePaymentState(
  expense: Pick<Expense, 'participants' | 'needsReview'>,
): ExpensePaymentState {
  if (expense.needsReview || expense.participants.length === 0) {
    return { kind: 'pending', label: 'Pending' };
  }
  const unpaidCount = expense.participants.filter(
    (p) => p.paymentStatus !== 'paid',
  ).length;
  if (unpaidCount === 0) {
    return { kind: 'all_paid', label: 'All paid' };
  }
  return {
    kind: 'unpaid',
    unpaidCount,
    label: `${unpaidCount} unpaid`,
  };
}

export function PaymentStatusBadge({
  expense,
}: {
  expense: Pick<Expense, 'participants' | 'needsReview'>;
}) {
  const state = deriveExpensePaymentState(expense);
  const palette =
    state.kind === 'all_paid'
      ? { bg: '#DCFCE7', fg: '#15803D' }
      : state.kind === 'unpaid'
        ? { bg: '#FEF3C7', fg: '#B45309' }
        : { bg: '#F1F5F9', fg: '#475569' };

  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }]}>
      <Text style={[styles.text, { color: palette.fg }]}>{state.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    marginTop: 4,
    alignSelf: 'flex-end',
  },
  text: {
    fontSize: 11,
    fontWeight: '700',
  },
});
