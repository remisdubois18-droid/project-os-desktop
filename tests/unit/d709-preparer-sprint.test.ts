/** D-709, D-710 — calculs de la préparation et de la clôture d'un sprint : ordre du carnet, sprint suivant proposé, éléments laissés à la clôture. */
import { describe, expect, it } from 'vitest';
import { computeBurndown, type BurndownEvent } from '../../src/core/agile/burndown';
import { carriedOver, type CarriedItem } from '../../src/core/agile/carried';
import { arrangeBacklog, nextSprint, openSprints, sprintOf, unfinishedIn } from '../../src/core/agile/plan';
import { computeSprints } from '../../src/core/agile/sprints';
import type { Item } from '../../src/core/contracts/entities';
import { AGILE_BLOCK as config, agileMethod, item } from '../fixtures/bao19/method';

const def = agileMethod();
const sprint = (title: string, state: string, debut?: string, fin?: string) => item('sprint', state, { ...(debut ? { debut } : {}), ...(fin ? { fin } : {}) }, title);
const story = (state: string, points: number | null, inSprint: Item | null, title?: string) => item('histoire', state, { ...(points === null ? {} : { estimation: points }), ...(inSprint ? { sprint: inSprint.id } : {}) }, title);
let seq = 0;
const change = (i: Item, at: string, field: string, before: unknown, after: unknown): BurndownEvent => ({ seq: ++seq, at, action: 'updated', entityId: i.id, changes: [{ field, before, after }], data: null });

describe('ce qui se range', () => {
  const s1 = sprint('Sprint 1', 'en_cours');
  const done = story('terminee', 3, s1);
  const open = story('prete', 5, s1);
  const dropped = story('abandonnee', 8, s1);
  const free = story('prete', 2, null);
  it('non finis d’un sprint et du carnet : ni faits, ni annulés', () => {
    const items = [s1, done, open, dropped, free, { ...story('prete', 1, null), deletedAt: '2026-01-02T00:00:00.000Z' }];
    expect(unfinishedIn(def, config, items, s1.id).map((i) => i.id)).toEqual([open.id]);
    expect(unfinishedIn(def, config, items, null).map((i) => i.id)).toEqual([free.id]);
    expect(sprintOf(config, s1)).toBeNull();
  });
  it('un sprint terminé ou annulé ne reçoit plus rien', () => {
    const all = [s1, sprint('B', 'planifie'), sprint('C', 'termine'), sprint('D', 'annule')];
    expect(openSprints(computeSprints(def, config, all)).map((s) => s.title).sort()).toEqual(['B', 'Sprint 1']);
  });
  it('tri par points, sans points en dernier dans les deux sens ; recherche sans accents, par titre ou référence', () => {
    const [a, b, c] = [story('prete', 5, null, 'Créer un compte'), story('prete', null, null, 'Payer'), story('prete', 1, null, 'Chercher')];
    const by = (reverse: boolean) => arrangeBacklog(def, config, [a, b, c], { query: '', sort: 'points', reverse }).map((i) => i.title);
    expect(by(false)).toEqual(['Chercher', 'Créer un compte', 'Payer']);
    expect(by(true)).toEqual(['Créer un compte', 'Chercher', 'Payer']);
    expect(arrangeBacklog(def, config, [a, b, c], { query: ' creer ', sort: 'rank', reverse: false })).toEqual([a]);
    expect(arrangeBacklog(def, config, [a, b, c], { query: b.ref, sort: 'rank', reverse: false })).toEqual([b]);
  });
});

describe('sprint suivant proposé', () => {
  const next = (...sprints: Item[]) => {
    const summary = computeSprints(def, config, sprints);
    return nextSprint(def, config, summary, summary.sprints[summary.sprints.length - 1]);
  };
  it('numéro suivant, mêmes jours de la semaine, même durée', () => {
    // Du lundi 4 au vendredi 15 janvier 2027 : le suivant va du lundi 18 au vendredi 29.
    expect(next(sprint('Sprint 1', 'en_cours', '2027-01-04', '2027-01-15'))).toEqual({ title: 'Sprint 2', fields: { debut: '2027-01-18', fin: '2027-01-29' } });
  });
  it('sept jours pleins : le suivant commence le lendemain ; un titre déjà pris est sauté', () => {
    expect(next(sprint('Sprint 1', 'termine', '2027-01-04', '2027-01-10'), sprint('Sprint 3', 'planifie'), sprint('Sprint 2', 'en_cours', '2027-01-11', '2027-01-17')).fields).toEqual({ debut: '2027-01-18', fin: '2027-01-24' });
    const s = computeSprints(def, config, [sprint('Sprint 1', 'termine'), sprint('Sprint 2', 'planifie')]);
    expect(nextSprint(def, config, s, s.sprints.find((x) => x.title === 'Sprint 1')).title).toBe('Sprint 3');
  });
  it('le zéro de tête reste', () => {
    expect(next(sprint('2027-S09', 'en_cours')).title).toBe('2027-S10');
    expect(next(sprint('2027-S04', 'en_cours')).title).toBe('2027-S05');
  });
  it('titre sans numéro, dates absentes, premier sprint : rien d’inventé', () => {
    expect(next(sprint('Fondations', 'en_cours'))).toEqual({ title: '', fields: {} });
    expect(nextSprint(def, config, computeSprints(def, config, []), undefined)).toEqual({ title: '', fields: {} });
  });
});

