import { describe, expect, it } from 'vitest';
import {
  selectChoresDueSoon,
  selectParticipantsForPaymentReminder,
} from '../reminderRules';
import type { ExpenseParticipant } from '../../types/domain';

const baseParticipants: ExpenseParticipant[] = [
  {
    id: 'p1',
    expenseId: 'exp-1',
    userId: 'alex',
    shareMinor: 1500,
    paymentStatus: 'paid',
    updatedAt: '2026-12-28T09:00:00Z',
  },
  {
    id: 'p2',
    expenseId: 'exp-1',
    userId: 'mia',
    shareMinor: 1500,
    paymentStatus: 'unpaid',
    updatedAt: '2026-12-27T09:00:00Z',
  },
  {
    id: 'p3',
    expenseId: 'exp-1',
    userId: 'an',
    shareMinor: 1500,
    paymentStatus: 'unpaid',
    updatedAt: '2026-12-27T09:00:00Z',
  },
];

describe('selectParticipantsForPaymentReminder', () => {
  it('returns empty before dueAt', () => {
    const targets = selectParticipantsForPaymentReminder({
      expense: { id: 'exp-1', roomId: 'room-1', dueAt: '2026-12-31T12:00:00Z' },
      participants: baseParticipants,
      existingReminders: [],
      nowIso: '2026-12-30T12:00:00Z',
      maxRemindersPerParticipant: 3,
      cooldownHours: 24,
    });
    expect(targets).toHaveLength(0);
  });

  it('skips paid participants and avoids duplicate reminders within cooldown', () => {
    const targets = selectParticipantsForPaymentReminder({
      expense: { id: 'exp-1', roomId: 'room-1', dueAt: '2026-12-29T12:00:00Z' },
      participants: baseParticipants,
      existingReminders: [
        {
          recipientId: 'mia',
          type: 'payment_overdue',
          payload: { expenseId: 'exp-1' },
          createdAt: '2026-12-30T10:00:00Z', // 2h ago -> inside 24h cooldown
        },
      ],
      nowIso: '2026-12-30T12:00:00Z',
      maxRemindersPerParticipant: 3,
      cooldownHours: 24,
    });

    expect(targets.map((p) => p.userId)).toEqual(['an']);
  });

  it('enforces maxRemindersPerParticipant cap to prevent notification fatigue', () => {
    const targets = selectParticipantsForPaymentReminder({
      expense: { id: 'exp-1', roomId: 'room-1', dueAt: '2026-12-20T12:00:00Z' },
      participants: baseParticipants,
      existingReminders: [
        {
          recipientId: 'mia',
          type: 'payment_overdue',
          payload: { expenseId: 'exp-1' },
          createdAt: '2026-12-21T12:00:00Z',
        },
        {
          recipientId: 'mia',
          type: 'payment_overdue',
          payload: { expenseId: 'exp-1' },
          createdAt: '2026-12-23T12:00:00Z',
        },
      ],
      nowIso: '2026-12-30T12:00:00Z',
      maxRemindersPerParticipant: 2,
      cooldownHours: 24,
    });

    expect(targets.map((p) => p.userId)).toEqual(['an']);
  });
});

describe('selectChoresDueSoon (P1)', () => {
  it('selects only incomplete chores within window and avoids duplicate alerts', () => {
    const nowIso = '2027-01-01T12:00:00Z';
    const due = selectChoresDueSoon({
      assignments: [
        { id: 'a1', assigneeId: 'kenji', status: 'assigned', dueAt: '2027-01-01T16:00:00Z' }, // +4h -> include
        { id: 'a2', assigneeId: 'mia', status: 'assigned', dueAt: '2027-01-01T15:00:00Z' }, // +3h -> already alerted
        { id: 'a3', assigneeId: 'alex', status: 'completed', dueAt: '2027-01-01T14:00:00Z' }, // completed -> skip
        { id: 'a4', assigneeId: 'an', status: 'assigned', dueAt: '2027-01-02T12:00:00Z' }, // +24h -> outside 6h window
        { id: 'a5', assigneeId: 'mia', status: 'overdue', dueAt: '2027-01-01T10:00:00Z' }, // overdue -> skip
      ],
      existingNotifications: [
        {
          recipientId: 'mia',
          type: 'chore_due_soon',
          payload: { assignmentId: 'a2' },
        },
      ],
      nowIso,
      dueSoonHours: 6,
    });

    expect(due.map((a) => a.id)).toEqual(['a1']);
  });
});
