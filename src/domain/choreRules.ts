import type {
  Chore,
  ChoreAssignment,
  ChoreAssignmentStatus,
  ChoreCaptureSession,
} from '../types/domain';

export const CAPTURE_SESSION_TTL_MS = 10 * 60 * 1000; // 10 minutes

export function createCameraCaptureSession(
  assignmentId: string,
  actorId: string,
  photoUri: string,
  nowMs: number = Date.now(),
): ChoreCaptureSession {
  const trimmedUri = photoUri.trim();
  if (!trimmedUri) {
    throw new Error('Captured photo URI is empty.');
  }
  return {
    sessionId: `cap-${nowMs.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    assignmentId,
    actorId,
    photoUri: trimmedUri,
    capturedAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(nowMs + CAPTURE_SESSION_TTL_MS).toISOString(),
    source: 'live_camera',
  };
}

export function validateCameraCaptureSession(
  session: ChoreCaptureSession | null | undefined,
  assignmentId: string,
  actorId: string,
  nowMs: number = Date.now(),
): ChoreCompletionCheck {
  if (!session || session.source !== 'live_camera') {
    return {
      ok: false,
      reason: 'Only photos captured with your device camera can be submitted as completion evidence.',
    };
  }
  if (!session.sessionId || !session.photoUri.trim()) {
    return {
      ok: false,
      reason: 'Camera capture session is missing a valid photo.',
    };
  }
  if (session.assignmentId !== assignmentId || session.actorId !== actorId) {
    return {
      ok: false,
      reason: 'Camera capture session does not match this chore assignment.',
    };
  }
  const expiresMs = Date.parse(session.expiresAt);
  if (!Number.isFinite(expiresMs) || nowMs > expiresMs) {
    return {
      ok: false,
      reason: 'Camera capture session expired. Please take a fresh photo.',
    };
  }
  return { ok: true };
}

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

export function canSubmitCameraEvidence(
  assignment: Pick<ChoreAssignment, 'id' | 'assigneeId' | 'status'>,
  actorUserId: string,
  session: ChoreCaptureSession | null | undefined,
  nowMs: number = Date.now(),
): ChoreCompletionCheck {
  const sessionCheck = validateCameraCaptureSession(
    session,
    assignment.id,
    actorUserId,
    nowMs,
  );
  if (!sessionCheck.ok) {
    return sessionCheck;
  }
  return canCompleteChore(assignment, actorUserId, true);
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

/**
 * P1 — Computes the next due date for a recurring or rotating chore.
 * Anchors from max(currentDueAt, now) so past-due chores schedule cleanly in the future.
 */
export function computeNextDueAt(
  currentDueAtIso: string,
  recurrenceRule: string | null,
  nowIso: string = new Date().toISOString(),
): string {
  const currentMs = Date.parse(currentDueAtIso);
  const nowMs = Date.parse(nowIso);
  const baseMs = Number.isFinite(currentMs) && currentMs > nowMs ? currentMs : nowMs;
  const normalized = (recurrenceRule ?? '').trim().toLowerCase();

  let offsetDays = 7;
  if (normalized.includes('daily') || normalized.includes('every day')) {
    offsetDays = 1;
  } else if (normalized.includes('biweekly') || normalized.includes('2 week')) {
    offsetDays = 14;
  } else if (normalized.includes('monthly') || normalized.includes('month')) {
    offsetDays = 30;
  } else if (normalized.includes('tue') && normalized.includes('fri')) {
    offsetDays = 3;
  } else if (normalized.includes('3 day')) {
    offsetDays = 3;
  } else if (normalized.includes('2 day')) {
    offsetDays = 2;
  } else if (normalized.includes('weekly') || normalized.includes('week')) {
    offsetDays = 7;
  }

  return new Date(baseMs + offsetDays * 24 * 60 * 60 * 1000).toISOString();
}

export interface NextChoreCyclePlan {
  choreId: string;
  roomId: string;
  assigneeId: string;
  dueAt: string;
}

/**
 * P1 — Automatically plans the next assignment cycle when a rotation or recurring chore completes.
 * Returns null for one-off `manual` chores.
 */
export function buildNextChoreCycle(input: {
  chore: Pick<Chore, 'id' | 'roomId' | 'assignmentMode' | 'recurrenceRule'>;
  completedAssignment: Pick<ChoreAssignment, 'assigneeId' | 'dueAt'>;
  activeMemberIds: string[];
  nowIso?: string;
}): NextChoreCyclePlan | null {
  const { chore, completedAssignment, activeMemberIds, nowIso } = input;
  if (chore.assignmentMode === 'manual') {
    return null;
  }
  if (activeMemberIds.length === 0) {
    return null;
  }

  const nextAssigneeId =
    chore.assignmentMode === 'rotation'
      ? pickNextRotationAssignee(activeMemberIds, completedAssignment.assigneeId)
      : activeMemberIds.includes(completedAssignment.assigneeId)
        ? completedAssignment.assigneeId
        : activeMemberIds[0];

  const nextDueAt = computeNextDueAt(
    completedAssignment.dueAt,
    chore.recurrenceRule,
    nowIso,
  );

  return {
    choreId: chore.id,
    roomId: chore.roomId,
    assigneeId: nextAssigneeId,
    dueAt: nextDueAt,
  };
}
