/**
 * BAO-4 étape 2 (UC-18) — le reste à faire dans la charge du projet, par le serveur : `finance.workload` compte le reste d'un élément
 * qui a des temps ou un reste réestimé, réparti à partir du jour du serveur inclus (R-a) jusqu'à sa fin ; un élément en retard garde son reste « non
 * planifié » ; le reste suit les parts de BAO-5 ; sans aucun temps, les nombres sont ceux d'avant. En lecture partielle, le recalcul
 * du contrôle d'accès applique la même règle **aux seuls éléments lus** : rien d'un élément non lu (ni son reste, ni sa personne, ni la
 * phrase de son retard) n'entre dans la réponse, et aucun refus n'est inscrit. Prévu par personne d'après les affectations.
 * Le jour du serveur est le vrai jour : les fins sont écrites loin (2031) ou loin derrière (2020).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { ACCESS_PRESETS } from '../../src/core/access';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { WorkloadSummary } from '../../src/core/contracts/api/finance';
import type { SharedWorkload } from '../../src/core/contracts/api/portfolio';
import { periodOf } from '../../src/core/finance';
import { NO_REMAINING_SOURCE, TIMESHEETS_REMAINING_SERVICE, type WorkloadRemainingSource } from '../../src/core/timesheets';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const FAR = '2031-03-14';
const PAST = '2020-01-03';
const MON = '2026-11-16';
const TUE = '2026-11-17';
const RULE = 'compte pour son reste à faire, réparti à partir du';
const LATE = 'ce reste est compté « non planifié », il n’est reporté sur aucune date.';

let env: TestEnv | undefined;
afterEach(() => {
  vi.useRealTimers();
  env?.cleanup();
  env = undefined;
});

/** Lundi de la semaine d'un jour (clé de période de la charge). */
const periodOfWeek = (day: string) => periodOf('week', day).key;
const totals = (w: WorkloadSummary) => w.resources.map((r) => [r.resource, r.total, r.unscheduled]);
const numbers = (w: WorkloadSummary) => ({ ...w, explanations: [] });

