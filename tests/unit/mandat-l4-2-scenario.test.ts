/**
 * Mandat D-288, tranche l4-2 (L4.9-b, L4.9-c, L4.9-d, L4.9-f, EXT-C-b) — moteur de simulation d'un arbitrage de charge entre projets, règles pures.
 *
 * Situation 08 du mandat (données fictives) : Claire, 4 j de capacité partagée par semaine, a 3 j sur « École Jaurès » et 3 j sur « École Ferry »
 * la semaine du 7 décembre 2026 → 6 j, surcharge de 2 j. On compare un report (l'élément de Ferry repoussé d'une semaine de travail, sa suivante
 * repoussée avec lui) et une réaffectation (à Paul) ; puis la reprise d'un reste en retard (extension C : 4 j, 3 j prévus, 2 j en retard →
 * reprise cette semaine = 1 j de surcharge). Rien n'est écrit : les éléments donnés restent identiques.
 */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item, Project } from '../../src/core/contracts/entities';
import type { SharedCapacity, WorkloadScenarioRequest } from '../../src/core/contracts/api/portfolio';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { computeWorkloadDetailed, resolveFinanceConfig, withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import { computeSharedWorkload } from '../../src/core/portfolio';
import { SCENARIO_NOTHING_WRITTEN, SCENARIO_UNKNOWN_ITEM, simulateWorkloadScenario, type WorkloadScenarioBase } from '../../src/core/portfolio/workload-scenario';
import { itemDates, lateItems, type ReplanCandidate } from '../../src/core/timesheets';

const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.l4-2.simulation', version: '1.0.0' });
let seq = 0;
function action(projectId: string, title: string, fields: FieldValues, over: Partial<Item> = {}): Item {
  seq++;
  return { id: `id-${seq}`, projectId, typeKey: 'action', ref: `A-${seq}`, title, state: 'a_faire', fields, provenance: { kind: 'manual' }, rev: 1, createdAt: '2026-01-01T00:00:00Z', createdBy: 't', updatedAt: '2026-01-01T00:00:00Z', updatedBy: 't', deletedAt: null, ...over } as unknown as Item;
}
const jaures = { id: 'pj', name: 'École Jaurès' } as unknown as Project;
const ferry = { id: 'pf', name: 'École Ferry' } as unknown as Project;
/** Mercredi 9 décembre 2026 : semaine du lundi 7 au dimanche 13, sans jour férié. */
const TODAY = '2026-12-09';
const W1 = '2026-12-07';
const W2 = '2026-12-14';
const W3 = '2026-12-21';
const caps = (entries: [string, number][]): SharedCapacity[] => entries.map(([resource, capacity]) => ({ resource, unit: 'j', period: 'week', capacity, updatedAt: '', updatedBy: '' }));

function situation08() {
  const cablage = action('pj', 'Câblage', { responsable: 'Claire', charge: 3, debut: W1, echeance: '2026-12-11' });
  const baies = action('pf', 'Baies', { responsable: 'Claire', charge: 3, debut: W1, echeance: '2026-12-11' });
  const recette = action('pf', 'Recette des baies', { responsable: 'Claire', charge: 1, debut: '2026-12-14', echeance: '2026-12-15' });
  const ancien = action('pj', 'Ancien relevé', { responsable: 'Claire', charge: 2, echeance: '2026-11-27' });
  const sansDebut = action('pj', 'Sans début', { responsable: 'Claire', charge: 0.5, echeance: '2026-12-10' });
  const base: WorkloadScenarioBase = {
    projects: [
      { project: jaures, def, items: [cablage, ancien, sansDebut] },
      { project: ferry, def, items: [baies, recette] },
    ],
    period: 'week',
    capacities: caps([
      ['Claire', 4],
      ['Paul', 4],
    ]),
    includeClosed: false,
    asOf: TODAY,
    // « Recette des baies » dépend de « Baies » (fin → début), dans le même projet.
    links: [{ pred: baies.id, succ: recette.id }],
  };
  return { base, cablage, baies, recette, ancien, sansDebut };
}
const ask = (changes: WorkloadScenarioRequest['options'][number]['changes'], second?: WorkloadScenarioRequest['options'][number]['changes']): WorkloadScenarioRequest => ({
  resource: 'Claire',
  unit: 'j',
  options: second ? [{ changes }, { changes: second }] : [{ changes }],
});
const loadsOf = (person: { periods: { period: string; loads: number[] }[] }, period: string) => person.periods.find((p) => p.period === period)?.loads;

describe('mandat-l4-2 — situation 08 : report et réaffectation comparés à l’état actuel', () => {
  it('état actuel : 6 j la semaine du 07/12 pour 4 j de capacité (2 j de surcharge), 2 j en retard', () => {
    const { base } = situation08();
    const r = simulateWorkloadScenario(base, ask([]));
    const claire = r.persons[0]!;
    expect(claire.resource).toBe('Claire');
    expect(claire.figures[0]).toMatchObject({ capacity: 4, late: 2, overloadedPeriods: 1, overload: 2.5 });
    expect(claire.figures[0]!.current).toEqual({ label: 'Semaine du 07/12/2026', load: 6.5, capacity: 4, available: -2.5 });
    expect(r.alerts).toBe(1);
  });

  it('report de « Baies » de 5 jours de travail : la semaine du 07/12 redescend, la suivante est repoussée avec lui, la fin de Ferry recule', () => {
    const { base, baies, recette } = situation08();
    const r = simulateWorkloadScenario(base, ask([{ kind: 'postpone', itemId: baies.id, workdays: 5 }]));
    const claire = r.persons[0]!;
    expect(loadsOf(claire, W1)).toEqual([6.5, 3.5]);
    expect(loadsOf(claire, W2)).toEqual([1, 3]);
    expect(loadsOf(claire, W3)).toEqual([0, 1]);
    expect(claire.figures[1]!.current).toMatchObject({ load: 3.5, available: 0.5 });
    expect(claire.figures[1]!.overloadedPeriods).toBe(0);
    const opt = r.options[0]!;
    expect(opt.refused).toEqual([]);
    expect(opt.alerts).toBe(0);
    const pf = opt.projects.find((p) => p.projectId === 'pf')!;
    expect(pf.endBefore).toBe('2026-12-15');
    expect(pf.endAfter).toBe('2026-12-22');
    expect(pf.moves.map((m) => [m.itemId, m.role, m.after.start, m.after.end])).toEqual([
      [baies.id, 'lead', '2026-12-14', '2026-12-18'],
      [recette.id, 'follower', '2026-12-21', '2026-12-22'],
    ]);
    expect(opt.applied[0]!.text).toContain('repoussé de 5 jours de travail, du 14/12/2026 au 18/12/2026');
  });

  it('réaffectation de « Baies » à Paul : la charge passe sur Paul (même semaine), Claire n’est plus en surcharge', () => {
    const { base, baies } = situation08();
    const r = simulateWorkloadScenario(base, ask([{ kind: 'reassign', itemId: baies.id, to: 'Paul' }]));
    const [claire, paul] = r.persons;
    expect(paul!.resource).toBe('Paul');
    expect(loadsOf(claire!, W1)).toEqual([6.5, 3.5]);
    expect(loadsOf(paul!, W1)).toEqual([0, 3]);
    expect(paul!.figures[1]!.current).toMatchObject({ load: 3, capacity: 4, available: 1 });
    expect(r.options[0]!.projects[0]!.moves[0]).toMatchObject({ resourceBefore: 'Claire', resourceAfter: 'Paul' });
  });

  it('renfort de Paul pour 50 % : 1,5 j chacun, Claire garde 0,5 j de surcharge', () => {
    const { base, baies } = situation08();
    const r = simulateWorkloadScenario(base, ask([{ kind: 'reassign', itemId: baies.id, to: 'Paul', percent: 50 }]));
    const [claire, paul] = r.persons;
    expect(loadsOf(claire!, W1)).toEqual([6.5, 5]);
    expect(loadsOf(paul!, W1)).toEqual([0, 1.5]);
    expect(claire!.figures[1]!.overload).toBe(1);
  });

  it('deux scénarios côte à côte : état actuel, report, réaffectation (mêmes personnes, même ordre)', () => {
    const { base, baies } = situation08();
    const r = simulateWorkloadScenario(base, ask([{ kind: 'postpone', itemId: baies.id, workdays: 5 }], [{ kind: 'reassign', itemId: baies.id, to: 'Paul' }]));
    expect(r.options).toHaveLength(2);
    expect(r.persons.map((p) => p.resource)).toEqual(['Claire', 'Paul']);
    expect(r.persons[0]!.figures.map((f) => f.current?.load)).toEqual([6.5, 3.5, 3.5]);
    expect(r.persons[1]!.figures.map((f) => f.current?.load)).toEqual([0, 0, 3]);
    expect(r.explanations[0]).toBe(SCENARIO_NOTHING_WRITTEN);
  });
});

describe('mandat-l4-2 — L4.9-d : jalon repoussé et élément d’un autre projet touché', () => {
  it('report de « Baies » : la réunion (jalon) qui en dépend est repoussée et dite « jalon » ; l’action de Jaurès liée à « Baies » est signalée, non déplacée', () => {
    const { base, baies, cablage } = situation08();
    const point = { ...action('pf', 'Point d’étape des baies', { date_reunion: '2026-12-11' }), typeKey: 'reunion', state: 'planifiee' } as Item;
    const withLinks: WorkloadScenarioBase = {
      ...base,
      projects: base.projects.map((p) => (p.project.id === 'pf' ? { ...p, items: [...p.items, point] } : p)),
      // Le jalon dépend de « Baies » (même projet) ; « Câblage » (École Jaurès) dépend de « Baies » : lien vers un autre projet.
      links: [...(base.links ?? []), { pred: baies.id, succ: point.id }, { pred: baies.id, succ: cablage.id }],
    };
    const r = simulateWorkloadScenario(withLinks, ask([{ kind: 'postpone', itemId: baies.id, workdays: 5 }]));
    const opt = r.options[0]!;
    expect(opt.refused).toEqual([]);
    const pf = opt.projects.find((p) => p.projectId === 'pf')!;
    const milestone = pf.moves.find((m) => m.itemId === point.id)!;
    expect(milestone.role).toBe('milestone');
    expect(milestone.text).toMatch(/^jalon repoussé de /);
    expect(milestone.before).toEqual({ start: '2026-12-11', end: '2026-12-11' });
    expect(milestone.after.end! > '2026-12-11').toBe(true);
    // L'élément de l'autre projet n'est pas déplacé : il est signalé « touché, à vérifier » dans son projet.
    const pj = opt.projects.find((p) => p.projectId === 'pj')!;
    expect(pj.moves).toEqual([]);
    expect(pj.affected.map((a) => a.itemId)).toEqual([cablage.id]);
    expect(pj.affected[0]!.text).toContain('un lien vers un autre projet n’est jamais suivi');
    expect(pj.affected[0]!.text).toContain('à vérifier');
    expect(pj.endAfter).toBe(pj.endBefore);
  });
});

describe('mandat-l4-2 — extension C : reprise du retard (EXT-C-b)', () => {
  it('recette : 4 j de capacité, 3 j prévus, 2 j en retard → reprise cette semaine = 1 j de surcharge ; rien n’est écrit', () => {
    const prevu = action('pj', 'Câblage', { responsable: 'Claire', charge: 3, echeance: TODAY });
    const retard = action('pj', 'Ancien', { responsable: 'Claire', charge: 2, echeance: '2026-11-27' });
    const items = [prevu, retard];
    const frozen = JSON.stringify(items);
    const base: WorkloadScenarioBase = { projects: [{ project: jaures, def, items }], period: 'week', capacities: caps([['Claire', 4]]), includeClosed: false, asOf: TODAY };
    const r = simulateWorkloadScenario(base, ask([{ kind: 'catchUp', itemId: retard.id, periods: 1 }]));
    const claire = r.persons[0]!;
    expect(claire.figures[0]!.current).toMatchObject({ load: 3, capacity: 4, available: 1 });
    expect(claire.figures[0]!.late).toBe(2);
    expect(claire.figures[1]!.current).toMatchObject({ load: 5, capacity: 4, available: -1 });
    expect(claire.figures[1]!.late).toBe(0);
    expect(r.options[0]!.projects[0]!.moves[0]).toMatchObject({ itemId: retard.id, before: { start: null, end: '2026-11-27' }, after: { start: TODAY, end: '2026-12-11' } });
    // Lecture seule : les éléments donnés sont identiques, octet pour octet.
    expect(JSON.stringify(items)).toBe(frozen);
    // Candidats : le reste en retard d'abord.
    expect(r.candidates.map((c) => [c.title, c.load, c.late])).toEqual([
      ['Ancien', 2, true],
      ['Câblage', 3, false],
    ]);
  });

  it('reprise sur deux semaines : 2 j répartis sur 8 jours de travail (0,75 j cette semaine, 1,25 j la suivante)', () => {
    const { base, ancien } = situation08();
    const r = simulateWorkloadScenario(base, ask([{ kind: 'catchUp', itemId: ancien.id, periods: 2 }]));
    const claire = r.persons[0]!;
    expect(loadsOf(claire, W1)).toEqual([6.5, 7.25]);
    expect(loadsOf(claire, W2)).toEqual([1, 2.25]);
  });
});

describe('mandat-l4-2 — refus et panne : la simulation dit pourquoi, sans rien inventer', () => {
  it('élément inconnu (ou non lu), reprise d’un élément qui n’est pas en retard, report sans début, même personne', () => {
    const { base, cablage, sansDebut, baies } = situation08();
    const r = simulateWorkloadScenario(
      base,
      ask([
        { kind: 'postpone', itemId: 'inconnu', workdays: 2 },
        { kind: 'catchUp', itemId: cablage.id, periods: 1 },
        { kind: 'postpone', itemId: sansDebut.id, workdays: 2 },
        { kind: 'reassign', itemId: baies.id, to: ' Claire ' },
      ]),
    );
    const opt = r.options[0]!;
    expect(opt.applied).toEqual([]);
    expect(opt.refused.map((x) => x.index)).toEqual([0, 1, 2, 3]);
    expect(opt.refused[0]!.text).toBe(`Changement 1 non simulé : ${SCENARIO_UNKNOWN_ITEM}.`);
    expect(opt.refused[1]!.text).toContain('n’est pas en retard');
    expect(opt.refused[2]!.text).toContain('sans début ou sans fin');
    expect(opt.refused[3]!.text).toContain('déjà la personne visée');
    // Rien ne change : l'état simulé est l'état actuel.
    expect(r.persons[0]!.figures[1]).toEqual(r.persons[0]!.figures[0]);
  });

  it('reprise d’un élément sans date (reste non planifié qui n’est pas en retard) : refusée, la charge ne bouge pas', () => {
    const { base, sansDate } = (() => {
      const s = situation08();
      const sansDate = action('pj', 'Sans date', { responsable: 'Claire', charge: 1.5 });
      return { base: { ...s.base, projects: s.base.projects.map((p) => (p.project.id === 'pj' ? { ...p, items: [...p.items, sansDate] } : p)) }, sansDate };
    })();
    const shared = computeSharedWorkload(base.projects, 'week', base.capacities, false, undefined, null, TODAY);
    // Le reste sans date est bien non planifié, mais pas en retard.
    const row = shared.groups[0]!.unscheduled.find((x) => x.itemId === sansDate.id);
    expect(row?.load).toBe(1.5);
    expect(row?.late).toBeFalsy();
    const r = simulateWorkloadScenario(base, ask([{ kind: 'catchUp', itemId: sansDate.id, periods: 1 }]), shared);
    const opt = r.options[0]!;
    expect(opt.applied).toEqual([]);
    expect(opt.refused[0]!.text).toContain('n’est pas en retard');
    expect(r.persons[0]!.figures[1]).toEqual(r.persons[0]!.figures[0]);
  });

  it('sans le jour du serveur, la reprise est refusée (aucune règle du retard)', () => {
    const { base, ancien } = situation08();
    const r = simulateWorkloadScenario({ ...base, asOf: null }, ask([{ kind: 'catchUp', itemId: ancien.id, periods: 1 }]));
    expect(r.options[0]!.refused[0]!.text).toContain('jour du serveur inconnu');
  });

  it('élément déjà commencé dont le report pousse une suivante : simulé, avec le rappel de ce que le report repousse (D-274)', () => {
    const { base, baies } = situation08();
    const started = { ...base, projects: base.projects.map((p) => ({ ...p, items: p.items.map((i) => (i.id === baies.id ? { ...i, state: 'en_cours' } : i)) })) };
    const r = simulateWorkloadScenario(started, ask([{ kind: 'postpone', itemId: baies.id, workdays: 5 }]));
    expect(r.options[0]!.applied[0]!.warning).toBe('Élément déjà commencé : ce report repousse d’autres tâches ou la fin du projet.');
  });

  it('jours du calendrier (jours de travail non lus) : aucun report en jours de travail', () => {
    const { base, baies } = situation08();
    const r = simulateWorkloadScenario({ ...base, days: null }, ask([{ kind: 'postpone', itemId: baies.id, workdays: 5 }]));
    expect(r.options[0]!.refused[0]!.text).toContain('jours de travail non lus');
  });
});

describe('mandat-l4-2 — une seule règle « en retard » (charge et « À replanifier »)', () => {
  it('les éléments en retard de la charge (`computeWorkloadDetailed`) sont ceux d’« À replanifier » (`lateItems`) sur les mêmes cas', () => {
    const cases: { fields: FieldValues; state?: string }[] = [
      { fields: { responsable: 'Claire', charge: 2, echeance: '2026-12-08' } },
      { fields: { responsable: 'Claire', charge: 2, echeance: TODAY } },
      { fields: { responsable: 'Claire', charge: 2, debut: '2026-12-01' } },
      { fields: { responsable: 'Claire', charge: 2, debut: '2026-11-20', echeance: '2026-12-15' } },
      { fields: { responsable: 'Claire', charge: 2 } },
      { fields: { responsable: 'Claire', charge: 2, echeance: '2026-11-02' }, state: 'terminee' },
      { fields: { responsable: 'Claire', charge: 2, echeance: '2026-11-02' }, state: 'annulee' },
      { fields: { responsable: 'Claire', charge: 0, echeance: '2026-11-02' } },
      { fields: { responsable: 'Claire', charge: 2, echeance: '0999-12-31' } },
    ];
    const items = cases.map((c, i) => action('pj', `Cas ${i + 1}`, c.fields, c.state ? { state: c.state } : {}));
    const charge = computeWorkloadDetailed(def, resolveFinanceConfig(def), items, {}, undefined, null, null, { asOf: TODAY, byItem: new Map() }).lateItems;
    const status = (i: Item) => (i.state === 'terminee' ? 'done' : i.state === 'annulee' ? 'cancelled' : 'open') as ReplanCandidate['status'];
    // Dates lues comme l'onglet « Temps » les lit (`itemDates` : champs de la charge, bornes de `usableDate`).
    const workload = resolveFinanceConfig(def).config!.workload!;
    const rows: ReplanCandidate[] = items.map((i) => ({
      itemId: i.id,
      ref: i.ref,
      title: i.title,
      status: status(i),
      remaining: typeof i.fields.charge === 'number' && status(i) === 'open' ? i.fields.charge : null,
      ...itemDates(def, workload, i),
    }));
    const replan = lateItems(rows, TODAY).map((r) => r.itemId);
    expect(replan).toEqual(items.filter((i) => charge.has(i.id)).map((i) => i.id));
    expect(replan.map((id) => items.find((i) => i.id === id)!.title)).toEqual(['Cas 1', 'Cas 3']);
  });

  it('la simulation lit le retard dans la charge partagée (même règle) : la reprise n’accepte que ce que la liste « En retard » montre', () => {
    const { base, ancien } = situation08();
    const shared = computeSharedWorkload(base.projects, 'week', base.capacities, false, undefined, null, TODAY);
    expect(shared.groups[0]!.unscheduled.filter((x) => x.late).map((x) => x.itemId)).toEqual([ancien.id]);
    const r = simulateWorkloadScenario(base, ask([{ kind: 'catchUp', itemId: ancien.id, periods: 1 }]), shared);
    expect(r.options[0]!.applied).toHaveLength(1);
  });
});
