/**
 * Tranche X-F1 du mandat D-288 (extension F) — « Mon travail » répond à « qu'est-ce qui attend une décision, et qui doit agir ».
 *
 * - EXT-F-2a : chaque ligne de décision dit son décideur (champ « personne » rôle `assignee` du type) et la date attendue (rôle
 *   `date`, sinon `due`), dans l'encart comme dans la liste complète (`rowMeta`, une seule fonction pour les deux).
 * - EXT-F-1 : la fin de l'étape courante d'un projet à étapes est une décision à prendre ; elle s'ajoute à l'encart « Décisions à
 *   prendre », une ligne par projet, lue de `phases.overview` (libellé du jalon, date prévue, rôle décideur et personne attribuée,
 *   points obligatoires restants), sans aucun nouveau calcul. Lecture faite seulement par l'écran (`stageExits`) et seulement si le
 *   droit est acquis ; refus ou échec : dits, jamais une liste vide trompeuse.
 * - EXT-F-2b (choix de la session, à confirmer : D-PIL-3 reste en vigueur pour `designatedOn`) : en « Ce qui me concerne », les
 *   décisions dont la personne est le décideur s'ajoutent à l'encart « Décisions à prendre » seulement (`deciding`), sans entrer
 *   dans `mine.itemIds` ni dans `hasMine` ; elles comptent pour le mode d'arrivée (`defaultScope`).
 *
 * Simulation du client comme `pil-mon-travail-moi.test.ts` ; le parcours réel est `tests/e2e/mandat-f-mon-travail.spec.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item, PhaseOverview } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { formatDateFr, toIsoDate } from '../../src/core/domain/dates';
import { phasesMethod } from '../../src/core/methods/builtin';
import { simpleMethod_1_3_0 } from '../../src/core/methods/builtin/simple-1.3.0';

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
const { cancelMyWork, currentPerson, defaultScope, exitCoverage, exitMeta, hasDeciding, hasMine, loadMyWork, mineCoverage, rowMeta, scopeWork, workRows } = data;
const { MyWorkFullList } = await import('../../src/renderer/features/my-work/MyWorkFullList');
type MyWork = Awaited<ReturnType<typeof loadMyWork>>;

const today = toIsoDate(new Date());
const ENCARTS = ['overdue', 'meetings-week', 'decisions', 'proposals', 'this-week'];

/** Méthode à étapes avec un rôle « Sponsor » décideur de la fin du cadrage (comme `tests/integration/phase-roles.test.ts`). */
const rolesMethod: MethodDefinition = (() => {
  const d = structuredClone(phasesMethod);
  return {
    ...d,
    key: 'exemple.roles',
    version: '1.0.0',
    projectRoles: [{ key: 'sponsor', label: 'Sponsor' }],
    phases: d.phases.map((p, i) => (i === 0 ? { ...p, exit: { ...(p.exit ?? { checks: [] }), deciderRole: 'sponsor' } } : p)),
  };
})();

const item = (id: string, typeKey: string, state: string, fields: Record<string, unknown>): Item =>
  ({ id, projectId: 'p1', typeKey, ref: id.toUpperCase(), title: `Élément ${id}`, state, fields, phase: null, origin: { kind: 'manual' }, createdAt: '', createdBy: '', updatedAt: '', updatedBy: '', rev: 1, deletedAt: null }) as Item;

const items = [
  item('a1', 'action', 'a_faire', { responsable: 'Carla', echeance: '2000-01-01' }),
  item('d1', 'decision', 'a_instruire', { decideur: 'Bruno', date_decision: '2026-12-15' }),
  item('d2', 'decision', 'a_instruire', { decideur: 'Carla' }),
  item('d3', 'decision', 'a_instruire', { decideur: 'bruno' }),
];

type Role = { person: string | null; accountId?: string | null };
const overview = (sponsor: Role | null, over: Partial<PhaseOverview> = {}): PhaseOverview =>
  ({
    phases: [
      { key: 'cadrage', label: 'Cadrage', status: 'active', enteredAt: null, exitedAt: null, plannedEnd: '2026-12-20' },
      { key: 'realisation', label: 'Réalisation', status: 'pending', enteredAt: null, exitedAt: null, plannedEnd: null },
    ],
    current: 'cadrage',
    milestoneLabel: 'Validation du cadrage',
    checks: [],
    canApprove: true,
    derogable: false,
    decisions: [],
    roles: sponsor
      ? [{ key: 'sponsor', label: 'Sponsor', description: null, person: sponsor.person, accountId: sponsor.accountId ?? null, inMethod: true, phases: [{ key: 'cadrage', label: 'Cadrage', as: 'decider' }] }]
      : [],
    points: [],
    missingPoints: [],
    ...over,
  }) as PhaseOverview;

