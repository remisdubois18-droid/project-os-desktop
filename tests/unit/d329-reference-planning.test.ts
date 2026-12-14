/**
 * D-329 (3) : dates d'une référence rendues au Gantt (`reference-spans.ts`) et dessin de la marge et de la référence (`gantt-reference.ts`).
 */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { referenceSpans, type ReferenceSpan } from '../../src/core/domain/reference-spans';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { barExtras, endGap, referenceFinish } from '../../src/renderer/features/projects/gantt/gantt-reference';

const def = {
  objectTypes: [
    { key: 'tache', label: 'Tâche', traits: [], fields: [], roles: { start: 'debut', due: 'fin' }, workflow: 'wf' },
    { key: 'jalon', label: 'Jalon', traits: ['milestone'], fields: [], roles: { date: 'le' }, workflow: 'wf' },
  ],
  workflows: [{ key: 'wf', states: [{ key: 'afaire', category: 'todo' }, { key: 'annule', category: 'cancelled' }] }],
  phases: [],
} as unknown as MethodDefinition;
const item = (id: string, fields: Record<string, string>, extra: Partial<Item> = {}): Item =>
  ({ id, projectId: 'p', typeKey: 'tache', ref: `T-${id}`, title: id, state: 'afaire', fields, phase: null, rev: 1, deletedAt: null, ...extra }) as unknown as Item;

describe('referenceSpans', () => {
  it('dates changées reprises de la comparaison, inchangées = actuelles, ajouté = absent, une seule date = début et fin', () => {
    const items = [
      item('A', { debut: '2031-10-15', fin: '2031-10-17' }),
      item('B', { debut: '2031-10-20', fin: '2031-10-21' }),
      item('N', { debut: '2031-10-22', fin: '2031-10-22' }),
      item('J', { le: '2031-10-24' }, { typeKey: 'jalon' }),
    ];
    const spans = referenceSpans(
      def,
      {
        added: [{ id: 'N', ref: 'T-N', title: 'N' }],
        changed: [{ id: 'A', ref: 'T-A', title: 'A', changes: [{ field: 'due', label: 'Échéance', baseline: '2031-10-16', current: '2031-10-17' }, { field: 'start', label: 'Début', baseline: null, current: '2031-10-15' }] }],
      },
      items,
    );
    expect(spans.get('A')).toEqual({ start: '2031-10-16', end: '2031-10-16' });
    expect(spans.get('B')).toEqual({ start: '2031-10-20', end: '2031-10-21' });
    expect(spans.get('N')).toBe('absent');
    expect(spans.get('J')).toEqual({ start: '2031-10-24', end: '2031-10-24' });
  });

  it('parent : cumul de ses sous-éléments à la référence, annulés exclus ; sans sous-élément daté, ses dates', () => {
    const items = [
      item('P', { debut: '2031-10-01', fin: '2031-10-02' }),
      item('C', { debut: '2031-10-13', fin: '2031-10-14' }, { parentId: 'P' } as Partial<Item>),
      item('D', { debut: '2031-10-20', fin: '2031-10-24' }, { parentId: 'P' } as Partial<Item>),
      item('Z', { debut: '2031-11-20', fin: '2031-11-24' }, { parentId: 'P', state: 'annule' } as Partial<Item>),
      item('Q', { debut: '2031-10-05', fin: '2031-10-06' }),
      item('E', {}, { parentId: 'Q' } as Partial<Item>),
    ];
    const spans = referenceSpans(def, { added: [], changed: [] }, items);
    expect(spans.get('P')).toEqual({ start: '2031-10-13', end: '2031-10-24' });
    expect(spans.get('Q')).toEqual({ start: '2031-10-05', end: '2031-10-06' });
    expect(spans.get('E')).toBeNull();
  });
});

describe('dessin et écarts', () => {
  const week = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
  it('trait de marge en jours civils jusqu’à la fin au plus tard ; aucun pour une marge nulle ; un jalon aussi (D-333)', () => {
    const row = { start: '2031-10-13', end: '2031-10-17', milestone: false, phase: false };
    expect(barExtras(row, { totalFloat: 1, lateFinish: '2031-10-20' }, undefined).floatPx).toBe(96);
    expect(barExtras(row, { totalFloat: 0, lateFinish: '2031-10-17' }, undefined).floatPx).toBe(0);
    // D-333 (limite de D-329 levée) : jalon le 17, au plus tard le 22 → 5 jours civils.
    expect(barExtras({ ...row, start: '2031-10-17', milestone: true }, { totalFloat: 3, lateFinish: '2031-10-22' }, undefined).floatPx).toBe(160);
    // Repère de la référence d'un jalon : largeur 0, au jour de la référence (2 jours avant).
    expect(barExtras({ ...row, start: '2031-10-17', milestone: true }, undefined, { start: '2031-10-15', end: '2031-10-15' }).ref).toEqual({ left: -64, width: 0 });
    expect(barExtras({ ...row, phase: true, milestone: true }, { totalFloat: 3, lateFinish: '2031-10-22' }, undefined).floatPx).toBe(0);
  });

  it('barre de la référence placée depuis le bord gauche de la barre actuelle ; aucune pour un ajouté', () => {
    const row = { start: '2031-10-14', end: '2031-10-15', milestone: false, phase: false };
    expect(barExtras(row, undefined, { start: '2031-10-13', end: '2031-10-14' }).ref).toEqual({ left: -32, width: 64 });
    expect(barExtras(row, undefined, 'absent').ref).toBeNull();
  });

  it('écart de fin en jours de travail, ]référence, actuelle] ; fin de la référence', () => {
    expect(endGap(week, { end: '2031-10-20' }, { start: '2031-10-16', end: '2031-10-17' })).toBe(1);
    expect(endGap(week, { end: '2031-10-16' }, { start: '2031-10-16', end: '2031-10-17' })).toBe(-1);
    expect(endGap(week, { end: '2031-10-16' }, 'absent')).toBeNull();
    expect(referenceFinish(['A', 'B', 'N'], new Map<string, ReferenceSpan>([['A', { start: '2031-10-01', end: '2031-10-09' }], ['B', null], ['N', 'absent']]))).toBe('2031-10-09');
  });
});
