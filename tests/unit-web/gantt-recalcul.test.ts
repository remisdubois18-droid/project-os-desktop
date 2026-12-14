/**
 * Recalcul du planning dans la vue Gantt (D-323) — `proposeReschedule` (`gantt-reschedule.ts`) : entrée lue sur les éléments les plus récents, deux
 * façons de recalculer, tâches récapitulatives et terminées gardées, écritures par les clés réelles des rôles et les jours de la personne en charge.
 * Calendrier lundi à vendredi ; octobre 2031 : lundi 13, 20, 27.
 */
import { describe, expect, it } from 'vitest';
import type { Item, Link } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import * as M from '../../src/renderer/features/projects/gantt/gantt-messages';
import { buildGanttModel } from '../../src/renderer/features/projects/gantt/gantt-model';
import { proposeReschedule, sameProposal } from '../../src/renderer/features/projects/gantt/gantt-reschedule';
import type { RowDays } from '../../src/renderer/features/projects/gantt/gantt-row-days';

const team = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
const paule = createWorkCalendar({ weekdays: [1, 2, 3, 4] });
const def = {
  objectTypes: [{ key: 'carte', label: 'Carte', traits: [], fields: [], roles: { start: 'debut', due: 'echeance', assignee: 'qui' }, workflow: 'wf' }],
  workflows: [
    {
      key: 'wf',
      states: [
        { key: 'afaire', category: 'todo' },
        { key: 'encours', category: 'active' },
        { key: 'fini', category: 'done' },
      ],
    },
  ],
  phases: [],
} as unknown as MethodDefinition;
const item = (id: string, debut: string, echeance: string, extra: Partial<Item> = {}): Item =>
  ({ id, projectId: 'p', typeKey: 'carte', ref: `R-${id}`, title: `Titre ${id}`, state: 'afaire', fields: { debut, echeance }, phase: null, rev: 2, deletedAt: null, ...extra }) as unknown as Item;
const dep = (id: string, succ: string, pred: string, extra: Partial<Link> = {}): Link =>
  ({ id, projectId: 'p', fromId: succ, toId: pred, kind: 'depends_on', createdAt: '', createdBy: '', ...extra }) as Link;
const days = (calendar = team): RowDays => ({ calendar, origin: 'jours de l’équipe', mention: null });

function ctxOf(items: Item[], links: Link[], rowDays = new Map<string, RowDays>(items.map((i) => [i.id, days()])), fresh?: Map<string, Item>) {
  const model = buildGanttModel({ def, viewItems: items, kept: items, projectItems: items, links, phases: null });
  const byId = fresh ?? new Map(items.map((i) => [i.id, i]));
  return { def, model, rowDays, team, projectItemIds: new Set(items.map((i) => i.id)), currentItem: (id: string) => byId.get(id), refOf: (id: string) => `R-${id}`, parentIds: model.parentIds };
}

