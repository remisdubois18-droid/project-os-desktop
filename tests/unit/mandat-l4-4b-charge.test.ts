/**
 * Mandat D-288, tranche l4-4b (situation 10 ; S10-b, reste de l4-4) — charge de chaque personne après un glissement inter-projets, en lecture seule.
 *
 * Une seule règle du glissement : les dates sont celles du plan de `simulateDependencySlip` (liens entre projets suivis) ; elles sont données au
 * moteur de la simulation de charge par un changement `slip` (ajout au contrat), qui les écrit dans sa copie (`writeSpan`) et recalcule la charge
 * partagée par la règle existante. Jamais recalculées par `postpone`, qui ne suit pas les liens entre projets. Rien n'est écrit (`writes` vide).
 *
 * Situation (données fictives, octobre 2031, aucun jour férié) : au « Réseau », la « Fibre » (R-1, Marc, 5 j dont 40 % pour Sophie) du lundi 13 au
 * vendredi 17 ; à « École Ferry », les « Baies » (F-1, Claire, 5 j) du 20 au 24 en dépendent, puis la « Mise en service » (F-2, Paul, 2 j) du 27 au
 * 28 ; à « École Jaurès », le « Câblage » (J-1, Claire, 4 j, sans lien) du 27 au 30. Claire : 5 j de capacité partagée par semaine. La Fibre glisse
 * de 2 jours de travail : les Baies passent du 22 au 28, Claire passe de 4 j à 6 j la semaine du 27 (surcharge).
 */
import { describe, expect, it } from 'vitest';
import { portfolioParams, SLIP_SCENARIO_MAX_MOVES, type SharedCapacity, type WorkloadScenarioRequest, type WorkloadScenarioSlipChange } from '../../src/core/contracts/api/portfolio';
import type { Item, Project } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { SHIFT_MAX } from '../../src/core/domain/successor-shift';
import { calendarFor } from '../../src/core/domain/workcal-resolve';
import { withRecommendedFinance } from '../../src/core/finance';
// Base figée sans budget : la 1.12.0 en porte un, que l'exemple recommandé ne remplace pas (D-393).
import { simpleMethod_1_11_0 as simpleMethod } from '../../src/core/methods/builtin';
import { computeSharedWorkload } from '../../src/core/portfolio';
import * as slip from '../../src/core/portfolio/dependency-slip';
import { simulateDependencySlip, slipCarriedLoad, type SlipDays, type SlipInput, type SlipLinkInput, type SlipResult } from '../../src/core/portfolio/dependency-slip';
import { simulateWorkloadScenario, type WorkloadScenarioBase } from '../../src/core/portfolio/workload-scenario';
import type { WorkloadProjectInput } from '../../src/core/portfolio/workload';

const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.l4-4b.charge', version: '1.0.0' });
/** Même méthode, charge comptée en heures : une autre unité (jamais additionnée). */
const defH: MethodDefinition = (() => {
  const d = structuredClone(def);
  d.key = 'test.l4-4b.heures';
  (d.modules!.finance as { workload: { unit: string } }).workload.unit = 'h';
  return d;
})();
const team = calendarFor(null, { team: null, people: [], project: null }).calendar;
const project = (id: string, name: string) => ({ id, name, status: 'active' }) as Project;
const RESEAU = project('p-reseau', 'Réseau');
const FERRY = project('p-ferry', 'École Ferry');
const JAURES = project('p-jaures', 'École Jaurès');
const PASTEUR = project('p-pasteur', 'École Pasteur');

const action = (id: string, projectId: string, ref: string, title: string, fields: Record<string, string | number>): Item =>
  ({
    id,
    projectId,
    typeKey: 'action',
    ref,
    title,
    state: 'a_faire',
    fields,
    phase: null,
    rev: 1,
    deletedAt: null,
    createdAt: '2031-10-01T08:00:00.000Z',
    createdBy: 'Camille',
    updatedAt: '2031-10-01T08:00:00.000Z',
    updatedBy: 'Camille',
  }) as unknown as Item;
let linkSeq = 0;
const dep = (succ: Item, pred: Item): SlipLinkInput => ({ id: `lien-${++linkSeq}`, projectId: succ.projectId, pred: pred.id, succ: succ.id, createdAt: '2031-10-02T09:30:00.000Z', createdBy: 'Camille Martin' });
const days = (items: readonly Item[]) => new Map<string, SlipDays>(items.map((i) => [i.id, { calendar: team!, mention: null }]));
const W13 = '2031-10-13';
const W20 = '2031-10-20';
const W27 = '2031-10-27';

