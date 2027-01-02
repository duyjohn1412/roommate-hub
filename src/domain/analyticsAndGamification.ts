import type { ChoreAssignment, Expense, RoomMember } from '../types/domain';

export interface MemberCurrencySummary {
  userId: string;
  shareMinor: number;
  paidMinor: number;
}

export interface CurrencyExpenseSummary {
  currencyCode: string;
  expenseCount: number;
  totalMinor: number;
  paidMinor: number;
  unpaidMinor: number;
  collectedPercent: number;
  perMember: MemberCurrencySummary[];
}

export interface CurrencySpendForecast {
  currencyCode: string;
  observedDays: number;
  expenseCount: number;
  dailyAverageMinor: number;
  projected30DayTotalMinor: number;
  projectedPerMemberMinor: number;
  confidence: 'low' | 'medium' | 'high';
  topCategories: Array<{ label: string; totalMinor: number; count: number }>;
}

export interface GamificationBadge {
  id: 'sparkling_clean' | 'on_time_payer' | 'photo_verified' | 'room_mvp';
  label: string;
}

export interface RoommateLeaderboardEntry {
  userId: string;
  displayName: string;
  originLabel?: string;
  points: number;
  completedChores: number;
  onTimeChores: number;
  paidShares: number;
  verifiedShares: number;
  badges: GamificationBadge[];
}

/**
 * Groups expenses strictly by ISO 4217 currency code (never mixing currencies without FX).
 */
export function buildCurrencyExpenseSummaries(
  expenses: Expense[],
): CurrencyExpenseSummary[] {
  const map = new Map<
    string,
    {
      currencyCode: string;
      expenseCount: number;
      totalMinor: number;
      paidMinor: number;
      unpaidMinor: number;
      perMember: Map<string, MemberCurrencySummary>;
    }
  >();

  for (const exp of expenses) {
    let bucket = map.get(exp.currencyCode);
    if (!bucket) {
      bucket = {
        currencyCode: exp.currencyCode,
        expenseCount: 0,
        totalMinor: 0,
        paidMinor: 0,
        unpaidMinor: 0,
        perMember: new Map(),
      };
      map.set(exp.currencyCode, bucket);
    }

    bucket.expenseCount += 1;
    bucket.totalMinor += exp.totalMinor;

    for (const part of exp.participants) {
      if (part.paymentStatus === 'paid') {
        bucket.paidMinor += part.shareMinor;
      } else {
        bucket.unpaidMinor += part.shareMinor;
      }

      const row = bucket.perMember.get(part.userId) ?? {
        userId: part.userId,
        shareMinor: 0,
        paidMinor: 0,
      };
      row.shareMinor += part.shareMinor;
      if (part.paymentStatus === 'paid') {
        row.paidMinor += part.shareMinor;
      }
      bucket.perMember.set(part.userId, row);
    }
  }

  return [...map.values()].map((b) => ({
    currencyCode: b.currencyCode,
    expenseCount: b.expenseCount,
    totalMinor: b.totalMinor,
    paidMinor: b.paidMinor,
    unpaidMinor: b.unpaidMinor,
    collectedPercent:
      b.totalMinor > 0 ? Math.round((b.paidMinor / b.totalMinor) * 100) : 0,
    perMember: [...b.perMember.values()].sort((a, bRow) => bRow.shareMinor - a.shareMinor),
  }));
}

/**
 * P2 — Deterministic 30-day recurring spend forecast per ISO 4217 currency.
 * Uses integer minor-unit arithmetic and clamps observed span to [7, 90] days.
 */
