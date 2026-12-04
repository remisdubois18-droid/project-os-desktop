/**
 * FINITIONS-D280 F2 (BAO-15 demande 5, CH-12) — aides communes des décalages, prouvées chez leurs deux appelants : `shiftWritesOf` (écritures des pas
 * d'un plan : élément relu, jours de travail **de son calendrier**, refus de `planMove` gardé, élément introuvable) et `daysNote` (« Jours comptés : … »)
 * sont appelées par le Gantt (`successorWrites`) et par le report d'une demande de changement (`reportWrites`, `buildPreview`). Une mutation de l'aide
 * doit rougir les deux. Octobre 2031 : 13 lundi, 16 jeudi, 17 vendredi, 20 lundi ; jours de Paule du lundi au jeudi ; équipe du lundi au vendredi.
 */
import { describe, expect, it } from 'vitest';
import type { Item, Link } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { buildPreview } from '../../src/renderer/features/changes/ReportSection';
import { reportWrites } from '../../src/renderer/features/changes/report';
import * as M from '../../src/renderer/features/projects/gantt/gantt-messages';
import { buildGanttModel } from '../../src/renderer/features/projects/gantt/gantt-model';
import { rowDaysOf, type RowDays } from '../../src/renderer/features/projects/gantt/gantt-row-days';
import { daysNote, successorWrites } from '../../src/renderer/features/projects/gantt/gantt-shift';

const team = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
const paule = createWorkCalendar({ weekdays: [1, 2, 3, 4] });
const def = {
  objectTypes: [
    { key: 'carte', label: 'Carte', traits: [], fields: [], roles: { start: 'debut', due: 'echeance', assignee: 'qui' }, workflow: 'wf' },
    { key: 'note', label: 'Note', traits: [], fields: [], roles: {}, workflow: 'wf' },
  ],
  workflows: [{ key: 'wf', states: [{ key: 'afaire', category: 'todo' }, { key: 'fini', category: 'done' }] }],
  phases: [],
} as unknown as MethodDefinition;
const item = (id: string, fields: Record<string, string>, extra: Partial<Item> = {}): Item =>
  ({ id, projectId: 'p', typeKey: 'carte', ref: `R-${id}`, title: `Titre ${id}`, state: 'afaire', fields, phase: null, rev: 2, deletedAt: null, ...extra }) as unknown as Item;
const dep = (id: string, succ: string, pred: string): Link => ({ id, projectId: 'p', fromId: succ, toId: pred, kind: 'depends_on', createdAt: '', createdBy: '' }) as Link;

// A 13-14 déplacé au 14-15 ; B (jours de Paule) et C dépendent de A. C est relu sous un type sans rôle de date : `planMove` le refuse.
const A = item('A', { debut: '2031-10-13', echeance: '2031-10-14' });
const B = item('B', { debut: '2031-10-15', echeance: '2031-10-16' });
const C = item('C', { debut: '2031-10-15', echeance: '2031-10-15' });
const rowDays = new Map<string, RowDays>([
  ['A', { calendar: team, origin: 'jours de l’équipe', mention: null }],
  ['B', { calendar: paule, origin: 'jours de Paule', mention: 'mention B' }],
  ['C', { calendar: team, origin: 'jours de l’équipe', mention: 'mention C' }],
]);

describe('Gantt (`successorWrites`) : aides communes', () => {
  it('jours de la personne, refus de planMove gardé, phrase des jours', () => {
    const items = [A, B, C];
    const model = buildGanttModel({ def, viewItems: items, kept: items, projectItems: items, links: [dep('l1', 'B', 'A'), dep('l2', 'C', 'A')], phases: null });
    const fresh = new Map<string, Item>([...items.map((i) => [i.id, i] as const), ['C', { ...C, typeKey: 'note' } as Item]]);
    const w = successorWrites(
      { def, model, rowDays, team, projectItemIds: new Set(['A', 'B', 'C']), currentItem: (id) => fresh.get(id), refOf: (id) => `R-${id}` },
      { id: 'A', start: '2031-10-14', end: '2031-10-15' },
    );
    if (!w.ok) throw new Error(w.why);
    // B repoussé d'un jour de travail de Paule : jeudi 16 → lundi 20 (le vendredi n'est pas un de ses jours).
    expect(w.writes.map((x) => [x.ref, x.days, x.fields])).toEqual([['R-B', 1, { debut: '2031-10-16', echeance: '2031-10-20' }]]);
    expect(w.kept).toEqual([{ ref: 'R-C', why: { text: M.NO_DATE_ROLE } }]);
    expect(w.note).toBe('Jours comptés : mention B ; mention C.');
  });
});

describe('report d’une demande (`reportWrites`, `buildPreview`) : mêmes aides', () => {
  it('jours de la personne, refus de planMove gardé, élément introuvable sans identifiant', () => {
    const steps = [
      { id: 'B', days: 1, start: '', end: '', mention: null, direct: true },
      { id: 'C', days: 1, start: '', end: '', mention: null, direct: true },
      { id: 'Z', days: 1, start: '', end: '', mention: null, direct: false },
    ];
    const byId = new Map<string, Item>([
      ['B', B],
      ['C', { ...C, typeKey: 'note' } as Item],
    ]);
    const w = reportWrites(def, steps, (id) => byId.get(id), rowDays, team);
    expect(w.writes.map((x) => [x.ref, x.title, x.days, x.direct, x.fields])).toEqual([['R-B', 'Titre B', 1, true, { debut: '2031-10-16', echeance: '2031-10-20' }]]);
    expect(w.kept).toEqual([
      { ref: 'R-C', why: { text: M.NO_DATE_ROLE } },
      { ref: 'Un élément', why: { text: M.ITEM_GONE } },
    ]);
  });

  it('aperçu : phrase « Jours comptés » de deux personnes dont les jours ne se lisent pas, séparées par « ; »', () => {
    const items = [item('X', { debut: '2031-10-13', echeance: '2031-10-14', qui: 'Marc' }), item('Y', { debut: '2031-10-13', echeance: '2031-10-14', qui: 'Léa' })];
    const dueDays = () => ({ ok: false as const, why: 'non lus' });
    const t = { calendar: team, origin: 'team' as const };
    const p = buildPreview(
      { def, items, dependencies: [], team: t, dueDays },
      { id: 'c1', ref: 'CH-1', status: 'approved', delay: { kind: 'value', value: 1 } } as never,
      [{ id: 'a1', fromId: 'c1', toId: 'X' } as Link, { id: 'a2', fromId: 'c1', toId: 'Y' } as Link],
    );
    expect(p.writes.map((x) => x.ref).sort()).toEqual(['R-X', 'R-Y']);
    const marc = rowDaysOf('Marc', dueDays, t).mention!;
    const lea = rowDaysOf('Léa', dueDays, t).mention!;
    expect([`Jours comptés : ${marc} ; ${lea}.`, `Jours comptés : ${lea} ; ${marc}.`]).toContain(p.note);
    expect(daysNote([{ mention: 'a' }, { mention: null }, { mention: 'a' }, {}])).toBe('Jours comptés : a.');
    expect(daysNote([])).toBeNull();
  });
});
