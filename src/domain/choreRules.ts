import type {
  ChoreAssignment,
  ChoreAssignmentStatus,
} from '../types/domain';

export type ChoreCompletionCheck =
  | { ok: true }
  | { ok: false; reason: string };

/**
 * Enforces v2.0 Section 4.3 photo-based completion rules:
 * - Only the assignee can complete the chore
 * - Already completed chores cannot be completed twice
 * - A completion photo upload MUST succeed before status becomes Completed
 * - No roommate approval is required
 */
export function canCompleteChore(
  assignment: Pick<ChoreAssignment, 'assigneeId' | 'status'>,
  actorUserId: string,
  hasUploadedPhoto: boolean,
): ChoreCompletionCheck {
  if (assignment.status === 'completed') {
    return {
      ok: false,
      reason: 'This chore has already been marked completed.',
    };
  }

  if (assignment.assigneeId !== actorUserId) {
    return {
      ok: false,
      reason: 'Only the assigned roommate can complete this chore unless it is reassigned.',
    };
  }

  if (!hasUploadedPhoto) {
    return {
      ok: false,
      reason: 'Upload a completion photo first. The chore stays incomplete until the upload succeeds.',
    };
  }

  return { ok: true };
}

/**
 * Derives display/system status based on deadline. Completed chores always stay Completed.
 */
export function deriveChoreStatus(
  assignment: Pick<ChoreAssignment, 'status' | 'dueAt'>,
  nowIso: string,
): ChoreAssignmentStatus {
  if (assignment.status === 'completed') {
    return 'completed';
  }
  const nowMs = Date.parse(nowIso);
  const dueMs = Date.parse(assignment.dueAt);
  if (Number.isFinite(nowMs) && Number.isFinite(dueMs) && nowMs > dueMs) {
    return 'overdue';
  }
  return assignment.status;
}

/**
 * Picks the next roommate in deterministic rotation order.
 */
export function pickNextRotationAssignee(
  activeMemberIds: string[],
  lastAssigneeId: string | null,
): string {
  if (activeMemberIds.length === 0) {
    throw new Error('Cannot rotate chore without active room members');
  }
  const sorted = [...activeMemberIds].sort((a, b) => a.localeCompare(b));
  if (!lastAssigneeId) {
    return sorted[0];
  }
  const currentIndex = sorted.indexOf(lastAssigneeId);
  if (currentIndex === -1) {
    return sorted[0];
  }
  return sorted[(currentIndex + 1) % sorted.length];
}
