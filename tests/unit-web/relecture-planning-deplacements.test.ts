/**
 * Relecture d'ensemble : dates écrites par le recalcul (planning-1), durée gardée depuis un jour chômé (planning-3), report du travail en retard refait
 * sans effet (planning-12), suivantes d'un groupe (planning-13), tâches sans prédécesseur (G-planning-3) et tâches commencées (G-planning-14).
 * Janvier 2027 : vendredi 1, lundis 4, 11, 18, 25. Du lundi au vendredi.
 */
import { describe, expect, it } from 'vitest';
import type { Item, Link } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { shifted, spanUntil } from '../../src/core/domain/link-timing';
import { countWorkdays, createWorkCalendar, type WorkCalendar } from '../../src/core/domain/workdays';
import { fromDayNumber, dayNumber } from '../../src/core/domain/dates';
import { planCalendarMove } from '../../src/renderer/features/projects/calendar-move/calendar-move-plan';
import { buildGanttModel } from '../../src/renderer/features/projects/gantt/gantt-model';
import { proposeReschedule } from '../../src/renderer/features/projects/gantt/gantt-reschedule';
import type { RowDays } from '../../src/renderer/features/projects/gantt/gantt-row-days';
import { dropPlan, shiftPlan, successorWrites, withLink, type ShiftContext } from '../../src/renderer/features/projects/gantt/gantt-shift';
import { planStartAt } from '../../src/renderer/features/projects/views/plan-table-edit';

const team = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
const def = {
  objectTypes: [
    { key: 'carte', label: 'Carte', traits: [], fields: [], roles: { start: 'debut', due: 'fin' }, workflow: 'wf' },
    { key: 'mep', label: 'Mise en service', traits: ['milestone'], fields: [], roles: { start: 'debut', due: 'fin' }, workflow: 'wf' },
    { key: 'jalon', label: 'Jalon', traits: ['milestone'], fields: [], roles: { due: 'le' }, workflow: 'wf' },
  ],
  workflows: [{ key: 'wf', states: [{ key: 'afaire', category: 'todo' }, { key: 'encours', category: 'active' }, { key: 'fini', category: 'done' }, { key: 'annule', category: 'cancelled' }] }],
  phases: [],
} as unknown as MethodDefinition;
const item = (id: string, debut: string | null, fin: string | null, extra: Partial<Item> = {}): Item =>
  ({ id, projectId: 'p', typeKey: 'carte', ref: `A-${id}`, title: id, state: 'afaire', fields: { ...(debut ? { debut } : {}), ...(fin ? { fin } : {}) }, phase: null, parentId: null, rev: 1, deletedAt: null, ...extra }) as unknown as Item;
const dep = (succ: string, pred: string, extra: Partial<Link> = {}): Link => ({ id: `${succ}<${pred}`, projectId: 'p', fromId: succ, toId: pred, kind: 'depends_on', createdAt: '', createdBy: '', ...extra }) as Link;
const ctxOf = (items: Item[], links: Link[] = []): ShiftContext & { parentIds: ReadonlySet<string>; model: ReturnType<typeof buildGanttModel> } => {
  const model = buildGanttModel({ def, viewItems: items, kept: items, projectItems: items, links, phases: null });
  const days: RowDays = { calendar: team, origin: 'jours de l’équipe', mention: null };
  return { def, model, rowDays: new Map(items.map((i) => [i.id, days])), team, projectItemIds: new Set(items.map((i) => i.id)), currentItem: (id) => items.find((i) => i.id === id), refOf: (id) => `A-${id}`, parentIds: model.parentIds };
};
const writesOf = (items: Item[], links: Link[], mode: 'push' | 'asap', today: string | null = null) => {
  const p = proposeReschedule(ctxOf(items, links), mode, today === null ? null : { today });
  if (!p.ok) throw new Error(p.why);
  return Object.fromEntries(p.writes.map((w) => [w.item.id, w.fields]));
};

describe('planning-1 : le recalcul écrit les dates qu’il a montrées', () => {
  it('tâche d’un jour dont le réel est plus long, échéance seule, début seul', () => {
    const real = { actualStart: '2027-01-05', actualEnd: '2027-01-08', percentComplete: 100 };
    const w = writesOf([item('jour', '2027-01-04', '2027-01-04', real), item('due', null, '2027-01-04', real), item('debut', '2027-01-04', null, real)], [], 'push');
    expect(w).toEqual({ jour: { debut: '2027-01-05', fin: '2027-01-08' }, due: { fin: '2027-01-08' }, debut: { debut: '2027-01-05' } });
  });
  it('même faute dans le tableau : début tapé un jour chômé sur une tâche d’un jour', () => {
    const p = planStartAt(def, item('a', '2027-01-04', '2027-01-04'), { start: '2027-01-04', end: '2027-01-04' }, '2027-01-09', team);
    expect(p).toMatchObject({ ok: true, fields: { debut: '2027-01-09', fin: '2027-01-11' } });
  });
});

