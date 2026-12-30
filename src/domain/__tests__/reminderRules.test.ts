import { describe, expect, it } from 'vitest';
import { selectParticipantsForPaymentReminder } from '../reminderRules';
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