async function solo() {
  env = testEnv();
  const app: BackendApp = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const alpha = (await app.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
  await app.call('people.add', { name: 'Claire' });
  const people = (await app.call('people.add', { name: 'Paul' })).people;
  const person = (name: string) => people.find((p) => p.name === name)!.id;
  const action = (title: string, fields: Record<string, string | number>) => app.call('items.create', { projectId: alpha, typeKey: 'action', title, fields });
  const setFor = (name: string, itemId: string, quantity: number | null, day = MON) => app.call('timesheets.setFor', { projectId: alpha, personId: person(name), entries: [{ itemId, day, quantity }] });
  const workload = () => app.call('finance.workload', { projectId: alpha });
  return { app, alpha, person, action, setFor, workload };
}

describe('BAO-4 étape 2 : le reste à faire dans la charge du projet', () => {
  it('10 j prévus, 4 j passés : la charge compte 6 j ; temps retiré : les nombres d’avant reviennent ; la phrase dit la règle', async () => {
    const w = await solo();
    const a = await w.action('Migration', { responsable: 'Claire', charge: 10, echeance: FAR });
    const before = await w.workload();
    expect(totals(before)).toEqual([['Claire', 10, 0]]);
    expect(before.explanations.some((e) => e.includes(RULE))).toBe(true);
    expect(before.explanations.some((e) => e.includes('pas de « reste à faire » calculé'))).toBe(false);
    await w.setFor('Claire', a.id, 4);
    const after = await w.workload();
    expect(totals(after)).toEqual([['Claire', 6, 0]]);
    expect(after.resources[0]!.cells.flatMap((c) => c.contributions)).toEqual([{ itemId: a.id, ref: a.ref, title: 'Migration', load: 6 }]);
    // Sans aucun temps : résultat identique à celui d'avant la saisie.
    await w.setFor('Claire', a.id, 0);
    expect(await w.workload()).toEqual(before);
  });

  it('reste réestimé : il passe avant le calcul ; réestimation retirée : le calcul revient ; élément sans temps : charge entière', async () => {
    const w = await solo();
    const a = await w.action('Migration', { responsable: 'Claire', charge: 10, echeance: FAR });
    const b = await w.action('Recette', { responsable: 'Paul', charge: 4, echeance: FAR });
    await w.setFor('Claire', a.id, 4);
    await w.app.call('timesheets.setRemaining', { projectId: w.alpha, itemId: a.id, remaining: 9 });
    expect(totals(await w.workload())).toEqual([['Claire', 9, 0], ['Paul', 4, 0]]);
    await w.app.call('timesheets.setRemaining', { projectId: w.alpha, itemId: b.id, remaining: 1.5 });
    expect(totals(await w.workload())).toEqual([['Claire', 9, 0], ['Paul', 1.5, 0]]);
    await w.app.call('timesheets.setRemaining', { projectId: w.alpha, itemId: a.id, remaining: null });
    expect(totals(await w.workload())).toEqual([['Claire', 6, 0], ['Paul', 1.5, 0]]);
  });

  it('élément en retard qui garde un reste : compté « non planifié », dit à l’écran, jamais reporté ; sans temps aussi (relecture m1, D-264 q. 4)', async () => {
    const w = await solo();
    const a = await w.action('En retard', { responsable: 'Claire', charge: 10, debut: '2019-12-30', echeance: PAST });
    // Sans aucun temps : sa charge entière, qui est son reste, est « non planifiée », comme dans la section « À replanifier ».
    const before = await w.workload();
    expect(totals(before)).toEqual([['Claire', 10, 10]]);
    expect(before.periods).toEqual([]);
    expect(before.unscheduled).toEqual([{ itemId: a.id, ref: a.ref, title: 'En retard', load: 10, late: true }]);
    expect(before.explanations.find((e) => e.includes(LATE))).toMatch(/^1 élément garde un reste à faire/);
    await w.setFor('Claire', a.id, 4);
    const after = await w.workload();
    expect(totals(after)).toEqual([['Claire', 6, 6]]);
    expect(after.periods).toEqual([]);
    expect(after.unscheduled).toEqual([{ itemId: a.id, ref: a.ref, title: 'En retard', load: 6, late: true }]);
    expect(after.explanations.filter((e) => e.includes(LATE))).toHaveLength(1);
    expect(after.explanations.find((e) => e.includes(LATE))).toMatch(/^1 élément garde un reste à faire/);
  });

  it('élément affecté à deux personnes (BAO-5) : 10 j, 60 % et 40 %, 4 j passés → 3,6 j et 2,4 j ; le tableau des temps dit le prévu par personne', async () => {
    const w = await solo();
    const a = await w.action('Migration', { responsable: 'Claire', charge: 10, echeance: FAR });
    const b = await w.action('Recette', { responsable: 'Paul', charge: 4, echeance: FAR });
    await w.app.call('resources.assign', { projectId: w.alpha, itemId: a.id, parts: [{ personId: w.person('Claire'), percent: 60 }, { personId: w.person('Paul'), percent: 40 }] });
    await w.setFor('Claire', a.id, 3);
    await w.setFor('Claire', a.id, 1, TUE);
    expect(totals(await w.workload())).toEqual([['Claire', 3.6, 0], ['Paul', 6.4, 0]]);
    const s = await w.app.call('timesheets.summary', { projectId: w.alpha });
    expect(s.rows.find((r) => r.itemId === a.id)!.byPerson).toEqual([
      { personId: w.person('Claire'), name: 'Claire', actual: 4, planned: 6 },
      { personId: w.person('Paul'), name: 'Paul', actual: 0, planned: 4 },
    ]);
    // Sans affectation : tout le prévu à la personne en charge de l'élément.
    expect(s.rows.find((r) => r.itemId === b.id)!.byPerson).toEqual([{ personId: w.person('Paul'), name: 'Paul', actual: 0, planned: 4 }]);
  });

  it('le lecteur des restes ne rend que les éléments demandés, et rien quand le module ne le fournit pas', async () => {
    // Relance 7 (n4) : horloge fixée (seule `Date`), jeudi 19 novembre 2026, 23 h 59 du poste — jamais de bascule de minuit entre la lecture du
    // serveur et l'attente. 23 h 59 locales : le jour UTC peut déjà être le lendemain, le jour attendu reste le jour local.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 10, 19, 23, 59, 0) });
    const w = await solo();
    const a = await w.action('Migration', { responsable: 'Claire', charge: 10, echeance: FAR });
    const b = await w.action('Recette', { responsable: 'Paul', charge: 4, echeance: FAR });
    await w.setFor('Claire', a.id, 4);
    await w.setFor('Paul', b.id, 1);
    const source = w.app.requireSession().service<WorkloadRemainingSource>(TIMESHEETS_REMAINING_SERVICE, () => NO_REMAINING_SOURCE);
    expect([...source.forProject(w.alpha)!.byItem]).toEqual([[a.id, 6], [b.id, 3]]);
    expect([...source.forProject(w.alpha, (id) => id === b.id)!.byItem]).toEqual([[b.id, 3]]);
    // Jour **local** du poste (comme les réunions et les rapports), jamais le jour UTC.
    expect(source.forProject(w.alpha)!.asOf).toBe('2026-11-19');
    expect(source.forProject('inconnu')).toBeNull();
    expect(NO_REMAINING_SOURCE.forProject(w.alpha)).toBeNull();
  });
});

describe('BAO-4 étape 2 : même règle en lecture partielle, sur les seuls éléments lus', () => {
  it('un compte qui ne lit qu’un élément voit son reste, comme les autres ; rien d’un élément non lu ; aucun refus inscrit', async () => {
    env = testEnv();
    const a: BackendApp = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
    const a1 = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Migration', fields: { responsable: 'Claire', charge: 10, echeance: FAR } });
    const a2 = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Recette', fields: { responsable: 'Paul', charge: 4, echeance: FAR } });
    const a3 = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Secret en retard', fields: { responsable: 'Zoé', charge: 8, echeance: PAST } });
    const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
    const account = async (name: string, permissions: readonly AccessPermission[]) => {
      const acc = await a.call('access.createAccount', { name });
      const role = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions: [...permissions] });
      await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'workspace' } });
      return acc.id;
    };
    const READ = { kind: 'nature', nature: 'read' } as const;
    // Léa : lecture des fiches de projet et du groupe « Budget et charge » sur l'espace, mais d'un seul élément.
    const readGroup = (group: string): AccessPermission => ({ grant: { kind: 'group', group, nature: 'read' }, scope: { kind: 'workspace' } });
    const lea = await account('Léa', [readGroup('projects'), readGroup('finance'), { grant: READ, scope: { kind: 'object', objectId: a1.id } }]);
    const olga = await account('Olga', ACCESS_PRESETS.find((p) => p.key === 'observateur')!.permissions);
    let people = (await a.call('people.list')).people;
    for (const name of ['Marc', 'Claire', 'Paul', 'Zoé', 'Léa', 'Olga']) people = (await a.call('people.add', { name })).people;
    const person = (name: string) => people.find((p) => p.name === name)!.id;
    const set = (name: string, itemId: string, quantity: number) => a.call('timesheets.setFor', { projectId: alpha, personId: person(name), entries: [{ itemId, day: MON, quantity }] });
    await set('Claire', a1.id, 4);
    await set('Paul', a2.id, 1);
    await set('Zoé', a3.id, 3);
    const denials = () => a.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'access_denial'`)!.n;

    // Lecteur complet (Administrateur, puis Observatrice) : les trois restes, et la phrase du retard.
    const full = await a.call('finance.workload', { projectId: alpha });
    expect(totals(full)).toEqual([['Claire', 6, 0], ['Paul', 3, 0], ['Zoé', 5, 5]]);
    expect(full.explanations.filter((e) => e.includes(LATE))).toHaveLength(1);
    await a.call('access.selectAccount', { accountId: olga });
    expect(await a.call('finance.workload', { projectId: alpha })).toEqual(full);
    // Le prévu par personne suit le droit du détail par personne : l'Observatrice ne reçoit aucune ligne par personne.
    const seen = await a.call('timesheets.summary', { projectId: alpha });
    expect(seen.rows.map((r) => [r.title, r.planned, r.actual, r.remaining])).toEqual([['Migration', 10, 4, 6], ['Recette', 4, 1, 3], ['Secret en retard', 8, 3, 5]]);
    // (Son propre prévu : essai « prévu par personne et droits » ci-dessous ; ici elle n'a la charge de rien.)
    for (const r of seen.rows) expect(r.byPerson, r.title).toBeUndefined();

    // Léa ne lit que « Migration » : le reste de cet élément, par la même règle ; rien des deux autres.
    await a.call('access.selectAccount', { accountId: lea });
    const before = denials();
    const partial = await a.call('finance.workload', { projectId: alpha });
    expect(totals(partial)).toEqual([['Claire', 6, 0]]);
    expect(partial.resources[0]!.cells.flatMap((c) => c.contributions)).toEqual([{ itemId: a1.id, ref: a1.ref, title: 'Migration', load: 6 }]);
    expect(partial.unscheduled).toEqual([]);
    expect(partial.explanations.some((e) => e.includes(RULE))).toBe(true);
    expect(partial.explanations.some((e) => e.includes(LATE))).toBe(false);
    const text = JSON.stringify(partial);
    for (const hidden of ['Recette', 'Secret', 'Paul', 'Zoé', a2.id, a3.id]) expect(text, hidden).not.toContain(hidden);
    // La réponse est celle que le module rendrait si les éléments non lus n'existaient pas.
    await a.call('access.selectAccount', { accountId: admin.id });
    await a.call('items.delete', { id: a2.id, rev: a2.rev });
    await a.call('items.delete', { id: a3.id, rev: a3.rev });
    expect(numbers(await a.call('finance.workload', { projectId: alpha }))).toEqual(numbers(partial));
    expect((await a.call('finance.workload', { projectId: alpha })).explanations).toEqual(partial.explanations);
    expect(denials()).toBe(before);
  });
});

describe('BAO-4 relance 6 (R5-D1 b) : la charge partagée du portefeuille suit la règle du retard', () => {
  const PORTFOLIO_LATE = 'est compté « non planifié », comme dans l’onglet « Charge » du projet';
  /** Cellules (période, charge) et charge non planifiée d'une ressource, onglet « Charge » puis portefeuille. */
  const finCells = (w: WorkloadSummary, name: string) => {
    const r = w.resources.find((x) => x.resource === name);
    return { cells: (r?.cells ?? []).map((c) => [c.period, c.load]), unscheduled: r?.unscheduled ?? 0 };
  };
  const sharedCells = (s: SharedWorkload, name: string) => {
    const r = s.groups[0]?.resources.find((x) => x.resource === name);
    return { cells: (r?.cells ?? []).map((c) => [c.period, c.load]), unscheduled: r?.unscheduled ?? 0 };
  };

  it('élément en retard sans aucun temps : « non planifié » au portefeuille comme dans l’onglet « Charge » ; cellule du portefeuille = cellule de l’onglet', async () => {
    // Relance 7 (n4) : horloge fixée (seule `Date`), jeudi 19 novembre 2026, 10 h du poste : le jour de la phrase ne bascule jamais à minuit.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 10, 19, 10, 0, 0) });
    const w = await solo();
    const late = await w.action('En retard', { responsable: 'Claire', charge: 10, debut: '2019-12-30', echeance: PAST });
    await w.action('À venir', { responsable: 'Claire', charge: 2, echeance: FAR });
    const fin = await w.workload();
    const shared = await w.app.call('portfolio.workload', { period: 'week' });
    expect(finCells(fin, 'Claire')).toEqual({ cells: [[periodOfWeek(FAR), 2]], unscheduled: 10 });
    expect(sharedCells(shared, 'Claire')).toEqual(finCells(fin, 'Claire'));
    expect(shared.groups[0]!.unscheduled.map((c) => [c.itemId, c.load])).toEqual([[late.id, 10]]);
    expect(shared.explanations.find((e) => e.includes(PORTFOLIO_LATE))).toContain('avant le 19/11/2026');
    // D15 faite (BAO-5 étape 2, D-267 ; accordé par la coordination, demande D10 de BAO-5) : le portefeuille reprend les restes à faire — la phrase le dit.
    expect(shared.explanations.some((e) => e.includes('un objet qui a des temps passés ou un reste à faire réestimé (onglet « Temps ») compte pour son reste à faire'))).toBe(true);
  });

  it('même règle au recalcul en lecture partielle : un compte qui ne lit que l’élément en retard le voit « non planifié » ; rien de l’élément non lu', async () => {
    env = testEnv();
    const a: BackendApp = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
    const late = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'En retard', fields: { responsable: 'Claire', charge: 10, echeance: PAST } });
    await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Secret à venir', fields: { responsable: 'Zoé', charge: 4, echeance: FAR } });
    await a.call('access.enableTeam', { confirm: true, accountName: 'Marc' });
    const acc = await a.call('access.createAccount', { name: 'Léa' });
    const readGroup = (group: string): AccessPermission => ({ grant: { kind: 'group', group, nature: 'read' }, scope: { kind: 'workspace' } });
    const role = await a.call('access.createRole', { name: 'Rôle de Léa', permissions: [readGroup('projects'), readGroup('finance'), readGroup('portfolio'), { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: late.id } }] });
    await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'workspace' } });
    await a.call('access.selectAccount', { accountId: acc.id });
    const fin = await a.call('finance.workload', { projectId: alpha });
    const shared = await a.call('portfolio.workload', { period: 'week' });
    expect(finCells(fin, 'Claire')).toEqual({ cells: [], unscheduled: 10 });
    expect(sharedCells(shared, 'Claire')).toEqual(finCells(fin, 'Claire'));
    expect(shared.groups[0]!.unscheduled.map((c) => [c.itemId, c.load])).toEqual([[late.id, 10]]);
    expect(shared.explanations.some((e) => e.includes(PORTFOLIO_LATE))).toBe(true);
    expect(JSON.stringify(shared)).not.toContain('Secret');
    expect(JSON.stringify(shared)).not.toContain('Zoé');
  });
});

describe('BAO-4 étape 2 : jour du serveur', () => {
  it('le reste part du jour local du poste (inclus), pas du jour UTC', async () => {
    env = testEnv();
    const app: BackendApp = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    const alpha = (await app.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
    const source = app.requireSession().service<WorkloadRemainingSource>(TIMESHEETS_REMAINING_SERVICE, () => NO_REMAINING_SOURCE);
    // 20 novembre 2026, 23 h 30 UTC : à Auckland (UTC + 13), le poste est déjà au 21.
    const tz = process.env.TZ;
    process.env.TZ = 'Pacific/Auckland';
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-20T23:30:00.000Z') });
    try {
      expect(source.forProject(alpha)!.asOf).toBe('2026-11-21');
    } finally {
      vi.useRealTimers();
      if (tz === undefined) delete process.env.TZ;
      else process.env.TZ = tz;
    }
  });
});

describe('BAO-4 étape 2 : prévu par personne et droits', () => {
  it('chacun reçoit son prévu ; le prévu des autres exige le détail par personne ET la lecture des affectations ; aucun refus inscrit', async () => {
    env = testEnv();
    const a: BackendApp = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
    const a1 = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Migration', fields: { responsable: 'Claire', charge: 10, echeance: FAR } });
    const a2 = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Recette', fields: { responsable: 'Paul', charge: 4, echeance: FAR } });
    const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
    const account = async (name: string, permissions: readonly AccessPermission[]) => {
      const acc = await a.call('access.createAccount', { name });
      const role = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions: [...permissions] });
      await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'workspace' } });
      return acc.id;
    };
    const WS = { kind: 'workspace' } as const;
    const readGroup = (group: string): AccessPermission => ({ grant: { kind: 'group', group, nature: 'read' }, scope: WS });
    const capability = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });
    const preset = (key: string) => ACCESS_PRESETS.find((p) => p.key === key)!.permissions;
    const claire = await account('Claire', preset('contributeur'));
    const olga = await account('Olga', preset('observateur'));
    // Rôles sur mesure : lire les projets et les éléments, saisir pour une autre personne — sans, puis avec, la lecture des affectations.
    const SANS = [readGroup('projects'), readGroup('items'), capability('timesheets.setFor')];
    const remi = await account('Rémi', SANS);
    const sam = await account('Sam', [...SANS, capability('resources.project')]);
    let people = (await a.call('people.list')).people;
    for (const name of ['Marc', 'Claire', 'Paul', 'Olga', 'Rémi', 'Sam']) people = (await a.call('people.add', { name })).people;
    const person = (name: string) => people.find((p) => p.name === name)!.id;
    // « Migration » : Claire 60 %, Olga 40 %. « Recette » : Rémi 50 %, le reste (50 %) à Paul, en charge de l'élément.
    await a.call('resources.assign', { projectId: alpha, itemId: a1.id, parts: [{ personId: person('Claire'), percent: 60 }, { personId: person('Olga'), percent: 40 }] });
    await a.call('resources.assign', { projectId: alpha, itemId: a2.id, parts: [{ personId: person('Rémi'), percent: 50 }] });
    await a.call('timesheets.setFor', { projectId: alpha, personId: person('Claire'), entries: [{ itemId: a1.id, day: MON, quantity: 4 }] });
    const denials = () => a.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'access_denial'`)!.n;
    const before = denials();
    const summary = async (accountId: string) => {
      await a.call('access.selectAccount', { accountId });
      const s = await a.call('timesheets.summary', { projectId: alpha });
      return { canManage: s.canManage, rows: s.rows.map((r) => ({ title: r.title, minePlanned: r.minePlanned, byPerson: r.byPerson })), text: JSON.stringify(s) };
    };

    // Une Contributrice et une Observatrice : chacune son prévu, jamais une ligne par personne.
    expect((await summary(claire)).rows).toEqual([
      { title: 'Migration', minePlanned: 6, byPerson: undefined },
      { title: 'Recette', minePlanned: undefined, byPerson: undefined },
    ]);
    const forOlga = await summary(olga);
    expect(forOlga.rows).toEqual([
      { title: 'Migration', minePlanned: 4, byPerson: undefined },
      { title: 'Recette', minePlanned: undefined, byPerson: undefined },
    ]);
    expect(forOlga.text).not.toContain(person('Claire'));

    // Rémi saisit pour les autres et lit le réalisé par personne, mais ne lit pas les affectations : aucun prévu par personne, aucune
    // personne citée pour sa seule part ; son propre prévu lui reste.
    const forRemi = await summary(remi);
    expect(forRemi.canManage).toBe(true);
    expect(forRemi.rows).toEqual([
      { title: 'Migration', minePlanned: undefined, byPerson: [{ personId: person('Claire'), name: 'Claire', actual: 4 }] },
      { title: 'Recette', minePlanned: 2, byPerson: [] },
    ]);
    for (const hidden of [person('Olga'), person('Paul'), 'Olga', 'Paul']) expect(forRemi.text, hidden).not.toContain(hidden);

    // Sam a les deux droits ; l'Administrateur aussi : le prévu par personne.
    const complete = [
      {
        title: 'Migration',
        minePlanned: undefined,
        byPerson: [
          { personId: person('Claire'), name: 'Claire', actual: 4, planned: 6 },
          { personId: person('Olga'), name: 'Olga', actual: 0, planned: 4 },
        ],
      },
      {
        title: 'Recette',
        minePlanned: undefined,
        byPerson: [
          { personId: person('Paul'), name: 'Paul', actual: 0, planned: 2 },
          { personId: person('Rémi'), name: 'Rémi', actual: 0, planned: 2 },
        ],
      },
    ];
    expect((await summary(sam)).rows).toEqual(complete);
    expect((await summary(admin.id)).rows).toEqual(complete);
    // Aucune de ces lectures n'a inscrit de refus.
    expect(denials()).toBe(before);
  }, 120_000);
});
