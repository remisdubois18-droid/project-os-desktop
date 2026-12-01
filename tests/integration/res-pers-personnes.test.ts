/**
 * RES-PERS (UC-18, UC-16, UC-36) — la liste des personnes contre le vrai serveur : inscription, renommage (aucun alias posé, relance 1),
 * fusion **confirmée** seulement, fusion défaite, aucun élément réécrit, aucun événement au Journal ; la charge du projet et la charge
 * partagée regroupent par personne, capacité et jours de travail compris ; en équipe, lecture pour tout compte, écriture pour
 * l'Administrateur (et, depuis RES-PERS2, les responsables de projet : `res-pers2-suite.test.ts`), et le nom d'un compte fait foi. Dates écrites en dur (semaine du lundi 5 octobre 2026).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { buildRules } from '../../src/core/access/catalog';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => vi.useRealTimers()); // R5-D1 (a), BAO-4 relance 6 : horloge rendue après chaque essai.
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const METHOD = pilotageSimpleMethod();

async function world() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  await a.call('methods.importDefinition', { definition: METHOD });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: METHOD.key, fields: {} });
  const beta = await a.call('projects.create', { name: 'Beta', methodKey: METHOD.key, fields: {} });
  const action = (projectId: string, title: string, fields: Record<string, string | number>) => a.call('items.create', { projectId, typeKey: 'action', title, fields });
  return { a, alpha, beta, action };
}
const names = (s: { people: { name: string; aliases: { name: string }[] }[] }) => s.people.map((p) => [p.name, p.aliases.map((x) => x.name)]);
const counts = (a: BackendApp) => ({
  events: a.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n,
  people: a.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM people')!.n,
  aliases: a.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM people_aliases')!.n,
});

describe('RES-PERS : la liste des personnes', () => {
  it('départ vide ; inscrire, refuser un doublon, renommer (aucun alias posé : l’ancien nom redevient libre), retirer', async () => {
    const { a } = await world();
    expect(await a.call('people.list')).toEqual({ people: [], distinct: [], accountLinks: [] });
    expect(names(await a.call('people.add', { name: '  Jean Martin ' }))).toEqual([['Jean Martin', []]]);
    await expect(a.call('people.add', { name: 'Jean Martin' })).rejects.toMatchObject({ code: 'VALIDATION', message: 'Une personne de la liste s’appelle déjà « Jean Martin ».' });
    await expect(a.call('people.add', { name: '   ' })).rejects.toMatchObject({ code: 'VALIDATION' });
    const [jean] = (await a.call('people.list')).people;
    expect(jean).toMatchObject({ accountId: null, aliases: [] });
    // Renommer ne fusionne rien (relance 1, B2) : aucun alias, aucune ligne signée.
    expect(names(await a.call('people.rename', { id: jean!.id, name: 'Jean Martin-Dupont' }))).toEqual([['Jean Martin-Dupont', []]]);
    expect(counts(a)).toMatchObject({ people: 1, aliases: 0 });
    // Garder l'ancien nom compté avec la personne : une fusion confirmée ; il ne peut alors plus devenir une autre personne.
    expect(names(await a.call('people.merge', { keep: 'Jean Martin-Dupont', absorb: 'Jean Martin', confirmed: true }))).toEqual([['Jean Martin-Dupont', ['Jean Martin']]]);
    await expect(a.call('people.add', { name: 'Jean Martin' })).rejects.toMatchObject({ message: '« Jean Martin » est déjà une autre écriture de « Jean Martin-Dupont ».' });
    // Reprendre comme nom cette écriture déjà fusionnée : les deux s'échangent, sans alias nouveau.
    expect(names(await a.call('people.rename', { id: jean!.id, name: 'Jean Martin' }))).toEqual([['Jean Martin', ['Jean Martin-Dupont']]]);
    expect(counts(a)).toMatchObject({ people: 1, aliases: 1 });
    expect(await a.call('people.remove', { id: jean!.id })).toEqual({ people: [], distinct: [], accountLinks: [] });
    expect(counts(a)).toMatchObject({ people: 0, aliases: 0 });
    await expect(a.call('people.remove', { id: jean!.id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('une fusion ne s’écrit que confirmée : sans `confirmed: true`, refus à la frontière et rien d’écrit', async () => {
    const { a } = await world();
    for (const bad of [{ keep: 'Jean Martin', absorb: 'J. Martin' }, { keep: 'Jean Martin', absorb: 'J. Martin', confirmed: false }, { keep: 'Jean Martin', absorb: 'J. Martin', confirmed: 'oui' }]) {
      await expect(a.call('people.merge', bad as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    }
    expect(counts(a)).toMatchObject({ people: 0, aliases: 0 });
  });

  it('fusion confirmée : la personne gardée est créée, l’autre écriture devient son alias, avec qui a confirmé et quand ; rien au Journal, aucun élément réécrit', async () => {
    const { a, alpha, action } = await world();
    const item = await action(alpha.id, 'Serveurs', { responsable: 'J. Martin', charge: 4, echeance: '2026-10-08' });
    const before = counts(a);
    const state = await a.call('people.merge', { keep: 'Jean Martin', absorb: 'J. Martin', confirmed: true });
    expect(state.people).toEqual([{ id: expect.any(String), name: 'Jean Martin', accountId: null, aliases: [{ name: 'J. Martin', confirmedAt: expect.any(String), confirmedBy: 'Testeur' }] }]);
    expect(counts(a)).toEqual({ events: before.events, people: 1, aliases: 1 });
    // L'élément garde le nom saisi, sa révision et sa date de modification.
    const after = await a.call('items.get', { id: item.id });
    expect(after.fields.responsable).toBe('J. Martin');
    expect({ rev: after.rev, updatedAt: after.updatedAt }).toEqual({ rev: item.rev, updatedAt: item.updatedAt });
    // Refus : déjà fusionnées ; même écriture.
    await expect(a.call('people.merge', { keep: 'Jean Martin', absorb: 'J. Martin', confirmed: true })).rejects.toMatchObject({ code: 'VALIDATION', message: '« J. Martin » est déjà une autre écriture de « Jean Martin ».' });
    await expect(a.call('people.merge', { keep: 'Jean Martin', absorb: ' Jean Martin ', confirmed: true })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(counts(a)).toEqual({ events: before.events, people: 1, aliases: 1 });
  });

  it('fusion de deux personnes inscrites : une écriture à la fois (relance 1, B3), la personne absorbée quitte la liste ; défaire une fusion rend l’écriture à elle-même', async () => {
    const { a } = await world();
    await a.call('people.merge', { keep: 'Jean Martin', absorb: 'J. Martin', confirmed: true });
    await a.call('people.merge', { keep: 'Martin Jean', absorb: 'M. Jean', confirmed: true });
    // « Martin Jean » a sa propre autre écriture : elle n'est pas absorbée d'un bloc ; chaque écriture se confirme.
    await expect(a.call('people.merge', { keep: 'Jean Martin', absorb: 'Martin Jean', confirmed: true })).rejects.toMatchObject({ code: 'VALIDATION' });
    const [martin] = (await a.call('people.list')).people.filter((p) => p.name === 'Martin Jean');
    await a.call('people.unmerge', { id: martin!.id, alias: 'M. Jean' });
    await a.call('people.merge', { keep: 'Jean Martin', absorb: 'Martin Jean', confirmed: true });
    const merged = await a.call('people.merge', { keep: 'Jean Martin', absorb: 'M. Jean', confirmed: true });
    expect(names(merged)).toEqual([['Jean Martin', ['J. Martin', 'Martin Jean', 'M. Jean']]]);
    const jean = merged.people[0]!;
    expect(names(await a.call('people.unmerge', { id: jean.id, alias: 'Martin Jean' }))).toEqual([['Jean Martin', ['J. Martin', 'M. Jean']]]);
    await expect(a.call('people.unmerge', { id: jean.id, alias: 'Martin Jean' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    // L'écriture libérée peut redevenir une personne.
    expect(names(await a.call('people.add', { name: 'Martin Jean' }))).toEqual([['Jean Martin', ['J. Martin', 'M. Jean']], ['Martin Jean', []]]);
  });

  it('hors équipe : lier un compte est refusé, rien n’est écrit', async () => {
    const { a } = await world();
    const [p] = (await a.call('people.add', { name: 'Ana' })).people;
    await expect(a.call('people.setAccount', { id: p!.id, accountId: 'compte-inconnu' })).rejects.toMatchObject({ code: 'VALIDATION', message: 'Lier une personne à un compte demande un espace en équipe.' });
    expect((await a.call('people.list')).people[0]!.accountId).toBeNull();
  });
});

describe('RES-PERS : la charge regroupe par personne', () => {
  it('charge du projet : avant la fusion deux ressources ; après, une seule, capacité appliquée à la somme ; la fusion défaite rend les deux', async () => {
    // R5-D1 (a), BAO-4 relance 6 : horloge fixée (seule `Date`), lundi 5 octobre 2026, 10 h du poste — l’essai suppose ce jour ;
    // sans elle, ses dates passées rendent l’élément « non planifié » (D-264, question 4).
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 9, 5, 10, 0, 0) });
    const { a, alpha, action } = await world();
    await action(alpha.id, 'Serveurs', { responsable: 'Jean Martin', charge: 3, echeance: '2026-10-07' });
    await action(alpha.id, 'Bascule', { responsable: 'J. Martin', charge: 4, echeance: '2026-10-08' });
    await a.call('finance.setCapacity', { projectId: alpha.id, resource: 'Jean Martin', capacity: 5 });
    const rows = async () => (await a.call('finance.workload', { projectId: alpha.id })).resources.map((r) => [r.resource, r.total, r.capacity, r.overloadedPeriods]);
    expect(await rows()).toEqual([['J. Martin', 4, null, 0], ['Jean Martin', 3, 5, 0]]);
    const merged = await a.call('people.merge', { keep: 'Jean Martin', absorb: 'J. Martin', confirmed: true });
    expect(await rows()).toEqual([['Jean Martin', 7, 5, 1]]);
    const w = await a.call('finance.workload', { projectId: alpha.id });
    expect(w.alerts.map((x) => x.message)).toEqual([expect.stringContaining('Jean Martin — Semaine du 05/10/2026 : 7 j pour une capacité du projet de 5 j')]);
    expect(w.explanations).toContain('Liste des personnes : « J. Martin » est comptée avec « Jean Martin » (fusion confirmée dans la liste des personnes ; les éléments gardent le nom saisi).');
    await a.call('people.unmerge', { id: merged.people[0]!.id, alias: 'J. Martin' });
    expect(await rows()).toEqual([['J. Martin', 4, null, 0], ['Jean Martin', 3, 5, 0]]);
  });

  it('charge partagée : une personne sur deux projets, capacité partagée appliquée à la somme, signalement d’écritures voisines levé par la fusion', async () => {
    // R5-D1 (b), BAO-4 relance 6 : horloge fixée (seule `Date`), lundi 5 octobre 2026, 10 h du poste — l’essai suppose ce jour ; depuis que la
    // charge partagée suit la règle du retard, ses dates passées rendraient l’élément « non planifié » (D-264, question 4).
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 9, 5, 10, 0, 0) });
    const { a, alpha, beta, action } = await world();
    await action(alpha.id, 'Serveurs', { responsable: 'Jean Martin', charge: 3, echeance: '2026-10-07' });
    await action(beta.id, 'Bascule', { responsable: 'J. Martin', charge: 4, echeance: '2026-10-08' });
    await a.call('portfolio.setCapacity', { resource: 'Jean Martin', unit: 'j', period: 'week', capacity: 5 });
    const before = await a.call('portfolio.workload', { period: 'week' });
    expect(before.groups[0]!.resources.map((r) => [r.resource, r.total, r.overloadedPeriods])).toEqual([['J. Martin', 4, 0], ['Jean Martin', 3, 0]]);
    expect(before.nameWarnings.filter((n) => n.kind === 'variants').map((n) => n.names)).toEqual([['J. Martin', 'Jean Martin']]);
    await a.call('people.merge', { keep: 'Jean Martin', absorb: 'J. Martin', confirmed: true });
    const after = await a.call('portfolio.workload', { period: 'week' });
    expect(after.groups[0]!.resources.map((r) => [r.resource, r.total, r.capacity, r.overloadedPeriods])).toEqual([['Jean Martin', 7, 5, 1]]);
    expect(after.groups[0]!.resources[0]!.byProject.map((p) => [p.projectName, p.total])).toEqual([['Alpha', 3], ['Beta', 4]]);
    expect(after.nameWarnings.filter((n) => n.kind === 'variants')).toEqual([]);
    expect(after.alerts.map((x) => x.resource)).toEqual(['Jean Martin']);
  });

  it('une fusion suit les jours de travail rattachés au nom : ceux notés sous l’alias réduisent la capacité de la personne', async () => {
    // R5-D1 (a), BAO-4 relance 6 : horloge fixée (seule `Date`), lundi 5 octobre 2026, 10 h du poste — l’essai suppose ce jour ;
    // sans elle, ses dates passées rendent l’élément « non planifié » (D-264, question 4).
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 9, 5, 10, 0, 0) });
    const { a, alpha, action } = await world();
    await action(alpha.id, 'Recette', { responsable: 'Jean Martin', charge: 4, echeance: '2026-10-06' });
    await a.call('finance.setCapacity', { projectId: alpha.id, resource: 'Jean Martin', capacity: 5 });
    await a.call('workcal.setPerson', { account: null, name: 'J. Martin', rhythms: [], off: [{ from: '2026-10-07', to: '2026-10-08', part: 'day' }], worked: [] });
    const jean = async () => (await a.call('finance.workload', { projectId: alpha.id })).resources.find((r) => r.resource === 'Jean Martin')!;
    expect((await jean()).cells[0]).toMatchObject({ load: 4, overload: false });
    await a.call('people.merge', { keep: 'Jean Martin', absorb: 'J. Martin', confirmed: true });
    expect((await jean()).days).toEqual({ origin: 'person', person: 'J. Martin' });
    expect((await jean()).cells[0]).toMatchObject({ load: 4, capacity: 3, overload: true });
    // Les jours de travail eux-mêmes ne sont pas réécrits.
    expect((await a.call('workcal.get')).people.map((p) => p.name)).toEqual(['J. Martin']);
  });
});

describe('RES-PERS : en équipe', () => {
  async function team() {
    const w = await world();
    const admin = (await w.a.call('access.enableTeam', { confirm: true, accountName: 'Marc Petit' })).currentAccount!;
    const other = await w.a.call('access.createAccount', { name: 'Sophie Roy' });
    return { ...w, admin, other };
  }

  // RES-PERS2 (D-255, « aussi les chefs de projet » ; D-256, retirer : « Oui, eux aussi ») : toutes les écritures sont des écritures ordinaires (voir `res-pers2-suite.test.ts`).
  it('catalogue : lecture ordinaire (toute portée), écritures ordinaires de l’espace (retirer compris), jamais la règle par défaut, « toujours permise » ni « tout compte »', () => {
    const rules = buildRules(API_MODULE_PARAMS);
    expect(rules.get('people.list')).toMatchObject({ nature: 'read', group: 'access', anyScope: true });
    expect(rules.get('people.list')!.anyAccount).toBeUndefined();
    expect(rules.get('people.list')!.always).toBeUndefined();
    for (const m of ['people.add', 'people.rename', 'people.setAccount', 'people.remove', 'people.merge', 'people.unmerge']) {
      expect(rules.get(m), m).toMatchObject({ nature: 'write', group: 'access', anyScope: true });
      expect(rules.get(m)!.always, m).toBeUndefined();
      expect(rules.get(m)!.anyAccount, m).toBeUndefined();
    }
  });

  it('un compte qui lit un seul projet lit la liste mais ne fusionne ni n’inscrit ; un compte sans attribution ne la lit pas ; l’Administrateur écrit', async () => {
    const { a, alpha, admin, other } = await team();
    await a.call('people.add', { name: 'Ana Prestataire' });
    // Sans aucune attribution : ni lecture ni écriture.
    await a.call('access.selectAccount', { accountId: other.id });
    await expect(a.call('people.list')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    // Lecture d'un seul projet : la liste est lue (les champs « personne » la proposent), rien ne s'écrit.
    await a.call('access.selectAccount', { accountId: admin.id });
    const role = await a.call('access.createRole', { name: 'Un projet', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: alpha.id } }] });
    await a.call('access.assign', { accountId: other.id, roleId: role.id, scope: { kind: 'project', projectId: alpha.id } });
    await a.call('access.selectAccount', { accountId: other.id });
    expect(names(await a.call('people.list'))).toEqual([['Ana Prestataire', []]]);
    await expect(a.call('people.merge', { keep: 'Ana Prestataire', absorb: 'A. Prestataire', confirmed: true })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(a.call('people.add', { name: 'Autre' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(counts(a)).toMatchObject({ people: 1, aliases: 0 });
    await a.call('access.selectAccount', { accountId: admin.id });
    const merged = await a.call('people.merge', { keep: 'Ana Prestataire', absorb: 'A. Prestataire', confirmed: true });
    expect(merged.people[0]!.aliases).toEqual([{ name: 'A. Prestataire', confirmedAt: expect.any(String), confirmedBy: 'Marc Petit' }]);
  }, 60_000);

  it('le nom d’un compte fait foi : garder le nom du compte lie la personne au compte ; en faire l’alias d’un autre nom est refusé ; deux comptes ne se fusionnent pas', async () => {
    const { a, admin, other } = await team();
    const linked = await a.call('people.merge', { keep: 'Sophie Roy', absorb: 'S. Roy', confirmed: true });
    expect(linked.people).toMatchObject([{ name: 'Sophie Roy', accountId: other.id, aliases: [{ name: 'S. Roy' }] }]);
    await expect(a.call('people.merge', { keep: 'M. Petit', absorb: 'Marc Petit', confirmed: true })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: '« Marc Petit » est le nom d’un compte de l’équipe : gardez ce nom (le nom du compte fait foi), et fusionnez l’autre écriture avec lui.',
    });
    await expect(a.call('people.merge', { keep: 'Sophie Roy', absorb: 'Marc Petit', confirmed: true })).rejects.toMatchObject({ code: 'VALIDATION', message: '« Sophie Roy » et « Marc Petit » sont deux comptes de l’équipe : deux comptes ne se fusionnent pas.' });
    expect(counts(a)).toMatchObject({ people: 1, aliases: 1 });
    // Une personne déjà liée à un compte ne devient pas l'alias d'un nom sans compte, ni du nom d'un autre compte : rien n'est écrit.
    await expect(a.call('people.merge', { keep: 'Sophie R.', absorb: 'Sophie Roy', confirmed: true })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: '« Sophie Roy » est liée à un compte de l’équipe : le nom du compte fait foi, gardez ce nom et fusionnez l’autre écriture avec lui.',
    });
    await expect(a.call('people.merge', { keep: 'Marc Petit', absorb: 'S. Roy', confirmed: true })).rejects.toMatchObject({ code: 'VALIDATION', message: '« S. Roy » est déjà une autre écriture de « Sophie Roy » : défaites d’abord cette fusion dans la liste des personnes.' });
    expect(names(await a.call('people.list'))).toEqual([['Sophie Roy', ['S. Roy']]]);
    expect((await a.call('people.list')).people[0]!.accountId).toBe(other.id);
    // Lier une personne sans compte à un compte d'un autre nom : c'est une fusion, confirmée (relance 1, B2) ; elle prend le nom du compte, son ancien nom devient un alias.
    // EQUIPE-DROITS 5a (D-274, réponse 10) : on ne se relie pas soi-même — le lien au compte de Marc Petit est fait par une autre responsable, Paule.
    const [mp] = (await a.call('people.add', { name: 'M. Petit' })).people.filter((p) => p.name === 'M. Petit');
    await expect(a.call('people.setAccount', { id: mp!.id, accountId: admin.id, confirmed: true })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const paule = await a.call('access.createAccount', { name: 'Paule Adjointe' });
    await a.call('access.assign', { accountId: paule.id, roleId: (await a.call('access.createRole', { name: 'Adjointe', fromPreset: 'responsable-projet' })).id, scope: { kind: 'workspace' } });
    await a.call('access.selectAccount', { accountId: paule.id });
    await expect(a.call('people.setAccount', { id: mp!.id, accountId: admin.id })).rejects.toMatchObject({ code: 'VALIDATION' });
    const set = await a.call('people.setAccount', { id: mp!.id, accountId: admin.id, confirmed: true });
    expect(names(set)).toEqual([['Marc Petit', ['M. Petit']], ['Sophie Roy', ['S. Roy']]]);
    expect(set.people[0]!.accountId).toBe(admin.id);
    // Un compte n'est lié qu'à une personne ; un compte inconnu est refusé.
    const [x] = (await a.call('people.add', { name: 'Autre' })).people.filter((p) => p.name === 'Autre');
    await expect(a.call('people.setAccount', { id: x!.id, accountId: admin.id })).rejects.toMatchObject({ code: 'VALIDATION', message: 'Ce compte est déjà lié à « Marc Petit ».' });
    await expect(a.call('people.setAccount', { id: x!.id, accountId: 'inconnu' })).rejects.toMatchObject({ code: 'VALIDATION', message: 'Ce compte n’est pas un compte actif de l’équipe.' });
    expect((await a.call('people.setAccount', { id: set.people[0]!.id, accountId: null })).people[0]!.accountId).toBeNull();
  }, 60_000);
});

describe('RES-PERS : propre au poste', () => {
  it('le module déclare ses tables propres au poste (RES-PERS2 : les refus mémorisés aussi) et aucune méthode captée', async () => {
    const { BACKEND_MODULES } = await import('../../src/backend/modules/registry');
    const m = BACKEND_MODULES.find((x) => x.id === 'people')!;
    expect(m.replication).toEqual({ stationTables: ['people', 'people_aliases', 'people_distinct', 'people_account_links'], uncapturedMethods: ['people.*'] });
    expect(m.tableScopes).toBeUndefined();
  });
});
