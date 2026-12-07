/**
 * Tranche X-F2 du mandat D-288 (extension F, EXT-F-3) — chargeur de « Mon travail » pour l'encart « Jalons à surveiller ».
 *
 * - Lu seulement par l'écran (`milestones`) : les autres appelants gardent leur suite d'appels.
 * - Jours de travail lus une fois (`workcal.get`, comme le centre de rappels) ; dépendances (`portfolio.dependencies`) lues seulement pour un
 *   projet qui a un jalon, et seulement si le droit est acquis (sans trace) ; refus et échec dits, jamais une lecture sautée.
 * - Choix de la session, à confirmer : « Ce qui me concerne » garde les jalons dont la personne est responsable (nom exact) et la sortie
 *   d'étape dont elle est le décideur attendu ; ils comptent pour le mode d'arrivée (`defaultScope`), comme en X-F1.
 * - Ordre des encarts : « Jalons à surveiller » se place après « Décisions à prendre » dans une disposition qui ne le connaît pas.
 *
 * Simulation du client comme `mandat-f-mon-travail.test.ts` ; le parcours réel est `tests/e2e/mandat-f-jalons.spec.ts`.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DependencyEdge } from '../../src/core/contracts/api/portfolio';
import type { Item, PhaseOverview } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { addDays, formatDateFr, toIsoDate } from '../../src/core/domain/dates';
import { simpleMethod_1_3_0 } from '../../src/core/methods/builtin/simple-1.3.0';
import { phasesMethod } from '../../src/core/methods/builtin';

type Handler = (params: unknown) => unknown;
let handlers: Record<string, Handler> = {};
const calls: string[] = [];
vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  call: async (method: string, params: unknown) => {
    calls.push(method);
    const h = handlers[method];
    if (!h) throw new Error(`appel inattendu : ${method}`);
    return h(params);
  },
}));

const data = await import('../../src/renderer/features/my-work/data');
const { SupersededLoadError } = await import('../../src/renderer/components/permissions');
const { cancelMyWork, currentPerson, defaultScope, hasMine, hasWatching, loadMyWork, mineCoverage, myWorkEncarts, MY_WORK_MILESTONES, scopeWork, watchCoverage, watchMeta, watchRows } = data;
const { orderedEncarts, visibleEncarts } = await import('../../src/renderer/features/my-work/MyWorkPage');

const today = toIsoDate(new Date());

/** Méthode simple avec un type « Jalon » (trait jalon, date et responsable), comme l'auteur de méthode le crée au Studio. */
const jalonsMethod: MethodDefinition = (() => {
  const d = structuredClone(simpleMethod_1_3_0) as MethodDefinition;
  d.key = 'exemple.jalons';
  d.version = '1.0.0';
  d.objectTypes.push({
    key: 'jalon',
    label: 'Jalon',
    pluralLabel: 'Jalons',
    refPrefix: 'J',
    traits: ['milestone'],
    workflow: 'action',
    fields: [
      { key: 'date_jalon', label: 'Date', type: 'date' },
      { key: 'porteur', label: 'Responsable', type: 'person' },
    ],
    roles: { date: 'date_jalon', assignee: 'porteur' },
  } as never);
  return d;
})();

const item = (id: string, typeKey: string, fields: Record<string, unknown>, extra: Partial<Item> = {}): Item =>
  ({ id, projectId: 'p1', typeKey, ref: id.toUpperCase(), title: `Élément ${id}`, state: 'a_faire', fields, phase: null, origin: { kind: 'manual' }, createdAt: '', createdBy: '', updatedAt: '', updatedBy: '', rev: 1, deletedAt: null, ...extra }) as Item;

const items = [
  item('a1', 'action', { responsable: 'Dora', echeance: addDays(today, -5) }),
  item('j1', 'jalon', { date_jalon: addDays(today, -2), porteur: 'Bruno' }),
  item('j2', 'jalon', { date_jalon: addDays(today, 90), porteur: 'Carla' }),
  item('j3', 'jalon', { date_jalon: addDays(today, 120), porteur: 'Bruno' }),
];

/** Arête « J2 dépend de A1 », A1 en retard (conflit tel que le module le rend). */
const edge = (over: Partial<DependencyEdge> = {}): DependencyEdge =>
  ({
    linkId: 'l1',
    linkProjectId: 'p1',
    downstream: { itemId: 'j2', ref: 'J2', title: 'Élément j2', deleted: false, typeLabel: 'Jalon', stateLabel: 'À faire', category: 'todo', start: null, due: addDays(today, 90), projectId: 'p1', projectName: 'Travaux', projectStatus: 'active', nature: 'real' },
    upstream: { itemId: 'a1', ref: 'A1', title: 'Élément a1', deleted: false, typeLabel: 'Action', stateLabel: 'À faire', category: 'todo', start: null, due: addDays(today, -5), projectId: 'p1', projectName: 'Travaux', projectStatus: 'active', nature: 'real' },
    crossProject: false,
    conflicts: [{ kind: 'upstream_overdue', message: 'L’élément amont A1 « Élément a1 » est en retard.' }],
    createdAt: '',
    createdBy: '',
    ...over,
  }) as DependencyEdge;

