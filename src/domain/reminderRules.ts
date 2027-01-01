import type {
  ChoreAssignment,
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

export interface ChoreDueSoonInput {
  assignments: Pick<ChoreAssignment, 'id' | 'assigneeId' | 'status' | 'dueAt'>[];
  existingNotifications: Pick<
    NotificationRecord,
    'recipientId' | 'type' | 'payload'
  >[];
  nowIso: string;
  dueSoonHours: number;
}

/**
 * P1 — Selects incomplete chore assignments due within `dueSoonHours` that have not
 * already triggered a `chore_due_soon` notification for their assignee.
 */
export function selectChoresDueSoon(
  input: ChoreDueSoonInput,
): Pick<ChoreAssignment, 'id' | 'assigneeId' | 'status' | 'dueAt'>[] {
  const { assignments, existingNotifications, nowIso, dueSoonHours } = input;
  const nowMs = Date.parse(nowIso);
  const windowMs = Math.max(1, dueSoonHours) * 60 * 60 * 1000;
  if (!Number.isFinite(nowMs)) {
    return [];
  }

  return assignments.filter((assignment) => {
    if (assignment.status === 'completed' || assignment.status === 'overdue') {
      return false;
    }
    const dueMs = Date.parse(assignment.dueAt);
    if (!Number.isFinite(dueMs)) {
      return false;
    }
    const remainingMs = dueMs - nowMs;
    if (remainingMs <= 0 || remainingMs > windowMs) {
      return false;
    }

    const alreadyAlerted = existingNotifications.some(
      (n) =>
        n.type === 'chore_due_soon' &&
        n.recipientId === assignment.assigneeId &&
        n.payload?.assignmentId === assignment.id,
    );

    return !alreadyAlerted;
  });
}
