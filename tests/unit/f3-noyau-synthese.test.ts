import { describe, expect, it } from 'vitest';
import { summarizeAbsence, type AbsenceEvent } from '../../src/core/domain/project-relay';

const ev = (id: string, at: string, actorName: string, entityKind: string, action: string, extra: Partial<AbsenceEvent> = {}): AbsenceEvent => ({ id, at, actorName, entityKind, action, ...extra });

describe('F3 noyau : « pendant votre absence »', () => {
  const file = [
    ev('e1', '2026-11-02T09:00:00Z', 'Marie', 'item', 'created'),
    ev('e2', '2026-11-02T10:00:00Z', 'Marie', 'item', 'updated'),
    ev('e3', '2026-11-02T11:00:00Z', 'Paul', 'comment', 'created'),
    ev('e4', '2026-11-03T09:00:00Z', 'Marie', 'item', 'milestone_decided'),
    ev('e5', '2026-11-03T10:00:00Z', 'Marie', 'meeting', 'created'),
    ev('e6', '2026-11-03T11:00:00Z', 'Marie', 'label', 'whatever'),
  ];
  it('ne compte que la différence d’identifiants (jamais un numéro local), par jour et par personne', () => {
    const s = summarizeAbsence(file, new Set(['e1']), '2026-11-01');
    expect(s.total).toBe(5);
    expect(s.days.map((d) => d.day)).toEqual(['2026-11-02', '2026-11-03']);
    const d1 = s.days[0]!.people;
    expect(d1.map((p) => p.name)).toEqual(['Marie', 'Paul']);
    expect(d1[0]!.counts.modified).toBe(1);
    expect(d1[0]!.counts.created).toBe(0);
    expect(d1[1]!.counts.comment).toBe(1);
    const d2 = s.days[1]!.people[0]!.counts;
    expect(d2).toMatchObject({ decision: 1, meeting: 1, other: 1 });
  });
  it('compte les événements de trace à part, avec le motif lu dans `changes`', () => {
    const s = summarizeAbsence(
      [ev('t1', '2026-11-02T09:00:00Z', 'Marie', 'project_relay', 'relay_taken_over', { motive: 'Paul est absent' }), ev('t2', '2026-11-02T09:01:00Z', 'Marie', 'project_file', 'received'), ev('t3', '2026-11-02T09:02:00Z', 'Marie', 'project_file', 'refreshed')],
      new Set(),
      null,
    );
    expect(s.total).toBe(0);
    expect(s.traces.map((t) => t.kind).sort()).toEqual(['received', 'refreshed', 'taken_over']);
    expect(s.traces.find((t) => t.kind === 'taken_over')!.motive).toBe('Paul est absent');
    expect(s.traces.find((t) => t.kind === 'received')!.motive).toBeNull();
  });
  it('garde deux homonymes séparés quand leurs identifiants diffèrent', () => {
    const s = summarizeAbsence([ev('a', '2026-11-02T09:00:00Z', 'Marie', 'item', 'created', { actorId: '1' }), ev('b', '2026-11-02T09:00:00Z', 'Marie', 'item', 'created', { actorId: '2' })], new Set(), null);
    expect(s.days[0]!.people).toHaveLength(2);
  });
  it('signale des dates incohérentes quand un événement précède le don', () => {
    expect(summarizeAbsence([ev('a', '2026-10-01T09:00:00Z', 'Marie', 'item', 'created')], new Set(), '2026-10-30').inconsistentDates).toBe(true);
    expect(summarizeAbsence([ev('a', '2026-11-01T09:00:00Z', 'Marie', 'item', 'created')], new Set(), '2026-10-30').inconsistentDates).toBe(false);
  });
  it('ne cite aucun texte saisi : la sortie ne contient que des noms nettoyés, des jours et des nombres', () => {
    const s = summarizeAbsence([ev('a', '2026-11-02T09:00:00Z', '‮Marie\u0000' + 'x'.repeat(500), 'item', 'created', { motive: 'ignoré hors trace' })], new Set(), null);
    const name = s.days[0]!.people[0]!.name;
    expect([...name].length).toBeLessThanOrEqual(120);
    expect(name).not.toMatch(/[‮\u0000]/);
    expect(JSON.stringify(s)).not.toContain('ignoré hors trace');
  });
  it('est idempotente et ignore les doublons d’identifiants', () => {
    const doubled = [...file, ...file];
    expect(summarizeAbsence(doubled, new Set(), null)).toEqual(summarizeAbsence(file, new Set(), null));
    expect(summarizeAbsence(file, new Set(), null)).toEqual(summarizeAbsence(file, new Set(), null));
  });
});