describe('proposeReschedule', () => {
  // A 13-17 ; B écrite 15-16 (chevauche A, en retard) ; C écrite 27-28, déjà loin après B.
  const A = item('A', '2031-10-13', '2031-10-17');
  const B = item('B', '2031-10-15', '2031-10-16');
  const C = item('C', '2031-10-27', '2031-10-28');
  const links = [dep('l1', 'B', 'A'), dep('l2', 'C', 'B')];

  it('seulement repousser : B passe après A, C reste à sa date ; écriture sur les clés réelles', () => {
    const p = proposeReschedule(ctxOf([A, B, C], links), 'push');
    if (!p.ok) throw new Error(p.why);
    expect(p.lines).toEqual([{ id: 'B', ref: 'R-B', days: 3, before: { start: '2031-10-15', end: '2031-10-16' }, after: { start: '2031-10-20', end: '2031-10-21' } }]);
    expect(p.writes.map((w) => [w.ref, w.fields])).toEqual([['R-B', { debut: '2031-10-20', echeance: '2031-10-21' }]]);
    expect(p.finishBefore).toBe('2031-10-28');
    expect(p.finishAfter).toBe('2031-10-28');
  });

  it('dès que possible : C est aussi avancée juste après B', () => {
    const p = proposeReschedule(ctxOf([A, B, C], links), 'asap');
    if (!p.ok) throw new Error(p.why);
    expect(p.lines.map((l) => `${l.ref} ${l.after.start} ${l.after.end} ${l.days}`)).toEqual(['R-B 2031-10-20 2031-10-21 3', 'R-C 2031-10-22 2031-10-23 -3']);
    expect(p.finishAfter).toBe('2031-10-23');
  });

  it('lit l’élément le plus récent plutôt que la ligne du modèle', () => {
    // B déjà repoussée par un geste précédent (rev 3) : plus rien à faire.
    const fresh = new Map<string, Item>([
      ['A', A],
      ['B', { ...B, rev: 3, fields: { debut: '2031-10-20', echeance: '2031-10-21' } } as Item],
      ['C', C],
    ]);
    const p = proposeReschedule(ctxOf([A, B, C], links, undefined, fresh), 'push');
    expect(p.ok && p.lines).toEqual([]);
  });

  it('jours de la personne en charge : durée et déplacement comptés sur ses jours', () => {
    // B (jours de Paule, lundi à jeudi) 15-16 : 2 jours ; après A (fin le 17) : lundi 20 → mardi 21.
    const rowDays = new Map<string, RowDays>([
      ['A', days()],
      ['B', { calendar: paule, origin: 'jours de Paule', mention: null }],
    ]);
    const p = proposeReschedule(ctxOf([A, B], [dep('l1', 'B', 'A')], rowDays), 'push');
    expect(p.ok && p.writes.map((w) => w.fields)).toEqual([{ debut: '2031-10-20', echeance: '2031-10-21' }]);
  });

  it('tâche terminée ou commencée en retard : dite, pas écrite', () => {
    const done = { ...B, state: 'fini' } as Item;
    const p = proposeReschedule(ctxOf([A, done], [dep('l1', 'B', 'A')]), 'push');
    if (!p.ok) throw new Error(p.why);
    expect(p.writes).toEqual([]);
    expect(p.kept).toEqual([{ ref: 'R-B', why: 'done', days: 3 }]);
    expect(M.rescheduleKept(p.kept[0]!)).toBe('R-B est terminé, ses dépendances demandent 3 jours de travail plus tard : ses dates ne changent pas.');
    const started = proposeReschedule(ctxOf([A, { ...B, state: 'encours' } as Item], [dep('l1', 'B', 'A')]), 'push');
    expect(started.ok && started.kept).toEqual([{ ref: 'R-B', why: 'started', days: 3 }]);
  });

  it('tâche qui a des sous-éléments : jamais déplacée, mais le lien posé sur elle repousse ses sous-tâches (D-329 (2))', () => {
    // A 13-17 ; P dépend de A (fin → début) ; sa sous-tâche E écrite le mercredi 15 → lundi 20 (+ 3 jours de travail). P n'est pas écrite.
    const parent = item('P', '2031-10-15', '2031-10-16');
    const child = item('E', '2031-10-15', '2031-10-15', { parentId: 'P' } as Partial<Item>);
    const p = proposeReschedule(ctxOf([A, parent, child], [dep('l1', 'P', 'A')]), 'push');
    if (!p.ok) throw new Error(p.why);
    expect(p.lines).toEqual([{ id: 'E', ref: 'R-E', days: 3, before: { start: '2031-10-15', end: '2031-10-15' }, after: { start: '2031-10-20', end: '2031-10-20' } }]);
    expect(p.writes.map((w) => w.item.id)).toEqual(['E']);
    expect(p.kept).toEqual([]);
  });

  it('tâche qui a des sous-éléments sans sous-tâche calculée : jamais déplacée, dite', () => {
    const parent = item('P', '2031-10-15', '2031-10-16');
    const child = { ...item('E', '2031-10-15', '2031-10-15', { parentId: 'P' } as Partial<Item>), fields: {} } as Item;
    const p = proposeReschedule(ctxOf([A, parent, child], [dep('l1', 'P', 'A')]), 'push');
    if (!p.ok) throw new Error(p.why);
    expect(p.writes).toEqual([]);
    expect(p.kept).toEqual([{ ref: 'R-P', why: 'parent', days: 3 }]);
  });

  it('boucle : refus nommé ; jours de l’équipe non lus : refus', () => {
    const loop = proposeReschedule(ctxOf([A, B], [dep('l1', 'B', 'A'), dep('l2', 'A', 'B')]), 'push');
    expect(loop).toEqual({ ok: false, why: M.rescheduleCycle(['R-A', 'R-B']) });
    const noTeam = proposeReschedule({ ...ctxOf([A, B], []), team: null }, 'push');
    expect(noTeam).toEqual({ ok: false, why: M.RESCHEDULE_NO_CALENDAR });
  });

  it('dès que possible : jamais avant la première date du planning', () => {
    // B dépend de A avec 10 jours d'avance : sans borne, elle passerait avant le 13 ; elle reste au 13 au plus tôt.
    const p = proposeReschedule(ctxOf([A, item('B', '2031-10-20', '2031-10-21')], [dep('l1', 'B', 'A', { lagDays: -10 } as Partial<Link>)]), 'asap');
    expect(p.ok && p.lines.map((l) => `${l.ref} ${l.after.start} ${l.after.end}`)).toEqual(['R-B 2031-10-13 2031-10-14']);
  });

  it('une tâche aux dates non modifiables est tenue fixe avant le calcul : ses successeurs partent de ses dates', () => {
    // B relue sans élément (introuvable) : non écrite, dite ; C, après B, est calculée sur les dates de B telles qu'écrites (fin le 16).
    const C2 = item('C', '2031-10-14', '2031-10-14');
    const fresh = new Map<string, Item>([
      ['A', A],
      ['C', C2],
    ]);
    const p = proposeReschedule(ctxOf([A, B, C2], links, undefined, fresh), 'push');
    if (!p.ok) throw new Error(p.why);
    expect(p.kept).toEqual([{ ref: 'R-B', why: 'locked', days: 3 }]);
    expect(p.lines.map((l) => `${l.ref} ${l.after.start}`)).toEqual(['R-C 2031-10-17']);
  });

  it('sameProposal : mêmes tâches aux mêmes dates', () => {
    const a = proposeReschedule(ctxOf([A, B, C], links), 'push');
    const b = proposeReschedule(ctxOf([A, B, C], links), 'asap');
    expect(sameProposal(a, a)).toBe(true);
    expect(sameProposal(a, b)).toBe(false);
  });

  it('lien vers un autre projet : ignoré et compté', () => {
    const p = proposeReschedule(ctxOf([A, B], [dep('l1', 'B', 'X')]), 'push');
    expect(p.ok && p.ignoredLinks).toBe(1);
    expect(M.rescheduleIgnored(1)).toBe('1 lien ignoré (autre projet, élément hors de cette vue ou sans dates).');
  });
});
