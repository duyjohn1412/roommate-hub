import { describe, expect, it } from 'vitest';
import {
  canCompleteChore,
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
});
