import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatMinorUnits } from '../../domain/currency';
import type { Expense } from '../../types/domain';
import { PaymentStatusBadge } from './PaymentStatusBadge';

interface ExpenseListItemProps {
  expense: Expense;
  payerName: string;
  onPress: () => void;
  showDivider?: boolean;
}

function pickCategoryIcon(title: string): keyof typeof Ionicons.glyphMap {
  const lower = title.toLowerCase();
  if (/(grocer|market|food|ramen|dinner|lunch|coffee|snack)/.test(lower)) {
    return 'cart-outline';
  }
  if (/(electric|power|wifi|internet|gas|utility|utilities)/.test(lower)) {
    return 'flash-outline';
  }
  if (/(water|clean|soap|bath|laundry|trash|supplies)/.test(lower)) {
    return 'water-outline';
  }
  return 'receipt-outline';
}

function formatExpenseDate(expense: Expense): string {
  const raw = expense.transactionDate || expense.createdAt;
  const parsed = Date.parse(raw);
  if (!Number.isFinite(parsed)) return '';
  return new Date(parsed).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function ExpenseListItem({
  expense,
  payerName,
  onPress,
  showDivider = false,
}: ExpenseListItemProps) {
  const payerFirst = payerName.trim().split(/\s+/)[0] || 'Roommate';
  const dateLabel = formatExpenseDate(expense);

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={onPress}
      style={[styles.row, showDivider && styles.divider]}
    >
      <View style={styles.iconBox}>
        <Ionicons
          name={pickCategoryIcon(expense.title)}
          size={20}
          color="#172B4D"
        />
      </View>

      <View style={styles.middle}>
        <Text style={styles.title} numberOfLines={1}>
          {expense.title}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          Paid by {payerFirst}
          {dateLabel ? ` · ${dateLabel}` : ''}
        </Text>
      </View>

      <View style={styles.right}>
        <Text style={styles.amount}>
          {formatMinorUnits(expense.totalMinor, expense.currencyCode)}
        </Text>
        <PaymentStatusBadge expense={expense} />
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 12,
  },
  divider: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: '#F3F6FA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  middle: {
    flex: 1,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: '#172B4D',
  },
  meta: {
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 2,
  },
  right: {
    alignItems: 'flex-end',
  },
  amount: {
    fontSize: 15,
    fontWeight: '800',
    color: '#172B4D',
  },
});