function setup(opts: {
  team?: boolean;
  account?: { id: string; name: string } | null;
  profile?: string;
  method?: MethodDefinition;
  depsRight?: boolean;
  deps?: () => { edges: DependencyEdge[] };
  workcal?: () => unknown;
  projectItems?: Item[];
  overview?: PhaseOverview;
  copy?: boolean;
  afterProposals?: () => void;
}) {
  const team = opts.team ?? false;
  const granted = ['projects.get', 'items.list', 'meetings.list', 'proposals.list', 'meetings.get', 'phases.overview', ...(opts.depsRight === false ? [] : ['portfolio.dependencies'])];
  handlers = {
    'access.status': () => ({ team, currentAccount: team ? (opts.account ?? null) : null, selectableAccounts: [] }),
    'access.myPermissions': () => ({ account: team && opts.account ? { ...opts.account, active: true } : null, capabilities: granted.map((method) => ({ method, decision: 'granted' })) }),
    'profile.get': () => ({ name: opts.profile ?? '' }),
    'projects.list': () => [{ id: 'p1', name: 'Travaux', status: 'active', ...(opts.copy ? { copy: true } : {}) }],
    'projects.get': () => ({ project: { id: 'p1' }, method: { definition: opts.method ?? jalonsMethod } }),
    'items.list': () => opts.projectItems ?? items,
    'meetings.list': () => [],
    'proposals.list': () => {
      const after = opts.afterProposals;
      opts.afterProposals = undefined;
      after?.();
      return [];
    },
    'meetings.get': () => ({ participants: [] }),
    'phases.overview': () => opts.overview ?? ({ phases: [], current: null, roles: [], missingPoints: [] } as unknown as PhaseOverview),
    'workcal.get': opts.workcal ?? (() => ({ team: { rhythm: null, closed: [], worked: [], alsaceMoselle: false, holidaysOff: [] }, people: [], carried: [] })),
    'portfolio.dependencies': opts.deps ?? (() => ({ edges: [edge()] })),
  };
}

const screen = () => loadMyWork(currentPerson, { stageExits: true, milestones: true });

beforeEach(() => {
  calls.length = 0;
});

describe('EXT-F-3 — jalons à surveiller dans « Mon travail »', () => {
  it('dépassé et menacé (avec son prédécesseur), chacun avec projet et responsable ; lointain sans menace : absent', async () => {
    setup({ profile: 'Bruno' });
    const w = await screen();
    expect(calls.filter((c) => c === 'workcal.get')).toHaveLength(1);
    expect(calls.filter((c) => c === 'portfolio.dependencies')).toHaveLength(1);
    const rows = watchRows(w);
    expect(rows.map(({ l }) => [l.ref, l.reason, l.assignee, l.mine])).toEqual([
      ['J1', 'overdue', 'Bruno', true],
      ['J2', 'threatened', 'Carla', false],
    ]);
    expect(rows[1]!.l.threats).toEqual([{ itemId: 'a1', projectId: 'p1', ref: 'A1', title: 'Élément a1', message: 'L’élément amont A1 « Élément a1 » est en retard.' }]);
    expect(watchMeta(rows[0]!.l)).toBe(`Travaux · responsable : Bruno · dépassé · prévu le ${formatDateFr(addDays(today, -2))}`);
    expect(watchMeta(rows[1]!.l)).toBe(`Travaux · responsable : Carla · menacé par un prédécesseur en retard · prévu le ${formatDateFr(addDays(today, 90))}`);
    expect(watchCoverage(w)).toEqual({ dependencies: { rights: 0, errors: 0 }, workdays: false });
  });

  it('responsable non renseigné, date absente : dits ; sortie d’étape : « sortie d’étape »', async () => {
    const sans = item('j4', 'jalon', {});
    setup({ profile: 'Bruno', projectItems: [items[0]!, sans], deps: () => ({ edges: [edge({ downstream: { ...edge().downstream, itemId: 'j4', ref: 'J4', due: null } })] }) });
    const w = await screen();
    const l = watchRows(w)[0]!.l;
    expect(watchMeta(l)).toBe('Travaux · responsable non renseigné · menacé par un prédécesseur en retard · date non planifiée');
    setup({
      profile: 'Bruno',
      method: phasesMethod,
      projectItems: [],
      overview: { phases: [{ key: 'cadrage', label: 'Cadrage', status: 'active', plannedEnd: addDays(today, -1) }], current: 'cadrage', roles: [], missingPoints: [] } as unknown as PhaseOverview,
    });
    calls.length = 0;
    const w2 = await screen();
    expect(calls).not.toContain('portfolio.dependencies'); // aucun jalon : aucune lecture des dépendances
    const exit = watchRows(w2)[0]!.l;
    expect(exit).toMatchObject({ itemId: null, phaseKey: 'cadrage', reason: 'overdue', mine: false });
    expect(watchMeta(exit)).toBe(`Travaux · sortie d’étape · dépassé · prévu le ${formatDateFr(addDays(today, -1))}`);
  });

  it('autres appelants : aucune lecture des jours de travail ni des dépendances, aucun encart', async () => {
    setup({ profile: 'Bruno' });
    const w = await loadMyWork(currentPerson, { stageExits: true });
    expect(calls).not.toContain('workcal.get');
    expect(calls).not.toContain('portfolio.dependencies');
    expect(w.projects[0]!.watch).toBeUndefined();
    calls.length = 0;
    await loadMyWork(currentPerson);
    expect(calls).not.toContain('portfolio.dependencies');
  });

  it('accès limité : sans le droit de lire les dépendances, aucun appel ; dépassés gardés, menaces non vérifiées et dites', async () => {
    setup({ team: true, account: { id: 'acc-bruno', name: 'Bruno' }, depsRight: false });
    const w = await screen();
    expect(calls).not.toContain('portfolio.dependencies');
    expect(watchRows(w).map(({ l }) => l.ref)).toEqual(['J1']);
    expect(w.projects[0]!.watchUnread).toBe('rights');
    expect(w.projects[0]!.skipped).toEqual([]); // jamais une lecture du contenu sautée
    expect(watchCoverage(w).dependencies).toEqual({ rights: 1, errors: 0 });
    expect(mineCoverage(w).rights).toBe(true);
  });

  it('panne : dépendances en échec, jours de travail en échec — le reste est rendu, l’écran le dit', async () => {
    setup({
      profile: 'Bruno',
      deps: () => {
        throw new Error('base verrouillée');
      },
      workcal: () => {
        throw new Error('fichier illisible');
      },
    });
    const w = await screen();
    expect(watchRows(w).map(({ l }) => [l.ref, l.work])).toEqual([['J1', undefined]]); // en jours du calendrier
    expect(w.projects[0]!.watchUnread).toBe('error');
    expect(w.workdaysUnread).toBe(true);
    expect(w.projects[0]!.failed).toEqual([]);
    expect(watchCoverage(w)).toEqual({ dependencies: { rights: 0, errors: 1 }, workdays: true });
    expect(mineCoverage(w)).toEqual({ rights: false, errors: true });
  });

  it('copie partielle : aucun appel des dépendances, aucune ligne', async () => {
    setup({ profile: 'Bruno', copy: true });
    const w = await screen();
    expect(calls).not.toContain('portfolio.dependencies');
    expect(w.projects[0]!.watch).toEqual([]);
  });

  it('écran quitté avant la lecture des dépendances : plus aucun appel', async () => {
    setup({ profile: 'Bruno', afterProposals: () => cancelMyWork() });
    await expect(screen()).rejects.toBeInstanceOf(SupersededLoadError);
    expect(calls).not.toContain('portfolio.dependencies');
  });
});

