export interface SplitAllocation {
  userId: string;
  shareMinor: number;
}

export interface PercentageShareInput {
  userId: string;
  percentage: number; // e.g., 25 or 33.33
}

export interface ItemSplitInput {
  id: string;
  lineTotalMinor: number;
  assignedUserIds: string[];
}

function assertPositiveInteger(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`${label} must be a positive integer in minor units`);
  }
}

function assertNonNegativeInteger(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${label} must be a non-negative integer in minor units`);
  }
}

function assertUniqueParticipants(userIds: string[]): void {
  if (userIds.length === 0) {
    throw new Error('At least one participant must be selected');
  }
  const seen = new Set<string>();
  for (const id of userIds) {
    if (!id || id.trim().length === 0) {
      throw new Error('Participant user ID cannot be empty');
    }
    if (seen.has(id)) {
      throw new Error(`Duplicate participant: ${id}`);
    }
    seen.add(id);
  }
}

/**
 * Largest Remainder Method using exact integer numerators to avoid floating-point errors.
 * Given `totalMinor` and non-negative integer `weights`, returns shares summing exactly to `totalMinor`.
 */
function distributeByWeights(
  totalMinor: number,
  weightedParticipants: Array<{ userId: string; weight: number }>,
): SplitAllocation[] {
  assertNonNegativeInteger(totalMinor, 'Total amount');
  assertUniqueParticipants(weightedParticipants.map((p) => p.userId));

  const totalWeight = weightedParticipants.reduce((sum, p) => {
    assertNonNegativeInteger(p.weight, `Weight for ${p.userId}`);
    return sum + p.weight;
  }, 0);

  if (totalWeight <= 0) {
    throw new Error('Total allocation weight must be greater than zero');
  }

  const ordered = [...weightedParticipants].sort((a, b) =>
    a.userId.localeCompare(b.userId),
  );

  // Use BigInt to stay exact even for large currency totals (e.g., VND/JPY/KRW)
  const totalBig = BigInt(totalMinor);
  const weightSumBig = BigInt(totalWeight);

  const interim = ordered.map((entry) => {
    const numerator = totalBig * BigInt(entry.weight);
    const base = numerator / weightSumBig;
    const remainder = numerator % weightSumBig;
    return {
      userId: entry.userId,
      base: Number(base),
      remainder,
    };
  });

  const allocatedBase = interim.reduce((sum, row) => sum + row.base, 0);
  let leftover = totalMinor - allocatedBase;

  const byRemainderDesc = [...interim].sort((a, b) => {
    if (b.remainder > a.remainder) return 1;
    if (b.remainder < a.remainder) return -1;
    return a.userId.localeCompare(b.userId);
  });

  const bonusSet = new Set<string>();
  for (let i = 0; i < leftover; i += 1) {
    bonusSet.add(byRemainderDesc[i].userId);
  }

  return interim.map((row) => ({
    userId: row.userId,
    shareMinor: row.base + (bonusSet.has(row.userId) ? 1 : 0),
  }));
}

/**
 * P0 — Equal split with deterministic remainder distribution.
 * Participants are sorted lexicographically by userId so the result is deterministic
 * regardless of UI selection order, and shares always sum to totalMinor.
 */
export function calculateEqualSplit(
  totalMinor: number,
  participantUserIds: string[],
): SplitAllocation[] {
  assertPositiveInteger(totalMinor, 'Total amount');
  assertUniqueParticipants(participantUserIds);

  const sorted = [...participantUserIds].sort((a, b) => a.localeCompare(b));
  const count = sorted.length;
  const baseShare = Math.floor(totalMinor / count);
  const remainder = totalMinor % count;

  return sorted.map((userId, index) => ({
    userId,
    shareMinor: baseShare + (index < remainder ? 1 : 0),
  }));
}

/**
 * P0 — Custom fixed-amount split.
 * Ensures every participant has a non-negative integer share and the sum equals totalMinor exactly.
 */
export function validateAndBuildCustomSplit(
  totalMinor: number,
  entries: SplitAllocation[],
): SplitAllocation[] {
  assertPositiveInteger(totalMinor, 'Total amount');
  assertUniqueParticipants(entries.map((e) => e.userId));

  let sum = 0;
  for (const entry of entries) {
    assertNonNegativeInteger(entry.shareMinor, `Share for ${entry.userId}`);
    sum += entry.shareMinor;
  }

  if (sum !== totalMinor) {
    const diff = totalMinor - sum;
    throw new Error(
      `Custom shares must equal the expense total (difference: ${diff > 0 ? '+' : ''}${diff} minor units)`,
    );
  }

  return [...entries].sort((a, b) => a.userId.localeCompare(b.userId));
}

/**
 * P1 — Percentage split using basis points (1% = 100 bp, total must equal 10000 bp = 100%).
 */
export function calculatePercentageSplit(
  totalMinor: number,
  entries: PercentageShareInput[],
): SplitAllocation[] {
  assertPositiveInteger(totalMinor, 'Total amount');
  assertUniqueParticipants(entries.map((e) => e.userId));

  const basisPoints = entries.map((entry) => {
    if (!Number.isFinite(entry.percentage) || entry.percentage < 0) {
      throw new Error(`Invalid percentage for ${entry.userId}`);
    }
    return {
      userId: entry.userId,
      weight: Math.round(entry.percentage * 100),
    };
  });

  const sumBp = basisPoints.reduce((sum, row) => sum + row.weight, 0);
  if (sumBp !== 10000) {
    throw new Error(
      `Percentages must add up to 100% (currently ${(sumBp / 100).toFixed(2)}%)`,
    );
  }

  return distributeByWeights(totalMinor, basisPoints);
}

/**
 * P1 — Item-based split.
 * Each line item is divided equally among its assigned participants.
 * Any difference between sum(items) and totalMinor (e.g., tax/discount) is distributed
 * proportionally using exact integer weights so shares always reconcile to totalMinor.
 */
export function calculateItemBasedSplit(
  totalMinor: number,
  items: ItemSplitInput[],
  fallbackParticipantIds: string[] = [],
): SplitAllocation[] {
  assertPositiveInteger(totalMinor, 'Total amount');
  if (items.length === 0) {
    throw new Error('At least one line item is required for item-based split');
  }

  const subtotals = new Map<string, number>();
  for (const item of items) {
    assertPositiveInteger(item.lineTotalMinor, `Item ${item.id} total`);
    const assignees =
      item.assignedUserIds.length > 0
        ? item.assignedUserIds
        : fallbackParticipantIds;
    const itemSplit = calculateEqualSplit(item.lineTotalMinor, assignees);
    for (const share of itemSplit) {
      subtotals.set(
        share.userId,
        (subtotals.get(share.userId) ?? 0) + share.shareMinor,
      );
    }
  }

  const subtotalEntries = [...subtotals.entries()].map(([userId, weight]) => ({
    userId,
    weight,
  }));
  const itemsSum = subtotalEntries.reduce((sum, e) => sum + e.weight, 0);

  if (itemsSum === totalMinor) {
    return subtotalEntries
      .map(({ userId, weight }) => ({ userId, shareMinor: weight }))
      .sort((a, b) => a.userId.localeCompare(b.userId));
  }

  return distributeByWeights(totalMinor, subtotalEntries);
}

export function sumAllocations(allocations: SplitAllocation[]): number {
  return allocations.reduce((sum, item) => sum + item.shareMinor, 0);
}