describe('planning-3 : la durée en jours de travail est gardée, même depuis un jour chômé', () => {
  const samediLundi = item('a', '2027-01-09', '2027-01-11');
  it('Gantt au clavier et à la souris', () => {
    expect(shiftPlan(def, samediLundi, team, 1)).toMatchObject({ fields: { debut: '2027-01-11', fin: '2027-01-11' } });
    expect(dropPlan(def, samediLundi, team, 1)).toMatchObject({ fields: { debut: '2027-01-11', fin: '2027-01-11' } });
    // Une case à gauche depuis le samedi : le vendredi (l'écart en jours de travail est nul, le geste était refusé).
    expect(dropPlan(def, samediLundi, team, -1)).toMatchObject({ fields: { debut: '2027-01-08', fin: '2027-01-08' } });
    expect(shiftPlan(def, item('b', '2027-01-07', '2027-01-10'), team, -1)).toMatchObject({ fields: { debut: '2027-01-06', fin: '2027-01-07' } });
  });
  it('Calendrier : la fin tombe au jour visé, le début est recompté à rebours', () => {
    expect(planCalendarMove(def, samediLundi, '2027-01-12', team)).toMatchObject({ ok: true, fields: { debut: '2027-01-12', fin: '2027-01-12' } });
    expect(planCalendarMove(def, item('b', '2027-01-04', '2027-01-06'), '2027-01-10', team)).toMatchObject({ ok: true, fields: { debut: '2027-01-06', fin: '2027-01-10' } });
  });
  it('suivante repoussée : samedi 16 → mercredi 20 (3 jours) devient mardi 19 → jeudi 21', () => {
    const items = [item('p', '2027-01-14', '2027-01-15'), item('s', '2027-01-16', '2027-01-20')];
    const w = successorWrites(ctxOf(items, [dep('s', 'p')]), { id: 'p', start: '2027-01-15', end: '2027-01-18' });
    expect(w.ok && w.writes.map((x) => [x.days, x.fields])).toEqual([[2, { debut: '2027-01-19', fin: '2027-01-21' }]]);
  });
  it('toute période, tout décalage : durée gardée, début avancé d’autant ; à rebours aussi', () => {
    for (let a = 0; a < 7; a += 1)
      for (let len = 0; len < 12; len += 1)
        for (const k of [-6, -1, 1, 2, 9]) {
          const start = fromDayNumber(dayNumber('2027-03-01') + a);
          const end = fromDayNumber(dayNumber(start) + len);
          const n = Math.max(1, countWorkdays(team, start, end));
          const to = shifted(team, { start, end, milestone: false }, k)!;
          expect([start, end, k, countWorkdays(team, to.start, to.end)]).toEqual([start, end, k, n]);
          expect(k > 0 ? to.start > start : to.start < start).toBe(true);
          const back = spanUntil(team, end, n, false)!;
          expect(countWorkdays(team, back.start, end)).toBe(n);
        }
  });
});

describe('planning-12 : refaire le report du travail en retard ne repousse rien de plus', () => {
  it('deux jours à moitié faits : un jour de reste, une seule fois', () => {
    // Fin prévue le mardi 5 ; le jeudi 7, il reste un jour : le vendredi 8.
    const real = { actualStart: '2027-01-04', percentComplete: 50 };
    expect(writesOf([item('a', '2027-01-04', '2027-01-05', real)], [], 'push', '2027-01-07')).toEqual({ a: { debut: '2027-01-04', fin: '2027-01-08' } });
    expect(writesOf([item('a', '2027-01-04', '2027-01-08', real)], [], 'push', '2027-01-07')).toEqual({});
  });
});