function setup(opts: {
  team?: boolean;
  account?: { id: string; name: string } | null;
  profile?: string;
  method?: MethodDefinition;
  phasesRight?: boolean;
  overview?: PhaseOverview | (() => PhaseOverview);
  copy?: boolean;
  /** Appelé après la lecture des propositions, dernière lecture avant les étapes (projet sans réunion) : chargement dépassé. */
  afterProposals?: () => void;
}) {
  const team = opts.team ?? false;
  const granted = ['projects.get', 'items.list', 'meetings.list', 'proposals.list', 'meetings.get', ...(opts.phasesRight === false ? [] : ['phases.overview'])];
  handlers = {
    'access.status': () => ({ team, currentAccount: team ? (opts.account ?? null) : null, selectableAccounts: [] }),
    'access.myPermissions': () => ({ account: team && opts.account ? { ...opts.account, active: true } : null, capabilities: granted.map((method) => ({ method, decision: 'granted' })) }),
    'profile.get': () => ({ name: opts.profile ?? '' }),
    'projects.list': () => [{ id: 'p1', name: 'Travaux', status: 'active', ...(opts.copy ? { copy: true } : {}) }],
    'projects.get': () => ({ project: { id: 'p1' }, method: { definition: opts.method ?? rolesMethod } }),
    'items.list': () => items,
    'meetings.list': () => [],
    'proposals.list': () => {
      const after = opts.afterProposals;
      opts.afterProposals = undefined; // une seule fois : la relecture éventuelle n'est pas dépassée
      after?.();
      return [];
    },
    'meetings.get': () => ({ participants: [] }),
    'phases.overview': () => (typeof opts.overview === 'function' ? opts.overview() : (opts.overview ?? overview({ person: 'Bruno' }))),
  };
}

const screen = () => loadMyWork(currentPerson, { stageExits: true });

beforeEach(() => {
  calls.length = 0;
});

describe('EXT-F-2a — décideur et date attendue sur chaque ligne de décision', () => {
  it('ligne d’une décision : projet, état, décideur, date attendue ; sans décideur : dit « non renseigné »', async () => {
    setup({ profile: 'Zoé' });
    const w = await loadMyWork(currentPerson);
    const rows = workRows(w, 'decisions');
    const d1 = rows.find((r) => r.e.id === 'd1')!;
    expect(rowMeta('decisions', d1)).toBe(`Travaux · À instruire · décideur : Bruno · attendue le ${formatDateFr('2026-12-15')}`);
    const blank = { ...d1, e: { ...d1.e, assignee: null, date: null } };
    expect(rowMeta('decisions', blank)).toBe('Travaux · À instruire · décideur non renseigné');
    // Retards et semaine : inchangés.
    const a1 = workRows(w, 'overdue').find((r) => r.e.id === 'a1')!;
    expect(rowMeta('overdue', a1)).toBe(`Travaux · Carla · échéance ${formatDateFr('2000-01-01')}`);
  });

  it('liste complète (« Voir les N éléments ») : la même ligne, décideur et date compris', async () => {
    setup({ profile: 'Zoé' });
    const w = await loadMyWork(currentPerson);
    const html = renderToStaticMarkup(createElement(MyWorkFullList, { kind: 'decisions', title: 'Décisions à prendre', work: w, onOpen: () => undefined, onClose: () => undefined }));
    expect(html).toContain(`décideur : Bruno · attendue le ${formatDateFr('2026-12-15')}`);
    expect(html).toContain('décideur : Carla');
  });
});