describe('éléments laissés à la clôture (D-710)', () => {
  const at = (h: number) => `2027-01-15T${String(h).padStart(2, '0')}:00:00.000Z`;
  const setup = () => {
    const s1 = sprint('Sprint 1', 'termine', '2027-01-04', '2027-01-15');
    const s2 = sprint('Sprint 2', 'planifie');
    return { s1, s2, closed: change(s1, at(12), 'state', 'en_cours', 'termine') };
  };
  it('« Engagé » garde les points reportés ; « Fait » ne compte que le fini', () => {
    const { s1, s2, closed } = setup();
    const fait = story('terminee', 5, s1);
    const reste = story('en_cours', 3, s2);
    const items = [s1, s2, fait, reste];
    const carried = carriedOver(def, config, items, [closed, change(reste, at(12), 'fields.sprint', s1.id, s2.id)]);
    expect(carried.get(s1.id)?.map((c) => c.item.id)).toEqual([reste.id]);
    const [first] = computeSprints(def, config, items, carried).sprints;
    expect(first).toMatchObject({ committed: 8, completed: 5 });
    expect(first!.carried.map((i) => i.id)).toEqual([reste.id]);
    // Sans l'historique : l'ancien calcul, où tout paraît tenu.
    expect(computeSprints(def, config, items).sprints[0]).toMatchObject({ committed: 5, completed: 5 });
  });
  it('fini plus tard dans le sprint suivant : toujours laissé par le premier', () => {
    const { s1, s2, closed } = setup();
    const later = story('terminee', 3, s2);
    const events = [closed, change(later, at(13), 'fields.sprint', s1.id, s2.id), change(later, at(20), 'state', 'en_cours', 'terminee')];
    expect(carriedOver(def, config, [s1, s2, later], events).get(s1.id)).toHaveLength(1);
  });
  it('ne comptent pas : retiré avant la clôture, déjà fini en partant, revenu depuis, abandonné', () => {
    const { s1, s2, closed } = setup();
    const before = story('prete', 1, null);
    const finished = story('terminee', 1, s2);
    const back = story('prete', 1, s1);
    const dropped = story('abandonnee', 1, s2);
    const events = [
      change(before, at(10), 'fields.sprint', s1.id, null),
      change(finished, at(9), 'state', 'en_cours', 'terminee'),
      closed,
      ...[finished, back, dropped].map((i) => change(i, at(13), 'fields.sprint', s1.id, s2.id)),
      change(back, at(14), 'fields.sprint', s2.id, s1.id),
    ];
    expect(carriedOver(def, config, [s1, s2, before, finished, back, dropped], events).size).toBe(0);
  });
  it('sprint rouvert puis terminé de nouveau : un départ entre les deux ne compte pas ; l’ordre des lignes lues n’y change rien', () => {
    const { s1, s2, closed } = setup();
    const between = story('prete', 2, s2);
    const events = [closed, change(s1, at(14), 'state', 'termine', 'en_cours'), change(between, at(15), 'fields.sprint', s1.id, s2.id), change(s1, at(18), 'state', 'en_cours', 'termine')];
    expect(carriedOver(def, config, [s1, s2, between], [...events].reverse()).size).toBe(0);
  });
  it('de « Terminé » à un autre statut terminé, ou rouvert après un report : ce qui était laissé le reste', () => {
    const { s1, s2, closed } = setup();
    const gone = story('prete', 2, s2);
    const left = [closed, change(gone, at(12), 'fields.sprint', s1.id, s2.id)];
    expect(carriedOver(def, config, [s1, s2, gone], [...left, change(s1, at(15), 'state', 'termine', 'termine')]).get(s1.id)).toHaveLength(1);
    const again = [...left, change(s1, at(15), 'state', 'termine', 'en_cours'), change(s1, at(18), 'state', 'en_cours', 'termine')];
    expect(carriedOver(def, config, [s1, s2, gone], again).get(s1.id)).toHaveLength(1);
  });
  it('sprint encore ouvert : jamais d’élément « laissé »', () => {
    const [s, n] = [sprint('Sprint 1', 'en_cours'), sprint('Sprint 2', 'planifie')];
    const i = story('prete', 2, n);
    expect(carriedOver(def, config, [s, n, i], [change(i, at(13), 'fields.sprint', s.id, n.id)]).size).toBe(0);
  });
  it('« Travail restant » : l’élément reporté reste dû à la fin du sprint', () => {
    const { s1, s2, closed } = setup();
    const reste = { ...story('en_cours', 3, s2), createdAt: '2027-01-01T00:00:00.000Z' };
    const fait = { ...story('terminee', 5, s1), createdAt: '2027-01-01T00:00:00.000Z' };
    const events = [change(fait, '2027-01-08T10:00:00.000Z', 'state', 'en_cours', 'terminee'), closed, change(reste, at(12), 'fields.sprint', s1.id, s2.id)];
    const items = [s1, s2, reste, fait];
    const run = (carried?: CarriedItem[]) => {
      const r = computeBurndown({ def, config, sprint: s1, items, ...(carried ? { carried } : {}), events, today: '2027-01-20', isWorkday: null });
      return [r.total, r.days[0]!.remaining, r.days[r.days.length - 1]!.remaining];
    };
    expect(run(carriedOver(def, config, items, events).get(s1.id))).toEqual([8, 8, 3]);
    expect(run()).toEqual([5, 5, 0]);
  });
});