describe('planning-13 : un lien posé sur un groupe vaut pour ses sous-tâches', () => {
  const items = [item('lot', '2027-01-04', '2027-01-08'), item('s1', '2027-01-04', '2027-01-05', { parentId: 'lot' }), item('s2', '2027-01-06', '2027-01-08', { parentId: 'lot' }), item('apres', '2027-01-11', '2027-01-12')];
  it('déplacer la dernière sous-tâche repousse ce qui suit le groupe, comme le recalcul', () => {
    const w = successorWrites(ctxOf(items, [dep('apres', 'lot')]), { id: 's2', start: '2027-01-07', end: '2027-01-11' });
    expect(w.ok && w.writes.map((x) => [x.ref, x.fields])).toEqual([['A-apres', { debut: '2027-01-12', fin: '2027-01-13' }]]);
  });
  it('ce qui précède le groupe repousse ses sous-tâches, jamais les dates propres du parent', () => {
    const avant = item('avant', '2027-01-01', '2027-01-01');
    const w = successorWrites(ctxOf([avant, ...items], [dep('lot', 'avant')]), { id: 'avant', start: '2027-01-04', end: '2027-01-04' });
    expect(w.ok && w.writes.map((x) => [x.ref, x.fields])).toEqual([['A-s1', { debut: '2027-01-05', fin: '2027-01-06' }]]);
  });
  it.each([
    ['ss', '2027-01-06', '2027-01-08', { debut: '2027-01-06', fin: '2027-01-12' }],
    ['sf', '2027-01-14', '2027-01-15', { debut: '2027-01-07', fin: '2027-01-13' }],
  ] as const)('lien « %s » qui part du début d’un groupe : le geste donne les dates du recalcul', (dependencyType, start, end, attendu) => {
    const lot = item('lot', '2027-01-04', '2027-01-08');
    const s1 = item('s1', '2027-01-04', '2027-01-06', { parentId: 'lot' });
    const ap = item('ap', '2027-01-04', '2027-01-08');
    const link = dep('ap', 'lot', { dependencyType });
    const w = successorWrites(ctxOf([lot, s1, ap], [link]), { id: 's1', start, end });
    expect(w.ok && w.writes.map((x) => [x.ref, x.fields])).toEqual([['A-ap', attendu]]);
    expect(writesOf([lot, { ...s1, fields: { debut: start, fin: end } } as Item, ap], [link], 'push')).toEqual({ ap: attendu });
    // Une autre sous-tâche commence encore au même jour : la barre du groupe ne bouge pas, rien à repousser.
    const s2 = item('s2', '2027-01-04', '2027-01-04', { parentId: 'lot' });
    const rien = successorWrites(ctxOf([lot, s1, s2, ap], [link]), { id: 's1', start, end });
    expect(rien.ok && [rien.writes, rien.kept]).toEqual([[], []]);
  });
  it('lien « fin → fin » vers un groupe : non tenu, c’est dit', () => {
    const c = ctxOf([item('ap', '2027-01-04', '2027-01-08'), item('lot', null, null), item('s1', '2027-01-04', '2027-01-05', { parentId: 'lot' })]);
    const w = successorWrites(c, { id: 'ap', start: '2027-01-04', end: '2027-01-08' }, withLink(c.model.cpmLinks, 'ap', 'lot', { type: 'ff' }), { pred: 'ap', succ: 'lot' });
    expect(w.ok && [w.writes, w.kept]).toEqual([[], [{ ref: 'A-lot', why: 'parent' }]]);
  });
  it('lien ajouté vers un groupe : seules ses sous-tâches sont vues, pas les autres suivantes', () => {
    const avant = item('avant', '2027-01-04', '2027-01-11');
    const c = ctxOf([avant, ...items], [dep('apres', 'avant')]);
    const w = successorWrites(c, { id: 'avant', start: '2027-01-04', end: '2027-01-05' }, withLink(c.model.cpmLinks, 'avant', 'lot', {}), { pred: 'avant', succ: 'lot' });
    expect(w.ok && w.writes.map((x) => x.ref)).toEqual(['A-s1']);
  });
});

