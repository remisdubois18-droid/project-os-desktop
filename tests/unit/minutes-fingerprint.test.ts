import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { fingerprintMinutesSource } from '../../src/core/meetings/fingerprint';
import type { MinutesInput } from '../../src/core/meetings/minutes';

const hash = (t: string) => createHash('sha256').update(t).digest('hex');
const part = (name: string, attendance: 'present' | 'absent' = 'present') => ({ id: name, meetingId: 'm', name, role: null, attendance, position: 0, member: false, accountId: null });
const point = (position: number, title: string, notes = '') => ({ id: title, meetingId: 'm', position, title, itemId: null, notes, uncertain: false, updatedAt: '', updatedBy: '' });
const base = (): MinutesInput =>
  ({
    method: {},
    meetingType: { key: 'revue', label: 'Revue', sections: [] },
    meeting: {},
    agenda: [point(1, 'A', 'n1'), point(2, 'B')],
    participants: [part('Zed'), part('Ana')],
    generalNotes: 'notes',
    proposals: [],
    resultItems: new Map(),
    sectionItems: new Map(),
  }) as unknown as MinutesInput;

describe('fingerprintMinutesSource', () => {
  it('est déterministe et ignore l’ordre non significatif des participants', () => {
    const a = base();
    const b = { ...base(), participants: [part('Ana'), part('Zed')] };
    expect(fingerprintMinutesSource(a, hash)).toBe(fingerprintMinutesSource(a, hash));
    expect(fingerprintMinutesSource(b, hash)).toBe(fingerprintMinutesSource(a, hash));
  });
  it.each([
    ['une note de point', (i: MinutesInput) => ({ ...i, agenda: [point(1, 'A', 'n1 modifiée'), point(2, 'B')] })],
    ['les notes générales', (i: MinutesInput) => ({ ...i, generalNotes: 'autre' })],
    ['une présence', (i: MinutesInput) => ({ ...i, participants: [part('Zed', 'absent'), part('Ana')] })],
    ['l’ordre du jour', (i: MinutesInput) => ({ ...i, agenda: [point(1, 'B'), point(2, 'A', 'n1')] })],
    ['un objet d’une section items', (i: MinutesInput) => ({ ...i, sectionItems: new Map([['s', [{ id: 'x', ref: 'N-1', typeKey: 'note', title: 'T', state: 'a', fields: {}, deletedAt: null }]]]) as never })],
  ])('change avec %s', (_l, f) => {
    expect(fingerprintMinutesSource(f(base()), hash)).not.toBe(fingerprintMinutesSource(base(), hash));
  });
});