function situation(withPasteur = false) {
  const fibre = action('fibre', RESEAU.id, 'R-1', 'Fibre', { responsable: 'Marc', charge: 5, debut: '2031-10-13', echeance: '2031-10-17' });
  const baies = action('baies', FERRY.id, 'F-1', 'Baies', { responsable: 'Claire', charge: 5, debut: '2031-10-20', echeance: '2031-10-24' });
  const mes = action('mes', FERRY.id, 'F-2', 'Mise en service', { responsable: 'Paul', charge: 2, debut: '2031-10-27', echeance: '2031-10-28' });
  const cablage = action('cablage', JAURES.id, 'J-1', 'Câblage', { responsable: 'Claire', charge: 4, debut: '2031-10-27', echeance: '2031-10-30' });
  const pose = action('pose', PASTEUR.id, 'P-1', 'Pose des prises', { responsable: 'Lucie', charge: 8, debut: '2031-10-20', echeance: '2031-10-20' });
  const held: [Project, MethodDefinition, Item[]][] = [
    [RESEAU, def, [fibre]],
    [FERRY, def, [baies, mes]],
    [JAURES, def, [cablage]],
    ...(withPasteur ? ([[PASTEUR, defH, [pose]]] as [Project, MethodDefinition, Item[]][]) : []),
  ];
  const links = [dep(baies, fibre), dep(mes, baies), ...(withPasteur ? [dep(pose, fibre)] : [])];
  const slipInput: SlipInput = { startId: fibre.id, workdays: 2, projects: held.map(([p, d, items]) => ({ project: p, def: d, items, days: days(items) })), links };
  // Fibre : 40 % de sa charge pour Sophie (part d'affectation), le reste pour Marc.
  const projects: WorkloadProjectInput[] = held.map(([p, d, items]) => ({ project: p, def: d, items, ...(p.id === RESEAU.id ? { assignments: new Map([[fibre.id, [{ resource: 'Sophie', percent: 40 }]]]) } : {}) }));
  const capacities: SharedCapacity[] = [{ resource: 'Claire', unit: 'j', period: 'week', capacity: 5, updatedAt: '', updatedBy: '' }];
  const base: WorkloadScenarioBase = { projects, period: 'week', capacities, includeClosed: false, asOf: '2031-10-08' };
  const today = computeSharedWorkload(projects, 'week', capacities, false, undefined, null, '2031-10-08');
  return { fibre, baies, mes, cablage, pose, slipInput, base, today };
}
const ok = (r: SlipResult) => {
  if (r.status !== 'ok') throw new Error(`refusé : ${r.text}`);
  return r;
};
const slipChange = (req: WorkloadScenarioRequest) => req.options[0]!.changes.find((c): c is WorkloadScenarioSlipChange => c.kind === 'slip')!;
const loads = (r: ReturnType<typeof simulateWorkloadScenario>, who: string, period: string) => r.persons.find((p) => p.resource === who)?.periods.find((p) => p.period === period);

describe('mandat-l4-4b — contrat : changement `slip` (ajout seul)', () => {
  const params = portfolioParams['portfolio.workload'];
  const ask = (moves: unknown[]) => ({ period: 'week', scenario: { resource: 'Claire', unit: 'j', options: [{ changes: [{ kind: 'slip', moves }] }] } });
  const move = (k: number) => ({ itemId: `e-${k}`, start: '2031-10-15', end: '2031-10-21' });
  it(`accepte de 1 à SHIFT_MAX + 1 (${SHIFT_MAX + 1}) déplacements ; refuse 0 et ${SHIFT_MAX + 2}`, () => {
    expect(SLIP_SCENARIO_MAX_MOVES).toBe(SHIFT_MAX + 1);
    expect(params.safeParse(ask([move(0)])).success).toBe(true);
    expect(params.safeParse(ask(Array.from({ length: SHIFT_MAX + 1 }, (_, k) => move(k)))).success).toBe(true);
    expect(params.safeParse(ask([])).success).toBe(false);
    expect(params.safeParse(ask(Array.from({ length: SHIFT_MAX + 2 }, (_, k) => move(k)))).success).toBe(false);
  });
  it('dates AAAA-MM-JJ ou nulles ; aucun champ de plus', () => {
    expect(params.safeParse(ask([{ itemId: 'x', start: null, end: '2031-10-21' }])).success).toBe(true);
    expect(params.safeParse(ask([{ itemId: 'x', start: '21/10/2031', end: null }])).success).toBe(false);
    expect(params.safeParse(ask([{ itemId: 'x', start: null, end: null, workdays: 2 }])).success).toBe(false);
    expect(params.safeParse(ask([{ itemId: '', start: null, end: null }])).success).toBe(false);
  });
});

