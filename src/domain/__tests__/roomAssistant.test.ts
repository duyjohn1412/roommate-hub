import { describe, expect, it } from 'vitest';
import {
  buildDeterministicAssistantReply,
  getMyExpensesTool,
  getPendingPaymentsTool,
  getTodayChoresTool,
} from '../../lib/roomAssistant';
import type { RoomSnapshot } from '../../types/domain';

const snapshot: RoomSnapshot = {
  room: {
    id: 'r1',
    name: 'Apt 4B',
    description: null,
    ownerId: 'alex',
    defaultCurrency: 'USD',
    timezone: 'UTC',
    inviteCode: 'TEST1234',
    houseRules: [],
    createdAt: '2026-12-01T00:00:00Z',
  },
  settings: {
    roomId: 'r1',
    defaultDueHours: 48,
    reminderCooldownHours: 24,
    maxRemindersPerParticipant: 3,
    choreDueSoonHours: 6,
    defaultChoreMode: 'rotation',
  },
  members: [
    {
      id: 'm1',
      roomId: 'r1',
      userId: 'alex',
      role: 'owner',
      joinedAt: '2026-12-01T00:00:00Z',
      membershipStatus: 'active',
      personalStatus: 'available',
      profile: { id: 'alex', displayName: 'Alex', avatarUrl: null, locale: 'en-US', createdAt: '2026-12-01T00:00:00Z' },
    },
    {
      id: 'm2',
      roomId: 'r1',
      userId: 'mia',
      role: 'member',
      joinedAt: '2026-12-01T00:00:00Z',
      membershipStatus: 'active',
      personalStatus: 'studying',
      profile: { id: 'mia', displayName: 'Mia', avatarUrl: null, locale: 'en-DE', createdAt: '2026-12-01T00:00:00Z' },
    },
  ],
  chores: [],
  assignments: [
    {
      id: 'a1',
      choreId: 'c1',
      roomId: 'r1',
      assigneeId: 'mia',
      dueAt: '2027-01-03T10:00:00Z',
      status: 'assigned',
      completedAt: null,
      createdAt: '2027-01-01T10:00:00Z',
      updatedAt: '2027-01-01T10:00:00Z',
      chore: {
        id: 'c1',
        roomId: 'r1',
        title: 'Clean kitchen',
        description: null,
        assignmentMode: 'rotation',
        recurrenceRule: 'Weekly',
        checklist: [],
        completionInstructions: null,
        createdBy: 'alex',
        createdAt: '2027-01-01T10:00:00Z',
      },
    },
  ],
  expenses: [
    {
      id: 'e1',
      roomId: 'r1',
      title: 'Dish soap',
      merchant: 'Target',
      transactionDate: '2027-01-01',
      createdBy: 'alex',
      paidBy: 'alex',
      currencyCode: 'USD',
      subtotalMinor: 1000,
      taxMinor: 0,
      discountMinor: 0,
      totalMinor: 1000,
      splitMethod: 'equal',
      dueAt: '2027-01-02T00:00:00Z',
      receiptStoragePath: null,
      receiptPreviewUrl: null,
      needsReview: false,
      createdAt: '2027-01-01T00:00:00Z',
      items: [],
      participants: [
        { id: 'p1', expenseId: 'e1', userId: 'alex', shareMinor: 500, paymentStatus: 'paid', updatedAt: '2027-01-01T00:00:00Z' },
        { id: 'p2', expenseId: 'e1', userId: 'mia', shareMinor: 500, paymentStatus: 'unpaid', updatedAt: '2027-01-01T00:00:00Z' },
      ],
      confirmations: [],
    },
  ],
  notifications: [],
  activityLogs: [],
  chatMessages: [],
};

describe('roomAssistant allowlisted tools & offline replies', () => {
  it('returns accurate read-only tool outputs', () => {
    expect(getTodayChoresTool(snapshot)[0].title).toBe('Clean kitchen');
    expect(getMyExpensesTool(snapshot, 'mia')[0].amount).toBe('$5.00');
    expect(getPendingPaymentsTool(snapshot)).toHaveLength(1);
    expect(getPendingPaymentsTool(snapshot)[0].member).toBe('Mia');
  });

  it('answers chore, unpaid, and forecast questions in EN & VI', () => {
    const choreReply = buildDeterministicAssistantReply("Who's cleaning today?", snapshot, 'alex', 'en');
    expect(choreReply.usedTools).toEqual(['get_today_chores']);
    expect(choreReply.text).toContain('Clean kitchen');
    expect(choreReply.text).toContain('Mia');

    const debtReply = buildDeterministicAssistantReply('Tôi đang nợ bao nhiêu?', snapshot, 'mia', 'vi');
    expect(debtReply.usedTools).toEqual(['get_my_expenses']);
    expect(debtReply.text).toContain('$5.00');

    const unpaidReply = buildDeterministicAssistantReply("Who hasn't paid yet?", snapshot, 'alex', 'en');
    expect(unpaidReply.usedTools).toEqual(['get_pending_payments']);
    expect(unpaidReply.text).toContain('Mia');
  });
});
