import type {
  Expense,
  ExpenseParticipant,
  NotificationRecord,
} from '../types/domain';

export interface ReminderSelectionInput {
  expense: Pick<Expense, 'id' | 'roomId' | 'dueAt'>;
  participants: ExpenseParticipant[];
  existingReminders: Pick<
    NotificationRecord,
    'recipientId' | 'type' | 'payload' | 'createdAt'
  >[];
  nowIso: string;
  maxRemindersPerParticipant: number;
  cooldownHours: number;
}

/**
 * Selects ONLY unpaid participants eligible for an overdue payment reminder:
 * - Expense must be past its dueAt timestamp
 * - Paid participants are ALWAYS skipped
 * - Stops at maxRemindersPerParticipant (anti-fatigue cap)
 * - Skips participants already reminded within cooldownHours (no duplicate reminders)
 */
export function selectParticipantsForPaymentReminder(
  input: ReminderSelectionInput,
): ExpenseParticipant[] {
  const {
    expense,
    participants,
    existingReminders,
    nowIso,
    maxRemindersPerParticipant,
    cooldownHours,
  } = input;

  const nowMs = Date.parse(nowIso);
  const dueMs = Date.parse(expense.dueAt);
  if (!Number.isFinite(nowMs) || !Number.isFinite(dueMs) || nowMs < dueMs) {
    return [];
  }

  const cooldownMs = Math.max(0, cooldownHours) * 60 * 60 * 1000;

  return participants.filter((participant) => {
    // Only remind unpaid participants
    if (participant.paymentStatus !== 'unpaid') {
      return false;
    }

    const priorForParticipant = existingReminders.filter(
      (n) =>
        n.type === 'payment_overdue' &&
        n.recipientId === participant.userId &&
        n.payload?.expenseId === expense.id,
    );

    if (priorForParticipant.length >= maxRemindersPerParticipant) {
      return false;
    }

    const recentlyReminded = priorForParticipant.some((n) => {
      const sentMs = Date.parse(n.createdAt);
      return Number.isFinite(sentMs) && nowMs - sentMs < cooldownMs;
    });

    return !recentlyReminded;
  });
}