describe('mandat-l4-4b — demandes construites sur le plan du glissement', () => {
  it('une demande pour l’unité « j », pour la personne qui porte le plus des éléments déplacés (Claire), aux dates du plan (liens entre projets suivis)', () => {
    const s = situation();
    const r = ok(simulateDependencySlip(s.slipInput));
    expect(slipCarriedLoad(s.today, new Set(['fibre', 'baies', 'mes'])).map((c) => [c.resource, c.load])).toEqual([
      ['Claire', 5],
      ['Marc', 3],
      ['Paul', 2],
      ['Sophie', 2],
    ]);
    const reqs = slip.slipScenarioRequests(r, s.today);
    expect(reqs).toHaveLength(1);
    expect(reqs[0]).toMatchObject({ resource: 'Claire', unit: 'j' });
    expect(reqs[0]!.options).toHaveLength(1);
    // Dates du plan : départ et chaque élément repoussé, tels que `simulateDependencySlip` les rend (les Baies d'un autre projet comprises).
    const plan = r.projects.flatMap((p) => p.moves.map((m) => ({ itemId: m.itemId, start: m.after.start, end: m.after.end })));
    expect(slipChange(reqs[0]!).moves).toEqual(plan);
    expect(slipChange(reqs[0]!).moves).toEqual([
      { itemId: 'fibre', start: '2031-10-15', end: '2031-10-21' },
      { itemId: 'baies', start: '2031-10-22', end: '2031-10-28' },
      { itemId: 'mes', start: '2031-10-29', end: '2031-10-30' },
    ]);
  });

  it('deux unités : deux demandes, chacune pour sa personne et son unité', () => {
    const s = situation(true);
    const r = ok(simulateDependencySlip(s.slipInput));
    const reqs = slip.slipScenarioRequests(r, s.today);
    // Ordre des unités : celui de la charge partagée.
    expect(reqs.map((q) => [q.unit, q.resource])).toEqual([
      ['h', 'Lucie'],
      ['j', 'Claire'],
    ]);
  });

  it('aucune personne ne porte de charge sur les éléments déplacés : aucune demande', () => {
    const s = situation();
    const r = ok(simulateDependencySlip(s.slipInput));
    const empty = { ...s.today, groups: [] };
    expect(slip.slipScenarioRequests(r, empty)).toEqual([]);
  });
});

