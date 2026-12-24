/**
 * BAO-3 — adaptateur des dates entre le produit et SVAR, modèle de la vue et plans d'écriture (`projects/gantt/gantt-dates.ts`, `gantt-model.ts`).
 * Valeurs écrites à la main. Fait vérifié dans le paquet (`@svar-ui/gantt-store` 2.8.3, `inclusiveEnd.ts`) : la fin d'une tâche SVAR est exclusive
 * (minuit du lendemain) ; la frise compte la fin comprise. Le fuseau de l'essai est celui du poste : les conversions passent par les champs locaux.
 */
import { describe, expect, it } from 'vitest';
import type { Item, Link } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { inclusiveEndOf, isoOf, localDate, shiftDays, shiftWorkdays, stepper, svarEnd } from '../../src/renderer/features/projects/gantt/gantt-dates';
import { buildGanttModel, isMilestoneType, planResizeEnd, planResizeStart, planSpan } from '../../src/renderer/features/projects/gantt/gantt-model';
import { NO_START_ROLE, NO_START_VALUE, END_BEFORE_START, NO_DATE_ROLE } from '../../src/renderer/features/projects/gantt/gantt-messages';

const def = {
  objectTypes: [
    { key: 'carte', label: 'Carte', traits: [], fields: [], roles: { start: 'debut', due: 'echeance', assignee: 'qui' }, workflow: 'wf' },
    { key: 'jalon', label: 'Jalon', traits: ['milestone'], fields: [], roles: { due: 'le' } },
    { key: 'evt', label: 'Évènement', traits: [], fields: [], roles: { date: 'jour' } },
    { key: 'note', label: 'Note', traits: [], fields: [], roles: { due: 'pour' } },
  ],
  workflows: [{ key: 'wf', states: [{ key: 'afaire', category: 'todo' }, { key: 'annule', category: 'cancelled' }] }],
  phases: [],
} as unknown as MethodDefinition;

const item = (id: string, typeKey: string, fields: Record<string, string>, extra: Partial<Item> = {}): Item =>
  ({ id, projectId: 'p', typeKey, ref: `R-${id}`, title: `Titre ${id}`, state: 'afaire', fields, phase: null, rev: 3, deletedAt: null, ...extra }) as unknown as Item;
const link = (id: string, fromId: string, toId: string, extra: Partial<Link> = {}): Link => ({ id, projectId: 'p', fromId, toId, kind: 'depends_on', createdAt: '', createdBy: '', ...extra }) as Link;

describe('adaptateur des dates (fin comprise ↔ fin exclusive de SVAR)', () => {
  it('jour civil → minuit local, et retour, sans décalage UTC', () => {
    const d = localDate('2031-10-13')!;
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2031, 9, 13, 0, 0]);
    expect(isoOf(d)).toBe('2031-10-13');
    expect(localDate('2031-02-30')).toBeNull();
    expect(isoOf(new Date(Number.NaN))).toBeNull();
  });

  it('fin comprise du produit → minuit du lendemain pour SVAR, et retour', () => {
    const end = svarEnd('2031-10-17')!;
    expect([end.getFullYear(), end.getMonth(), end.getDate(), end.getHours()]).toEqual([2031, 9, 18, 0]);
    expect(inclusiveEndOf(end)).toBe('2031-10-17');
    // Fin de mois et d'année.
    expect(isoOf(svarEnd('2031-12-31'))).toBe('2032-01-01');
    expect(inclusiveEndOf(localDate('2032-01-01'))).toBe('2031-12-31');
    // Un instant dans la journée reste ce jour-là.
    expect(inclusiveEndOf(new Date(2031, 9, 17, 15, 0))).toBe('2031-10-17');
  });

  it('passage à l’heure d’été et d’hiver : le jour reste le jour (champs locaux)', () => {
    for (const iso of ['2031-03-30', '2031-10-26']) {
      expect(isoOf(localDate(iso))).toBe(iso);
      expect(inclusiveEndOf(svarEnd(iso))).toBe(iso);
    }
  });

  it('décalages : jours du calendrier, et jours de travail de l’équipe', () => {
    const week = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], closed: [{ from: '2031-10-22', to: '2031-10-22' }] });
    expect(shiftDays('2031-10-31', 1)).toBe('2031-11-01');
    expect(shiftWorkdays(week, '2031-10-17', 1)).toBe('2031-10-20'); // vendredi → lundi
    expect(shiftWorkdays(week, '2031-10-20', -1)).toBe('2031-10-17'); // lundi → vendredi
    expect(shiftWorkdays(week, '2031-10-21', 1)).toBe('2031-10-23'); // mercredi 22 fermé
    expect(shiftWorkdays(week, '2031-10-23', -1)).toBe('2031-10-21');
    expect(shiftWorkdays(week, '2999-12-31', 1)).toBeNull();
    expect(stepper(null)('2031-10-17', 1)).toBe('2031-10-18');
    expect(stepper(week)('2031-10-17', 1)).toBe('2031-10-20');
  });
});