describe('mêmes tâches tenues par un geste et par le recalcul', () => {
  it('G-planning-14 : une suivante commencée (statut ou début réel) ne bouge pas, et c’est dit', () => {
    const items = [item('p', '2027-01-04', '2027-01-05'), item('statut', '2027-01-06', '2027-01-07', { state: 'encours' }), item('reel', '2027-01-06', '2027-01-07', { actualStart: '2027-01-06' })];
    const w = successorWrites(ctxOf(items, [dep('statut', 'p'), dep('reel', 'p')]), { id: 'p', start: '2027-01-05', end: '2027-01-06' });
    expect(w.ok && [w.writes, w.kept]).toEqual([[], [{ ref: 'A-statut', why: 'started' }, { ref: 'A-reel', why: 'started' }]]);
  });
  it('G-planning-3 : « dès que possible » laisse à sa date une tâche sans prédécesseur, avance celle qui en a un', () => {
    const items = [item('p', '2027-01-04', '2027-01-05'), item('s', '2027-01-20', '2027-01-21'), item('seule', '2027-01-25', '2027-01-26')];
    expect(writesOf(items, [dep('s', 'p')], 'asap')).toEqual({ s: { debut: '2027-01-06', fin: '2027-01-07' } });
  });
  it('« dès que possible » : un lien vers une tâche annulée ou sans dates ne fait pas avancer', () => {
    const s = item('s', '2027-01-20', '2027-01-21');
    const autre = item('a', '2027-01-04', '2027-01-05');
    expect(writesOf([autre, item('p', '2027-01-04', '2027-01-05', { state: 'annule' }), s], [dep('s', 'p')], 'asap')).toEqual({});
    expect(writesOf([autre, item('p', null, null), s], [dep('s', 'p')], 'asap')).toEqual({});
    // Un parent sans dates propres compte par ses sous-tâches.
    expect(writesOf([item('p', null, null), item('a', '2027-01-04', '2027-01-05', { parentId: 'p' }), s], [dep('s', 'p')], 'asap')).toEqual({ s: { debut: '2027-01-06', fin: '2027-01-07' } });
  });
  it('un jalon qui a aussi un début garde sa durée : clavier, souris, recalcul, comme dans le Calendrier', () => {
    const m = item('m', '2027-01-04', '2027-01-08', { typeKey: 'mep' });
    const attendu = { debut: '2027-01-05', fin: '2027-01-11' };
    expect(shiftPlan(def, m, team, 1)).toMatchObject({ fields: attendu });
    expect(dropPlan(def, m, team, 3)).toMatchObject({ fields: attendu });
    expect(planCalendarMove(def, m, '2027-01-11', team)).toMatchObject({ fields: attendu });
    expect(writesOf([item('p', '2027-01-07', '2027-01-11'), m], [dep('m', 'p')], 'push')).toEqual({ m: attendu });
    expect(dropPlan(def, m, null, 1)).toMatchObject({ fields: { debut: '2027-01-05', fin: '2027-01-09' } });
  });
  it('une suivante repoussée après sa date limite : c’est dit', () => {
    const items = [item('p', '2027-01-04', '2027-01-05'), item('s', '2027-01-06', '2027-01-07', { deadline: '2027-01-07' })];
    const w = successorWrites(ctxOf(items, [dep('s', 'p')]), { id: 'p', start: '2027-01-05', end: '2027-01-06' });
    expect(w.ok && w.note).toBe('Attention : A-s dépasse sa date limite (07/01/2027).');
  });
});

// Personne qui ne travaille pas le vendredi ; octobre 2031 : jeudi 16, vendredi 17, lundi 20 (repris de bao3-relance1).
const vendrediChome = createWorkCalendar({ weekdays: [1, 2, 3, 4] });
const barre = (debut: string, fin: string) => ({ id: 'a', typeKey: 'carte', fields: { debut, fin } }) as unknown as Item;
const depose = (cal: WorkCalendar | null, debut: string, fin: string, diff: number) => {
  const p = dropPlan(def, barre(debut, fin), cal, diff);
  return p.ok ? [p.fields.debut, p.fields.fin] : p.why;
};

describe('dépose à la souris sur les jours de travail de la personne', () => {
  it('une case vers la droite depuis le jeudi : le vendredi chômé est sauté, la barre va au lundi', () => {
    // Deux jours de travail (jeudi 16, lundi 20), gardés : lundi 20 et mardi 21.
    expect(depose(vendrediChome, '2031-10-16', '2031-10-20', 1)).toEqual(['2031-10-20', '2031-10-21']);
  });

  it('vers la gauche : la case visée non travaillée ramène au jour de travail précédent', () => {
    // Depuis le lundi 20, trois cases à gauche : vendredi 17 (chômé) → jeudi 16 ; deux jours gardés.
    expect(depose(vendrediChome, '2031-10-20', '2031-10-21', -3)).toEqual(['2031-10-16', '2031-10-20']);
  });

  it('deux cases sur des jours travaillés : deux jours de travail', () => {
    expect(depose(vendrediChome, '2031-10-13', '2031-10-13', 2)).toEqual(['2031-10-15', '2031-10-15']);
  });

  it('sans calendrier : jours du calendrier, comme avant', () => {
    expect(depose(null, '2031-10-16', '2031-10-16', 1)).toEqual(['2031-10-17', '2031-10-17']);
  });
});