describe('« Ce qui me concerne » et mode d’arrivée (choix de la session, à confirmer)', () => {
  it('le responsable d’un jalon à surveiller le retrouve en « Ce qui me concerne » et y arrive ; nom exact seulement', async () => {
    setup({ profile: 'Bruno', projectItems: items.filter((i) => i.typeKey === 'jalon').concat(item('a1', 'action', { echeance: addDays(today, -5) })) });
    const w = await screen();
    expect(hasMine(w)).toBe(false); // la désignation (D-PIL-3) ne change pas
    expect(hasWatching(w)).toBe(true);
    expect(defaultScope(w, myWorkEncarts())).toBe('mine');
    expect(watchRows(scopeWork(w, 'mine')).map(({ l }) => l.ref)).toEqual(['J1']);
    // Encart masqué par la disposition : ne décide plus du mode.
    expect(defaultScope(w, myWorkEncarts().filter((k) => k !== MY_WORK_MILESTONES))).toBe('all');
    setup({ profile: 'bruno' });
    const w2 = await screen();
    expect(watchRows(w2).some(({ l }) => l.mine)).toBe(false);
  });
});

describe('Place de l’encart', () => {
  const home = (encarts: { key: string; hidden?: boolean }[]) => ({ format: 'project-os/ui-home', version: 1, base: 'complet', encarts }) as never;
  it('disposition qui ne le connaît pas : juste après « Décisions à prendre » ; disposition qui le place : respectée', () => {
    expect(visibleEncarts(home([{ key: 'overdue' }, { key: 'meetings-week' }, { key: 'decisions' }, { key: 'proposals' }]))).toEqual([
      'overdue',
      'meetings-week',
      'decisions',
      MY_WORK_MILESTONES,
      'proposals',
      'this-week',
    ]);
    expect(visibleEncarts(home([{ key: MY_WORK_MILESTONES }, { key: 'overdue' }, { key: 'decisions', hidden: true }]))).toEqual([MY_WORK_MILESTONES, 'overdue', 'meetings-week', 'proposals', 'this-week']);
    expect(orderedEncarts(home([{ key: 'overdue' }]))).toEqual([
      { key: 'overdue', hidden: false },
      { key: 'meetings-week', hidden: false },
      { key: 'decisions', hidden: false },
      { key: MY_WORK_MILESTONES, hidden: false },
      { key: 'proposals', hidden: false },
      { key: 'this-week', hidden: false },
    ]);
  });
});