describe('modèle de la vue', () => {
  it('jalon : trait milestone, ou un type sans début ni échéance mais avec une date', () => {
    expect(isMilestoneType(def, 'jalon')).toBe(true);
    expect(isMilestoneType(def, 'evt')).toBe(true);
    expect(isMilestoneType(def, 'carte')).toBe(false);
    expect(isMilestoneType(def, 'note')).toBe(false);
    expect(isMilestoneType(def, 'inconnu')).toBe(false);
  });

  it('lignes par planningSpan, sans date → non planifiés ; lien depends_on : toId prédécesseur, fromId successeur ; autre projet en mention', () => {
    const a = item('a', 'carte', { debut: '2031-10-13', echeance: '2031-10-17', qui: 'Paule' });
    const b = item('b', 'carte', { debut: '2031-10-24', echeance: '2031-10-20' }); // inversées : remises dans l'ordre pour l'affichage
    const j = item('j', 'jalon', { le: '2031-10-24' });
    const n = item('n', 'carte', {});
    const x = item('x', 'carte', { debut: '2031-10-13', echeance: '2031-10-14' }, { state: 'annule' });
    const m = buildGanttModel({
      def,
      viewItems: [a, b, j, n, x],
      kept: [a, b, j, n, x],
      projectItems: [a, b, j, n, x],
      links: [link('l1', 'b', 'a'), link('l2', 'j', 'b'), link('l3', 'a', 'ailleurs', { toEnd: { itemId: 'ailleurs', projectId: 'q', ref: 'Q-9', title: 'T', stateLabel: null } as never }), link('l4', 'b', 'a', { kind: 'relates' }), link('l5', 'dehors', 'b', { projectId: 'q' })],
      phases: [{ key: 'cadrage', label: 'Cadrage', status: 'active', enteredAt: null, exitedAt: null, plannedEnd: '2031-10-31' }, { key: 'suite', label: 'Suite', status: 'pending', enteredAt: null, exitedAt: null, plannedEnd: null }],
    });
    expect(m.rows.map((r) => [r.id, r.start, r.end, r.milestone, r.phase])).toEqual([
      ['a', '2031-10-13', '2031-10-17', false, false],
      ['b', '2031-10-20', '2031-10-24', false, false],
      ['j', '2031-10-24', '2031-10-24', true, false],
      ['x', '2031-10-13', '2031-10-14', false, false],
      ['phase:cadrage', '2031-10-31', '2031-10-31', true, true],
    ]);
    expect(m.unplanned.map((i) => i.id)).toEqual(['n']);
    expect(m.links).toEqual([
      { id: 'l1', pred: 'a', succ: 'b' },
      { id: 'l2', pred: 'b', succ: 'j' },
    ]);
    // Corrigé avec planning-15 : `why` dit où est l'autre bout. `l5` appartient au projet « q » de son successeur ; écrit dans « p », il viendrait d'un élément supprimé.
    expect(m.external).toEqual([
      { id: 'l3', itemId: 'a', otherRef: 'Q-9', direction: 'pred', why: 'unreadable' },
      { id: 'l5', itemId: 'b', otherRef: null, direction: 'succ', why: null },
    ]);
    expect([...m.otherRefs]).toEqual([['ailleurs', 'Q-9'], ['dehors', 'élément d’un autre projet']]);
    expect(m.cpmLinks).toEqual([{ pred: 'a', succ: 'b' }, { pred: 'b', succ: 'j' }, { pred: 'ailleurs', succ: 'a', external: true }, { pred: 'b', succ: 'dehors', external: true }]);
    // Personne en charge (rôle « responsable », `assigneeOf`) : ses jours servent au calcul.
    expect(m.rows.find((r) => r.id === 'a')?.assignee).toBe('Paule');
    // Annulé : hors du calcul ; sans date : passé au calcul qui l'écarte ; jalon marqué.
    expect([...m.cancelled]).toEqual(['x']);
    expect(m.cpmTasks).toEqual([
      { id: 'a', start: '2031-10-13', end: '2031-10-17', milestone: false, assignee: 'Paule' },
      { id: 'b', start: '2031-10-20', end: '2031-10-24', milestone: false, assignee: null },
      { id: 'j', start: '2031-10-24', end: '2031-10-24', milestone: true, assignee: null },
      { id: 'n', start: null, end: null, milestone: false, assignee: null },
    ]);
  });

  it('le filtre d’affichage ne change pas l’entrée du calcul', () => {
    const a = item('a', 'carte', { debut: '2031-10-13', echeance: '2031-10-17' });
    const b = item('b', 'carte', { debut: '2031-10-20', echeance: '2031-10-24' });
    const m = buildGanttModel({ def, viewItems: [a, b], kept: [b], projectItems: [a, b], links: [link('l1', 'b', 'a')], phases: null });
    expect(m.rows.map((r) => r.id)).toEqual(['b']);
    expect(m.links).toEqual([]);
    expect(m.cpmTasks.map((t) => t.id)).toEqual(['a', 'b']);
    expect(m.cpmLinks).toEqual([{ pred: 'a', succ: 'b' }]);
  });
});

