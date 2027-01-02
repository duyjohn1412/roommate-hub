import { describe, expect, it } from 'vitest';
import {
  buildCurrencyExpenseSummaries,
  buildRecurringSpendForecast,
  computeRoommateGamification,
} from '../analyticsAndGamification';
import type { ChoreAssignment, Expense, RoomMember } from '../../types/domain';

const members: RoomMember[] = [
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
];

const sampleExpenses: Expense[] = [
  {
    id: 'e1',
    roomId: 'r1',
    title: 'Groceries',
    merchant: 'Trader Joe’s',
    transactionDate: '2026-12-20',
    createdBy: 'alex',
    paidBy: 'alex',
    currencyCode: 'USD',
    subtotalMinor: 4000,
    taxMinor: 0,
    discountMinor: 0,
    totalMinor: 4000,
    splitMethod: 'equal',
    dueAt: '2026-12-25T00:00:00Z',
    receiptStoragePath: null,
    receiptPreviewUrl: null,
    needsReview: false,
    createdAt: '2026-12-20T00:00:00Z',
    items: [],
    participants: [
      { id: 'p1', expenseId: 'e1', userId: 'alex', shareMinor: 2000, paymentStatus: 'paid', updatedAt: '2026-12-20T00:00:00Z' },
      { id: 'p2', expenseId: 'e1', userId: 'mia', shareMinor: 2000, paymentStatus: 'unpaid', updatedAt: '2026-12-20T00:00:00Z' },
    ],
    confirmations: [],
  },
  {
    id: 'e2',
    roomId: 'r1',
    title: 'Ramen',
    merchant: 'Ichiran',
    transactionDate: '2026-12-28',
    createdBy: 'mia',
    paidBy: 'mia',
    currencyCode: 'JPY',
    subtotalMinor: 3000,
    taxMinor: 0,
    discountMinor: 0,
    totalMinor: 3000,
    splitMethod: 'equal',
    dueAt: '2027-01-05T00:00:00Z',
    receiptStoragePath: null,
    receiptPreviewUrl: null,
    needsReview: false,
    createdAt: '2026-12-28T00:00:00Z',
    items: [],
    participants: [
      { id: 'p3', expenseId: 'e2', userId: 'alex', shareMinor: 1500, paymentStatus: 'paid', updatedAt: '2026-12-29T00:00:00Z' },
      { id: 'p4', expenseId: 'e2', userId: 'mia', shareMinor: 1500, paymentStatus: 'paid', updatedAt: '2026-12-28T00:00:00Z' },
    ],
    confirmations: [
      { id: 'c1', participantId: 'p3', actorId: 'mia', action: 'creator_confirmed', note: null, createdAt: '2026-12-29T00:00:00Z' },
    ],
  },
];

const assignments: ChoreAssignment[] = [
  {
    id: 'a1',
    choreId: 'ch1',
    roomId: 'r1',
    assigneeId: 'alex',
    dueAt: '2026-12-30T10:00:00Z',
    status: 'completed',
    completedAt: '2026-12-29T10:00:00Z', // on time
    createdAt: '2026-12-25T10:00:00Z',
    updatedAt: '2026-12-29T10:00:00Z',
    evidence: [
      {
        id: 'ev1',
        assignmentId: 'a1',
        uploadedBy: 'alex',
        storagePath: 'r1/a1/photo.jpg',
        previewUrl: 'https://example.com/photo.jpg',
        uploadedAt: '2026-12-29T10:00:00Z',
      },
    ],
  },
];

describe('analyticsAndGamification', () => {
  it('builds per-currency expense summaries without mixing currencies', () => {
    const summaries = buildCurrencyExpenseSummaries(sampleExpenses);
    expect(summaries).toHaveLength(2);

    const usd = summaries.find((s) => s.currencyCode === 'USD')!;
    expect(usd.totalMinor).toBe(4000);
    expect(usd.paidMinor).toBe(2000);
    expect(usd.unpaidMinor).toBe(2000);
    expect(usd.collectedPercent).toBe(50);

    const jpy = summaries.find((s) => s.currencyCode === 'JPY')!;
    expect(jpy.totalMinor).toBe(3000);
    expect(jpy.collectedPercent).toBe(100);
  });

  it('projects 30-day recurring spend per currency with integer math', () => {
    const forecasts = buildRecurringSpendForecast(
      sampleExpenses,
      2,
      '2027-01-02T00:00:00Z',
    );
    const usd = forecasts.find((f) => f.currencyCode === 'USD')!;
    expect(usd.observedDays).toBe(13);
    expect(usd.projected30DayTotalMinor).toBe(Math.round((4000 * 30) / 13));
    expect(usd.projectedPerMemberMinor).toBe(
      Math.round(usd.projected30DayTotalMinor / 2),
    );
    expect(usd.confidence).toBe('low');
  });

  it('computes deterministic gamification points and badges', () => {
    const board = computeRoommateGamification(members, assignments, sampleExpenses);
    // Alex: 1 completed (20) + 1 on-time (10) + 2 paid (30) + 1 verified (5) = 65
    expect(board[0].userId).toBe('alex');
    expect(board[0].points).toBe(65);
    expect(board[0].badges.map((b) => b.id)).toContain('room_mvp');
    expect(board[0].badges.map((b) => b.id)).toContain('sparkling_clean');
    // Mia: 1 paid (15)
    expect(board[1].userId).toBe('mia');
    expect(board[1].points).toBe(15);
  });
});