describe('EXT-F-1 — fin de l’étape courante à décider, une ligne par projet', () => {
  it('lue de `phases.overview` : libellé du jalon, décideur attendu (rôle et personne), date prévue', async () => {
    setup({ profile: 'Zoé' });
    const w = await screen();
    const p = w.projects[0]!;
    expect(calls.filter((c) => c === 'phases.overview')).toHaveLength(1);
    expect(p.exits).toEqual([
      { phaseKey: 'cadrage', label: 'Validation du cadrage', phaseLabel: 'Cadrage', plannedEnd: '2026-12-20', decider: { role: 'Sponsor', person: 'Bruno' }, missingPoints: 0, mine: false },
    ]);
    expect(exitMeta(p, p.exits![0]!)).toBe(`Travaux · fin d’étape à décider · décideur : Bruno (Sponsor) · attendue le ${formatDateFr('2026-12-20')}`);
    expect(exitCoverage(w)).toEqual({ rights: 0, errors: 0 });
  });

  it('rôle non attribué, aucun rôle décideur, date non planifiée, points obligatoires restants : dits', async () => {
    setup({ profile: 'Zoé', overview: overview({ person: null }, { missingPoints: [{ key: 'pt1', label: 'Revue' }, { key: 'pt2', label: 'Budget' }] }) });
    let p = (await screen()).projects[0]!;
    expect(exitMeta(p, p.exits![0]!)).toBe(`Travaux · fin d’étape à décider · décideur : Sponsor, non attribué · attendue le ${formatDateFr('2026-12-20')} · 2 points obligatoires à décider avant`);
    const noPlan = overview(null);
    noPlan.phases[0]!.plannedEnd = null;
    setup({ profile: 'Zoé', method: phasesMethod, overview: noPlan });
    p = (await screen()).projects[0]!;
    expect(p.exits![0]!.decider).toBeNull();
    expect(exitMeta(p, p.exits![0]!)).toBe('Travaux · fin d’étape à décider · décideur non désigné par la méthode · date non planifiée');
  });

  it('aucune étape courante active (projet terminé ou méthode sans étape) : aucune ligne, aucun appel pour une méthode sans étape', async () => {
    setup({ profile: 'Zoé', overview: overview({ person: 'Bruno' }, { current: null }) });
    expect((await screen()).projects[0]!.exits).toEqual([]);
    const passed = overview({ person: 'Bruno' });
    passed.phases[0]!.status = 'passed';
    setup({ profile: 'Zoé', overview: passed });
    expect((await screen()).projects[0]!.exits).toEqual([]);
    setup({ profile: 'Zoé', method: simpleMethod_1_3_0 });
    calls.length = 0;
    const w = await screen();
    expect(calls).not.toContain('phases.overview');
    expect(w.projects[0]!.exits).toEqual([]);
    expect(w.projects[0]!.exitsUnread).toBeUndefined();
  });

  it('autres appelants (sans `stageExits`) : suite d’appels inchangée, aucune lecture des étapes', async () => {
    setup({ profile: 'Zoé' });
    const w = await loadMyWork(currentPerson);
    expect(calls).not.toContain('phases.overview');
    expect(w.projects[0]!.exits).toBeUndefined();
  });

  it('panne : lecture des étapes en échec — la ligne manque, l’écran le dit, rien d’autre n’est perdu', async () => {
    setup({
      profile: 'Zoé',
      overview: () => {
        throw new Error('base verrouillée');
      },
    });
    const w = await screen();
    const p = w.projects[0]!;
    expect(p.exits).toEqual([]);
    expect(p.exitsUnread).toBe('error');
    expect(p.failed).toEqual([]); // lectures du reste de l'écran inchangées
    expect(p.decisions.map((e) => e.id).sort()).toEqual(['d1', 'd2', 'd3']);
    expect(exitCoverage(w)).toEqual({ rights: 0, errors: 1 });
  });

  it('accès limité : sans le droit de lire les étapes, aucun appel, aucune ligne, et la limite est dite', async () => {
    setup({ team: true, account: { id: 'acc-bruno', name: 'Bruno' }, phasesRight: false });
    const w = await screen();
    expect(calls).not.toContain('phases.overview');
    const p = w.projects[0]!;
    expect(p.exits).toEqual([]);
    expect(p.exitsUnread).toBe('rights');
    expect(p.skipped).toEqual([]); // jamais compté comme une lecture du contenu sautée
    expect(exitCoverage(w)).toEqual({ rights: 1, errors: 0 });
    expect(mineCoverage(w).rights).toBe(true); // « Ce qui me concerne » dit incomplet
  });
});