describe('plans d’écriture : clés réelles des rôles, jamais la période complétée', () => {
  const plus = (n: number) => (iso: string) => shiftDays(iso, n);

  it('déplacer : les deux dates écrites, avec les valeurs d’avant', () => {
    const p = planSpan(def, item('a', 'carte', { debut: '2031-10-13', echeance: '2031-10-17' }), { start: '2031-10-15', end: '2031-10-19' });
    expect(p).toEqual({ ok: true, fields: { debut: '2031-10-15', echeance: '2031-10-19' }, before: { debut: '2031-10-13', echeance: '2031-10-17' }, start: '2031-10-15', end: '2031-10-19' });
  });

  it('piège planningSpan : une seule date écrite → une seule date réécrite (le début absent reste absent)', () => {
    const p = planSpan(def, item('a', 'carte', { echeance: '2031-10-17' }), { start: '2031-10-18', end: '2031-10-18' });
    expect(p).toEqual({ ok: true, fields: { echeance: '2031-10-18' }, before: { echeance: '2031-10-17' }, start: '2031-10-18', end: '2031-10-18' });
  });

  it('jalon (rôle échéance) et type à date seule : la date du rôle (dueKeyOf : échéance, sinon date)', () => {
    expect(planSpan(def, item('j', 'jalon', { le: '2031-10-24' }), { start: '2031-10-23', end: '2031-10-23' })).toMatchObject({ ok: true, fields: { le: '2031-10-23' } });
    expect(planSpan(def, item('e', 'evt', { jour: '2031-10-24' }), { start: '2031-10-27', end: '2031-10-27' })).toMatchObject({ ok: true, fields: { jour: '2031-10-27' } });
    expect(planSpan(def, item('z', 'inconnu', {}), null)).toEqual({ ok: false, why: NO_DATE_ROLE });
  });

  it('allonger : seulement avec un rôle début écrit ; la fin ne passe jamais avant le début', () => {
    const a = item('a', 'carte', { debut: '2031-10-13', echeance: '2031-10-17' });
    expect(planResizeEnd(def, a, '2031-10-17', plus(1))).toEqual({ ok: true, fields: { echeance: '2031-10-18' }, before: { echeance: '2031-10-17' }, start: '2031-10-13', end: '2031-10-18' });
    expect(planResizeEnd(def, a, '2031-10-17', plus(-5))).toEqual({ ok: false, why: END_BEFORE_START });
    expect(planResizeEnd(def, item('n', 'note', { pour: '2031-10-17' }), '2031-10-17', plus(1))).toEqual({ ok: false, why: NO_START_ROLE });
    expect(planResizeEnd(def, item('a', 'carte', { echeance: '2031-10-17' }), '2031-10-17', plus(1))).toEqual({ ok: false, why: NO_START_VALUE });
    // Début écrit sans échéance : la fin affichée (= le début) devient l'échéance, l'ancienne valeur est « absente ».
    expect(planResizeEnd(def, item('a', 'carte', { debut: '2031-10-13' }), '2031-10-13', plus(2))).toEqual({ ok: true, fields: { echeance: '2031-10-15' }, before: { echeance: null }, start: '2031-10-13', end: '2031-10-15' });
  });

  it('changer le début : jamais après la fin', () => {
    const a = item('a', 'carte', { debut: '2031-10-13', echeance: '2031-10-17' });
    expect(planResizeStart(def, a, '2031-10-13', '2031-10-17', plus(2))).toEqual({ ok: true, fields: { debut: '2031-10-15' }, before: { debut: '2031-10-13' }, start: '2031-10-15', end: '2031-10-17' });
    expect(planResizeStart(def, a, '2031-10-13', '2031-10-17', plus(5))).toEqual({ ok: false, why: END_BEFORE_START });
    expect(planResizeStart(def, item('n', 'note', { pour: '2031-10-17' }), '2031-10-17', '2031-10-17', plus(-1))).toEqual({ ok: false, why: NO_START_ROLE });
  });
});