export function buildRecurringSpendForecast(
  expenses: Expense[],
  memberCount: number,
  nowIso: string = new Date().toISOString(),
): CurrencySpendForecast[] {
  const safeMembers = Math.max(1, memberCount);
  const nowMs = Date.parse(nowIso);
  const grouped = new Map<string, Expense[]>();

  for (const exp of expenses) {
    const list = grouped.get(exp.currencyCode) ?? [];
    list.push(exp);
    grouped.set(exp.currencyCode, list);
  }

  const results: CurrencySpendForecast[] = [];
  for (const [currencyCode, list] of grouped.entries()) {
    const timestamps = list
      .map((e) => Date.parse(e.createdAt))
      .filter((ms) => Number.isFinite(ms));
    const oldestMs = timestamps.length > 0 ? Math.min(...timestamps) : nowMs;
    const rawSpanDays = Math.ceil((nowMs - oldestMs) / (24 * 60 * 60 * 1000));
    const observedDays = Math.max(7, Math.min(90, rawSpanDays || 7));

    const totalMinor = list.reduce((sum, e) => sum + e.totalMinor, 0);
    const dailyAverageMinor = Math.round(totalMinor / observedDays);
    const projected30DayTotalMinor = Math.round((totalMinor * 30) / observedDays);
    const projectedPerMemberMinor = Math.round(projected30DayTotalMinor / safeMembers);

    const labelMap = new Map<string, { totalMinor: number; count: number }>();
    for (const exp of list) {
      const key = (exp.merchant || exp.title || 'Shared expense').trim();
      const prev = labelMap.get(key) ?? { totalMinor: 0, count: 0 };
      prev.totalMinor += exp.totalMinor;
      prev.count += 1;
      labelMap.set(key, prev);
    }

    const topCategories = [...labelMap.entries()]
      .map(([label, stats]) => ({ label, ...stats }))
      .sort((a, b) => b.totalMinor - a.totalMinor)
      .slice(0, 3);

    const confidence: CurrencySpendForecast['confidence'] =
      list.length >= 5 ? 'high' : list.length >= 2 ? 'medium' : 'low';

    results.push({
      currencyCode,
      observedDays,
      expenseCount: list.length,
      dailyAverageMinor,
      projected30DayTotalMinor,
      projectedPerMemberMinor,
      confidence,
      topCategories,
    });
  }

  return results.sort((a, b) => b.expenseCount - a.expenseCount);
}

/**
 * P2 — Positive roommate reputation leaderboard:
 * - +20 pts per completed chore with photo evidence
 * - +10 pts bonus when completed on or before dueAt
 * - +15 pts per paid expense share
 * - +5 pts bonus per payer-verified (`creator_confirmed`) share
 */
export function computeRoommateGamification(
  members: RoomMember[],
  assignments: ChoreAssignment[],
  expenses: Expense[],
): RoommateLeaderboardEntry[] {
  const entries = members.map<RoommateLeaderboardEntry>((member) => {
    const uid = member.userId;
    const completed = assignments.filter(
      (a) => a.assigneeId === uid && a.status === 'completed',
    );
    const onTimeChores = completed.filter((a) => {
      if (!a.completedAt) return false;
      return Date.parse(a.completedAt) <= Date.parse(a.dueAt);
    }).length;

    let paidShares = 0;
    let verifiedShares = 0;
    for (const exp of expenses) {
      const part = exp.participants.find((p) => p.userId === uid);
      if (part?.paymentStatus === 'paid') {
        paidShares += 1;
        const verified = exp.confirmations.some(
          (c) => c.participantId === part.id && c.action === 'creator_confirmed',
        );
        if (verified) verifiedShares += 1;
      }
    }

    const points =
      completed.length * 20 +
      onTimeChores * 10 +
      paidShares * 15 +
      verifiedShares * 5;

    const badges: GamificationBadge[] = [];
    if (completed.length >= 1) {
      badges.push({ id: 'sparkling_clean', label: 'Sparkling Clean' });
    }
    if (paidShares >= 1) {
      badges.push({ id: 'on_time_payer', label: 'On-Time Payer' });
    }
    if (completed.some((a) => (a.evidence?.length ?? 0) > 0)) {
      badges.push({ id: 'photo_verified', label: 'Photo Verified' });
    }

    return {
      userId: uid,
      displayName: member.profile.displayName,
      originLabel: member.profile.originLabel,
      points,
      completedChores: completed.length,
      onTimeChores,
      paidShares,
      verifiedShares,
      badges,
    };
  });

  entries.sort((a, b) => b.points - a.points || a.displayName.localeCompare(b.displayName));
  if (entries.length > 0 && entries[0].points > 0) {
    entries[0].badges.push({ id: 'room_mvp', label: 'Room MVP' });
  }
  return entries;
}
