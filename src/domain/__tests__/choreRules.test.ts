import { describe, expect, it } from 'vitest';
import {
  buildNextChoreCycle,
  canCompleteChore,
  computeNextDueAt,
  deriveChoreStatus,
  pickNextRotationAssignee,
} from '../choreRules';

describe('choreRules', () => {
  it('blocks completion if photo upload failed / missing photo', () => {
    const check = canCompleteChore(
      { assigneeId: 'kenji', status: 'assigned' },
      'kenji',
      false,
    );
    expect(check.ok).toBe(false);
    if (!check.ok) {
      expect(check.reason).toMatch(/photo/i);
    }
  });

  it('allows assignee to complete chore immediately after successful photo upload and blocks double completion', () => {
    const first = canCompleteChore(
      { assigneeId: 'kenji', status: 'assigned' },
      'kenji',
      true,
    );
    expect(first).toEqual({ ok: true });

    const second = canCompleteChore(
      { assigneeId: 'kenji', status: 'completed' },
      'kenji',
      true,
    );
    expect(second.ok).toBe(false);
    if (!second.ok) {
      expect(second.reason).toMatch(/already/i);
    }
  });

  it('prevents a non-assignee from completing another roommate’s chore', () => {
    const check = canCompleteChore(
      { assigneeId: 'kenji', status: 'assigned' },
      'alex',
      true,
    );
    expect(check.ok).toBe(false);
    if (!check.ok) {
      expect(check.reason).toMatch(/assigned roommate/i);
    }
  });

  it('derives overdue status only for incomplete chores past dueAt', () => {
    expect(
      deriveChoreStatus(
        { status: 'assigned', dueAt: '2026-12-28T10:00:00Z' },
        '2026-12-30T10:00:00Z',
      ),
    ).toBe('overdue');

    expect(
      deriveChoreStatus(
        { status: 'completed', dueAt: '2026-12-28T10:00:00Z' },
        '2026-12-30T10:00:00Z',
      ),
    ).toBe('completed');
  });

  it('rotates assignees deterministically', () => {
    const members = ['mia', 'alex', 'kenji', 'an'];
    expect(pickNextRotationAssignee(members, 'alex')).toBe('an');
    expect(pickNextRotationAssignee(members, 'an')).toBe('kenji');
    expect(pickNextRotationAssignee(members, 'mia')).toBe('alex');
  });

  it('computes next due dates for recurring schedules (P1)', () => {
    const nowIso = '2027-01-01T12:00:00.000Z';
    expect(computeNextDueAt('2027-01-02T12:00:00.000Z', 'Daily', nowIso)).toBe(
      '2027-01-03T12:00:00.000Z',
    );
    expect(computeNextDueAt('2027-01-01T08:00:00.000Z', 'Weekly (Sunday)', nowIso)).toBe(
      '2027-01-08T12:00:00.000Z',
    );
    expect(computeNextDueAt('2027-01-01T08:00:00.000Z', 'Every Tue & Fri', nowIso)).toBe(
      '2027-01-04T12:00:00.000Z',
    );
  });

  it('auto-spawns next cycle for rotation and recurring chores, returns null for manual (P1)', () => {
    const nowIso = '2027-01-01T12:00:00.000Z';
    const members = ['alex', 'mia', 'kenji', 'an'];

    expect(
      buildNextChoreCycle({
        chore: { id: 'c1', roomId: 'r1', assignmentMode: 'manual', recurrenceRule: null },
        completedAssignment: { assigneeId: 'alex', dueAt: nowIso },
        activeMemberIds: members,
        nowIso,
      }),
    ).toBeNull();

    const rotationPlan = buildNextChoreCycle({
      chore: { id: 'c2', roomId: 'r1', assignmentMode: 'rotation', recurrenceRule: 'Weekly' },
      completedAssignment: { assigneeId: 'alex', dueAt: nowIso },
      activeMemberIds: members,
      nowIso,
    });
    expect(rotationPlan).toEqual({
      choreId: 'c2',
      roomId: 'r1',
      assigneeId: 'an',
      dueAt: '2027-01-08T12:00:00.000Z',
    });

    const recurringPlan = buildNextChoreCycle({
      chore: { id: 'c3', roomId: 'r1', assignmentMode: 'recurring', recurrenceRule: 'Daily' },
      completedAssignment: { assigneeId: 'mia', dueAt: nowIso },
      activeMemberIds: members,
      nowIso,
    });
    expect(recurringPlan).toEqual({
      choreId: 'c3',
      roomId: 'r1',
      assigneeId: 'mia',
      dueAt: '2027-01-02T12:00:00.000Z',
    });
  });
});