describe('mandat-l4-4b — charge de chaque personne après le glissement (moteur de la simulation de charge)', () => {
  it('toutes les personnes porteuses, avant et après ; Claire passe de 4 j à 6 j la semaine du 27/10 (surcharge) ; capacité et semaine en cours', () => {
    const s = situation();
    const req = slip.slipScenarioRequests(ok(simulateDependencySlip(s.slipInput)), s.today)[0]!;
    const res = simulateWorkloadScenario(s.base, req, s.today);
    expect(res.persons.map((p) => p.resource)).toEqual(['Claire', 'Marc', 'Paul', 'Sophie']);
    expect(loads(res, 'Claire', W20)).toMatchObject({ loads: [5, 3], overloads: [false, false], capacity: 5 });
    expect(loads(res, 'Claire', W27)).toMatchObject({ loads: [4, 6], overloads: [false, true], capacity: 5 });
    const claire = res.persons[0]!;
    expect(claire.figures[0]).toMatchObject({ capacity: 5, overloadedPeriods: 0, total: 9 });
    expect(claire.figures[1]).toMatchObject({ capacity: 5, overloadedPeriods: 1, overload: 1, total: 9 });
    expect(claire.figures[1]!.current).toMatchObject({ load: 0, capacity: 5, available: 5 });
    expect(loads(res, 'Marc', W13)!.loads).toEqual([3, 1.8]);
    expect(loads(res, 'Marc', W20)!.loads).toEqual([0, 1.2]);
    expect(loads(res, 'Sophie', W13)!.loads).toEqual([2, 1.2]);
    expect(loads(res, 'Sophie', W20)!.loads).toEqual([0, 0.8]);
    expect(loads(res, 'Paul', W27)!.loads).toEqual([2, 2]);
    const opt = res.options[0]!;
    expect(opt.refused).toEqual([]);
    expect(opt.applied).toEqual([{ index: 0, text: 'Glissement simulé aux dates du plan : 3 éléments déplacés.', warning: null }]);
    expect(opt.projects.map((p) => [p.projectName, p.moves.map((m) => [m.ref, m.after.start, m.after.end])])).toEqual([
      ['Réseau', [['R-1', '2031-10-15', '2031-10-21']]],
      [
        'École Ferry',
        [
          ['F-1', '2031-10-22', '2031-10-28'],
          ['F-2', '2031-10-29', '2031-10-30'],
        ],
      ],
    ]);
    expect(opt.alerts).toBe(1);
  });

  it('`writes` est vide pour une option qui contient un glissement (aucun chemin d’application) ; les éléments donnés ne changent pas', () => {
    const s = situation();
    const req = slip.slipScenarioRequests(ok(simulateDependencySlip(s.slipInput)), s.today)[0]!;
    const before = JSON.stringify(s.base.projects.map((p) => p.items));
    const res = simulateWorkloadScenario(s.base, req, s.today);
    expect(res.options[0]!.writes).toEqual([]);
    // Même avec un report ordinaire dans la même option.
    const mixed: WorkloadScenarioRequest = { ...req, options: [{ changes: [{ kind: 'postpone', itemId: 'cablage', workdays: 5 }, ...req.options[0]!.changes] }] };
    expect(simulateWorkloadScenario(s.base, mixed, s.today).options[0]!.writes).toEqual([]);
    expect(JSON.stringify(s.base.projects.map((p) => p.items))).toBe(before);
  });

  it('les dates sont celles du plan : les Baies d’un autre projet sont déplacées (un report `postpone` de la Fibre ne les déplacerait pas)', () => {
    const s = situation();
    const req = slip.slipScenarioRequests(ok(simulateDependencySlip(s.slipInput)), s.today)[0]!;
    const res = simulateWorkloadScenario(s.base, req, s.today);
    const viaPostpone = simulateWorkloadScenario(s.base, { ...req, options: [{ changes: [{ kind: 'postpone', itemId: 'fibre', workdays: 2 }] }] }, s.today);
    expect(loads(viaPostpone, 'Claire', W27)!.loads).toEqual([4, 4]);
    expect(loads(res, 'Claire', W27)!.loads).toEqual([4, 6]);
  });

  it('élément non lu (inconnu de la base) : compté zéro fois, jamais nommé, absent du décompte', () => {
    const s = situation();
    const req = slip.slipScenarioRequests(ok(simulateDependencySlip(s.slipInput)), s.today)[0]!;
    const withSecret: WorkloadScenarioRequest = { ...req, options: [{ changes: [{ kind: 'slip', moves: [...slipChange(req).moves, { itemId: 'secret-42', start: '2031-10-27', end: '2031-10-31' }] }] }] };
    const res = simulateWorkloadScenario(s.base, withSecret, s.today);
    expect(JSON.stringify(res)).not.toContain('secret-42');
    expect(res.options[0]!.applied[0]!.text).toBe('Glissement simulé aux dates du plan : 3 éléments déplacés.');
    expect(loads(res, 'Claire', W27)!.loads).toEqual([4, 6]);
    // Seul déplacement non lu : rien n'est simulé, et c'est dit sans rien nommer.
    const alone = simulateWorkloadScenario(s.base, { ...req, options: [{ changes: [{ kind: 'slip', moves: [{ itemId: 'secret-42', start: '2031-10-27', end: '2031-10-31' }] }] }] }, s.today);
    expect(alone.options[0]!.refused).toEqual([{ index: 0, text: 'Changement 1 non simulé : aucun élément déplacé de cette unité n’est lu par votre compte.' }]);
    expect(JSON.stringify(alone)).not.toContain('secret-42');
  });

  it('unités mêlées : dans la demande en « j », un élément compté en heures n’est ni déplacé ni compté ; il l’est dans la demande en « h »', () => {
    const s = situation(true);
    const all = slip.slipScenarioRequests(ok(simulateDependencySlip(s.slipInput)), s.today);
    const reqs = ['j', 'h'].map((u) => all.find((q) => q.unit === u)!);
    // Les deux demandes portent les mêmes déplacements (tout le plan) ; le moteur ne retient que ceux de son unité.
    expect(slipChange(reqs[0]!).moves.map((m) => m.itemId)).toEqual(['fibre', 'baies', 'mes', 'pose']);
    const j = simulateWorkloadScenario(s.base, reqs[0]!, s.today);
    const h = simulateWorkloadScenario(s.base, reqs[1]!, s.today);
    expect(j.options[0]!.projects.map((p) => p.projectName)).toEqual(['Réseau', 'École Ferry']);
    expect(j.persons.map((p) => p.resource)).not.toContain('Lucie');
    expect(h.options[0]!.projects.map((p) => p.projectName)).toEqual(['École Pasteur']);
    expect(h.persons.map((p) => p.resource)).toEqual(['Lucie']);
    expect(h.options[0]!.applied[0]!.text).toBe('Glissement simulé aux dates du plan : 1 élément déplacé.');
  });
});