describe('Relecture X-F1 — copie partielle, chargement dépassé, panne et « Ce qui me concerne »', () => {
  it('copie partielle (choix 4) : même avec le droit, aucune lecture des étapes, aucune ligne, rien de « non lu »', async () => {
    setup({ profile: 'Bruno', copy: true });
    const w = await screen();
    expect(w.projects[0]!.project.copy).toBe(true);
    expect(calls).toContain('access.myPermissions'); // droits propres de la copie lus, `phases.overview` accordé
    expect(calls).not.toContain('phases.overview');
    const p = w.projects[0]!;
    expect(p.exits).toEqual([]);
    expect(p.exitsUnread).toBeUndefined();
    expect(exitCoverage(w)).toEqual({ rights: 0, errors: 0 });
    expect(scopeWork(w, 'mine').projects[0]!.exits).toEqual([]);
    expect(p.decisions.map((e) => e.id).sort()).toEqual(['d1', 'd2', 'd3']); // le reste de la copie est lu comme avant
  });

  it('écran quitté avant la lecture des étapes (chargement de l’écran, `stageExits`) : `phases.overview` n’est plus appelé', async () => {
    setup({ profile: 'Bruno', afterProposals: () => cancelMyWork() });
    await expect(screen()).rejects.toBeInstanceOf(SupersededLoadError);
    expect(calls).toContain('proposals.list');
    expect(calls).not.toContain('phases.overview');
  });

  it('chargement dépassé par une relecture (changement de compte) : seule la relecture lit les étapes', async () => {
    let reload: Promise<MyWork> | null = null;
    setup({ profile: 'Bruno', afterProposals: () => (reload = screen()) });
    await expect(screen()).rejects.toBeInstanceOf(SupersededLoadError);
    const w = await reload!;
    expect(calls.filter((c) => c === 'phases.overview')).toHaveLength(1);
    expect(w.projects[0]!.exits).toHaveLength(1);
  });

  it('panne de lecture des étapes : « Ce qui me concerne » est dit incomplet par erreur (`mineCoverage.errors`), pas par droit', async () => {
    setup({
      profile: 'Bruno',
      overview: () => {
        throw new Error('base verrouillée');
      },
    });
    const w = await screen();
    expect(w.projects[0]!.failed).toEqual([]);
    expect(mineCoverage(w)).toEqual({ rights: false, errors: true });
    setup({ profile: 'Bruno' });
    expect(mineCoverage(await screen())).toEqual({ rights: false, errors: false });
  });
});

describe('EXT-F-2b — le décideur retrouve ses décisions dans « Ce qui me concerne » (affichage seulement)', () => {
  it('décisions dont il est le décideur (nom exact) et fin d’étape dont il est le décideur attendu ; D-PIL-3 inchangé', async () => {
    setup({ profile: 'Bruno' });
    const w = await screen();
    const mine = scopeWork(w, 'mine').projects[0]!;
    expect(mine.decisions).toEqual([]); // désignation (`designatedOn`) : inchangée
    expect(mine.deciding!.map((e) => e.id)).toEqual(['d1']); // « bruno » (casse) n'est pas Bruno
    expect(workRows(scopeWork(w, 'mine'), 'decisions').map((r) => r.e.id)).toEqual(['d1']);
    expect(mine.exits!.map((x) => x.phaseKey)).toEqual(['cadrage']);
    expect(w.projects[0]!.mine!.itemIds).toEqual([]); // aucun élément « désigné » de plus
    expect(hasMine(w, ENCARTS)).toBe(false);
    expect(hasDeciding(w, ENCARTS)).toBe(true);
    expect(defaultScope(w, ENCARTS)).toBe('mine'); // il arrive sur ce qui le concerne
    expect(hasDeciding(w, ['overdue'])).toBe(false); // encart « Décisions » masqué : ne compte pas
  });

  it('« Tous mes projets » : toutes les décisions et toutes les fins d’étape, sans liste « décideur » à part', async () => {
    setup({ profile: 'Bruno' });
    const all = scopeWork(await screen(), 'all').projects[0]!;
    expect(all.deciding).toBeUndefined();
    expect(all.decisions.map((e) => e.id).sort()).toEqual(['d1', 'd2', 'd3']);
    expect(all.exits).toHaveLength(1);
  });

  it('équipe : fin d’étape reconnue par le compte quand le rôle en porte un, sinon par le nom exact', async () => {
    setup({ team: true, account: { id: 'acc-bruno', name: 'Bruno' }, overview: overview({ person: 'Bruno D.', accountId: 'acc-bruno' }) });
    expect(scopeWork(await screen(), 'mine').projects[0]!.exits).toHaveLength(1);
    setup({ team: true, account: { id: 'acc-bruno', name: 'Bruno' }, overview: overview({ person: 'Bruno', accountId: 'acc-autre' }) });
    expect(scopeWork(await screen(), 'mine').projects[0]!.exits).toEqual([]);
    setup({ team: true, account: { id: 'acc-bruno', name: 'Bruno' }, overview: overview({ person: 'Bruno' }) });
    expect(scopeWork(await screen(), 'mine').projects[0]!.exits).toHaveLength(1);
  });

  it('personne d’autre : rien ne la concerne, l’écran arrive sur « Tous mes projets »', async () => {
    setup({ profile: 'Zoé' });
    const w = await screen();
    expect(hasDeciding(w, ENCARTS)).toBe(false);
    expect(defaultScope(w, ENCARTS)).toBe('all');
    const mine = scopeWork(w, 'mine').projects[0]!;
    expect(mine.deciding).toEqual([]);
    expect(mine.exits).toEqual([]);
  });
});
