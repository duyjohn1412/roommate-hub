import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Expense } from '../../types/domain';
import { SmartSplitEmptyState } from './SmartSplitEmptyState';

interface PaymentRemindersCardProps {
  expenses: Expense[];
  sendingReminders: boolean;
  onViewUnpaid: () => void;
  onSendReminders: () => void;
}

export function PaymentRemindersCard({
  expenses,
  sendingReminders,
  onViewUnpaid,
  onSendReminders,
}: PaymentRemindersCardProps) {
  let unpaidExpensesCount = 0;
  let unpaidSharesCount = 0;

  for (const exp of expenses) {
    const unpaidInExp = exp.participants.filter(
      (p) => p.paymentStatus !== 'paid',
    ).length;
    if (unpaidInExp > 0) {
      unpaidExpensesCount += 1;
      unpaidSharesCount += unpaidInExp;
    }
  }

  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>Payment reminders</Text>

      {unpaidExpensesCount === 0 ? (
        <SmartSplitEmptyState
          icon="checkmark-circle"
          tone="success"
          title="Everyone is up to date!"
          description="All shared expenses have been marked as paid."
        />
      ) : (
        <View style={styles.body}>
          <View style={styles.row}>
            <View style={styles.amberIconBox}>
              <Ionicons name="time-outline" size={20} color="#B45309" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.heading}>Awaiting payment</Text>
              <Text style={styles.desc}>
                Some roommates still haven't marked their shares as paid.
              </Text>
            </View>
          </View>

          <View style={styles.countPill}>
            <Text style={styles.countText}>
              {unpaidSharesCount} unpaid {unpaidSharesCount === 1 ? 'share' : 'shares'}{' '}
              across {unpaidExpensesCount}{' '}
              {unpaidExpensesCount === 1 ? 'expense' : 'expenses'}
            </Text>
          </View>

          <View style={styles.actionsRow}>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={onViewUnpaid}
              style={styles.primaryAction}
            >
              <Text style={styles.primaryActionText}>View unpaid expenses</Text>
              <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.85}
              disabled={sendingReminders}
              onPress={onSendReminders}
              style={[
                styles.remindBtn,
                sendingReminders && { opacity: 0.6 },
              ]}
              accessibilityLabel="Send overdue payment reminders"
            >
              {sendingReminders ? (
                <ActivityIndicator size="small" color="#0D9488" />
              ) : (
                <Ionicons name="notifications-outline" size={18} color="#0D9488" />
              )}
            </TouchableOpacity>
          </View>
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
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#172B4D',
    marginBottom: 10,
  },
  body: {},
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  amberIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: {
    fontSize: 15,
    fontWeight: '700',
    color: '#172B4D',
  },
  desc: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 2,
    lineHeight: 18,
  },
  countPill: {
    marginTop: 12,
    backgroundColor: '#FEF3C7',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  countText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#92400E',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  primaryAction: {
    flex: 1,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#172B4D',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryActionText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  remindBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#D5FFFA',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