describe('mandat-l4-4b, relance 1 — élément de départ en retard (C1) ; porteur qui n’existe qu’après le glissement (N5)', () => {
  /** La Fibre (Marc, 5 j dont 40 % pour Sophie) finissait le vendredi 03/10/2031 : au 08/10, son reste est en retard, « non planifié », sans personne. */
  function late() {
    const fibre = action('fibre', RESEAU.id, 'R-1', 'Fibre', { responsable: 'Marc', charge: 5, debut: '2031-10-01', echeance: '2031-10-03' });
    const baies = action('baies', FERRY.id, 'F-1', 'Baies', { responsable: 'Claire', charge: 5, debut: '2031-10-20', echeance: '2031-10-24' });
    const held: [Project, Item[]][] = [
      [RESEAU, [fibre]],
      [FERRY, [baies]],
    ];
    const slipInput: SlipInput = { startId: fibre.id, workdays: 3, projects: held.map(([p, items]) => ({ project: p, def, items, days: days(items) })), links: [dep(baies, fibre)] };
    const projects: WorkloadProjectInput[] = held.map(([p, items]) => ({ project: p, def, items, ...(p.id === RESEAU.id ? { assignments: new Map([[fibre.id, [{ resource: 'Sophie', percent: 40 }]]]) } : {}) }));
    const base: WorkloadScenarioBase = { projects, period: 'week', capacities: [], includeClosed: false, asOf: '2031-10-08' };
    const today = computeSharedWorkload(projects, 'week', [], false, undefined, null, '2031-10-08');
    return { slipInput, base, today };
  }

  it('la charge d’aujourd’hui de la Fibre est non planifiée (en retard) : sans les projets, aucune demande ; avec, une demande pour Marc, sa personne nommée', () => {
    const s = late();
    const r = ok(simulateDependencySlip(s.slipInput));
    // Aucun aval ne bouge (les Baies ont de la marge) ; la Fibre finit le 08/10, jour du serveur : planifiée après le glissement.
    expect(slip.slipScenarioMoves(r)).toEqual([{ itemId: 'fibre', start: '2031-10-06', end: '2031-10-08' }]);
    expect(slipCarriedLoad(s.today, new Set(['fibre'])).map((c) => [c.resource, c.load])).toEqual([['', 5]]);
    expect(slip.slipScenarioRequests(r, s.today)).toEqual([]);
    const reqs = slip.slipScenarioRequests(r, s.today, s.slipInput.projects);
    expect(reqs.map((q) => [q.unit, q.resource])).toEqual([['j', 'Marc']]);
  });

  it('comparaison : Marc et Sophie (qui ne porte de charge qu’après le glissement) passent de 0 à leur part la semaine du 06/10 ; le retard disparaît', () => {
    const s = late();
    const req = slip.slipScenarioRequests(ok(simulateDependencySlip(s.slipInput)), s.today, s.slipInput.projects)[0]!;
    const res = simulateWorkloadScenario(s.base, req, s.today);
    expect(res.persons.map((p) => p.resource)).toEqual(['Marc', 'Sophie']);
    expect(loads(res, 'Marc', '2031-10-06')!.loads).toEqual([0, 3]);
    expect(loads(res, 'Sophie', '2031-10-06')!.loads).toEqual([0, 2]);
    expect(res.persons[0]!.figures[1]!.late).toBe(0);
    expect(res.options[0]!.writes).toEqual([]);
  });
});

describe('mandat-l4-4b — règles dites', () => {
  it('la phrase « non simulée ici » a disparu des règles ; la règle de la charge après glissement est dite', () => {
    expect(slip.SLIP_RULES.join(' ')).not.toContain('non simulée');
    expect(slip.SLIP_RULES.at(-1)).toContain('Charge après le glissement');
  });
});
