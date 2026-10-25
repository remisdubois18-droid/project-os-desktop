import { describe, expect, it } from 'vitest';
import { isDerogableTransition, unqualifiedAttendanceReason, unqualifiedAttendees } from '../../src/core/meetings/closure';
import type { WorkflowDef } from '../../src/core/contracts/method';

describe('clôture de réunion : présences non qualifiées (UC-30)', () => {
  it('liste les noms des seuls participants à présence inconnue', () => {
    const names = unqualifiedAttendees([
      { name: 'Ana', attendance: 'present' },
      { name: 'Bob', attendance: 'unknown' },
      { name: 'Cléo', attendance: 'unknown' },
    ]);
    expect(names).toEqual(['Bob', 'Cléo']);
    expect(unqualifiedAttendanceReason(names)).toContain('Bob, Cléo');
    expect(unqualifiedAttendanceReason(['Bob'])).toContain('Bob');
    expect(unqualifiedAttendanceReason([])).toBeNull();
  });

  it('la dérogation suit la déclaration de la transition', () => {
    const wf = { transitions: [{ from: ['planifiee'], to: 'tenue', derogable: true }, { from: '*', to: 'autre' }] } as unknown as WorkflowDef;
    expect(isDerogableTransition(wf, 'planifiee', 'tenue')).toBe(true);
    expect(isDerogableTransition(wf, 'en_cours', 'tenue')).toBe(false);
    expect(isDerogableTransition(wf, 'planifiee', 'autre')).toBe(false);
    expect(isDerogableTransition(undefined, 'a', 'b')).toBe(false);
  });
});
