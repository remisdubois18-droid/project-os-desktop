/**
 * BAO-5, relance 1 (UC-18) contre le vrai serveur — corrections de la relecture indépendante :
 *   1. la charge par personne est rendue par le serveur à tout lecteur (`loads`, sans aucun coût) : éléments terminés comptés quand la
 *      méthode le demande, autre écriture rattachée à sa personne, arrondi par part — l'écran ne calcule plus ;
 *   2. le taux d'une personne retirée de la liste n'est plus effacé par une écriture du module (question 5 non tranchée) ;
 *   3. compte limité à des éléments : servi élément par élément quand la lecture du groupe est accordée ; sur « partial », le centre
 *      refuse et inscrit le refus — l'écran s'abstient donc (preuve gardée ici) ;
 *   4. mêmes parts dans un autre ordre : rien n'est écrit ; la fiche ressource écarte la corbeille et les archives.
 * Attendus écrits en dur, jamais recalculés par la fonction essayée.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const METHOD = pilotageSimpleMethod();
/** La même méthode, qui compte les éléments terminés dans la charge (`includeDone`). */
function withDone(): MethodDefinition {
  const def = structuredClone(METHOD) as MethodDefinition & { modules: { finance: { workload: { includeDone?: boolean } } } };
  def.key = 'exemple.simple_pilotage_termines';
  def.name = 'Méthode simple — terminés comptés';
  def.modules.finance.workload.includeDone = true;
  return def;
}
const WS = { kind: 'workspace' } as const;
type Scope = typeof WS | { kind: 'project'; projectId: string };

async function team(method: MethodDefinition = METHOD) {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  await a.call('methods.importDefinition', { definition: method });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: method.key, fields: {} });
  const beta = await a.call('projects.create', { name: 'Beta', methodKey: method.key, fields: {} });
  const action = (projectId: string, title: string, fields: Record<string, string | number>) => a.call('items.create', { projectId, typeKey: 'action', title, fields });
  const person = async (name: string) => (await a.call('people.add', { name })).people.find((p) => p.name === name)!.id;
  const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc Petit' })).currentAccount!;
  const member = async (name: string, role: { fromPreset: string } | { permissions: AccessPermission[] }, scope: Scope = WS) => {
    await a.call('access.selectAccount', { accountId: admin.id });
    const acc = await a.call('access.createAccount', { name });
    const r = await a.call('access.createRole', { name: `Rôle de ${name}`, ...role });
    await a.call('access.assign', { accountId: acc.id, roleId: r.id, scope });
    await a.call('access.selectAccount', { accountId: acc.id });
    return acc;
  };
  const as = (accountId: string) => a.call('access.selectAccount', { accountId });
  return { a, alpha, beta, action, person, admin, member, as };
}
const db = (a: BackendApp) => a.requireSession().db;
const table = (a: BackendApp, name: string) => db(a).all<Record<string, unknown>>(`SELECT * FROM ${name}`);
const count = (a: BackendApp, where: string) => db(a).get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE ${where}`)!.n;
const denials = (a: BackendApp) => count(a, "entity_kind = 'access_denial'");
const rate = (a: BackendApp, personId: string, amount: number | null) => a.call('resources.setRate', { personId, amount, currency: '€', unit: 'j' });

describe('BAO-5 relance 1 — point 1 : la charge par personne vient du serveur, sans aucun coût', () => {
  it('sans le droit des taux, méthode qui compte les terminés : élément terminé compté, autre écriture rattachée à sa personne, arrondi par part ; même charge que le lecteur des taux', async () => {
    const s = await team(withDone());
    const marie = await s.person('Marie Durand');
    const paul = await s.person('Paul Petit');
    await s.a.call('people.merge', { keep: 'Marie Durand', absorb: 'M. Durand', confirmed: true });
    await rate(s.a, marie, 457);
    await rate(s.a, paul, 311);
    // « Fini » : 8 j, terminé, écrit sous l'autre écriture de Marie. Deux éléments de 1 j : Paul 33,33 % de chacun, le reste à Marie.
    const fini = await s.action(s.alpha.id, 'Fini', { responsable: 'M. Durand', charge: 8, echeance: '2026-10-06' });
    await s.a.call('items.transition', { id: fini.id, rev: fini.rev, to: 'terminee' });
    for (const title of ['Tiers 1', 'Tiers 2']) {
      const it = await s.action(s.alpha.id, title, { responsable: 'Marie Durand', charge: 1, echeance: '2026-10-07' });
      await s.a.call('resources.assign', { projectId: s.alpha.id, itemId: it.id, parts: [{ personId: paul, percent: 33.33 }] });
    }
    // Par part : 0,33 + 0,33 = 0,66 pour Paul (et non 0,6666 arrondi à 0,67) ; 8 + 0,67 + 0,67 = 9,34 pour Marie.
    const expected = [{ personId: marie, name: 'Marie Durand', load: 9.34 }, { personId: paul, name: 'Paul Petit', load: 0.66 }];
    const admin = await s.a.call('resources.project', { projectId: s.alpha.id });
    expect(admin.loads).toEqual(expected);
    expect(admin.cost!.people.map((p) => ({ personId: p.personId, name: p.name, load: p.load }))).toEqual(expected);

    await s.member('Sam Lecteur', { fromPreset: 'observateur' });
    const before = denials(s.a);
    const r = await s.a.call('resources.project', { projectId: s.alpha.id });
    expect(r).toMatchObject({ rateAccess: false, rates: null, cost: null });
    expect(r.loads).toEqual(expected);
    // Aucun coût, aucun taux, aucune « charge sans taux » (elle dirait qui a un taux) : trois clés, rien d'autre.
    for (const l of r.loads) expect(Object.keys(l).sort()).toEqual(['load', 'name', 'personId']);
    // Identifiants retirés avant la recherche (BAO-8-D13, coordination D-268) : un identifiant tiré au hasard peut contenir « 457 ».
    const text = JSON.stringify(r).replace(/"(\w*[iI]d)":"[^"]*"/g, '"$1":"<id>"');
    for (const secret of ['457', '311', 'unratedLoad', 'cost":{']) expect(text, secret).not.toContain(secret);
    // D-264 q. 11 (lecture d'ORCH) : l'onglet « Ressources » montre la charge totale par personne, terminées comprises ;
    // l'onglet « Charge » montre le reste à faire, terminées exclues (« Fini » n'y compte pas). Les deux chiffres diffèrent.
    expect((await s.a.call('finance.workload', { projectId: s.alpha.id })).resources.map((x) => [x.resource, x.total])).toEqual([['Marie Durand', 1.34], ['Paul Petit', 0.66]]);
    expect(denials(s.a)).toBe(before);
  }, 60_000);

  it('nom hors de la liste, charge sans ressource et personne retirée : rendus à part, jamais sous une personne de la liste', async () => {
    const s = await team();
    const paul = await s.person('Paul Petit');
    const jean = await s.person('Jean Martin');
    const it = await s.action(s.alpha.id, 'Serveurs', { responsable: 'Zoé Externe', charge: 10 });
    await s.action(s.alpha.id, 'Câblage', { charge: 4 });
    await s.a.call('resources.assign', { projectId: s.alpha.id, itemId: it.id, parts: [{ personId: paul, percent: 20 }, { personId: jean, percent: 30 }] });
    await s.a.call('people.remove', { id: jean });
    await s.member('Sam Lecteur', { fromPreset: 'observateur' });
    const r = await s.a.call('resources.project', { projectId: s.alpha.id });
    // Sans ressource : 4 j de « Câblage » et 3 j de la personne retirée.
    expect(r.loads).toEqual([{ personId: paul, name: 'Paul Petit', load: 2 }, { personId: null, name: 'Zoé Externe', load: 5 }, { personId: null, name: null, load: 7 }]);
  }, 60_000);
});

describe('BAO-5 relance 1 — point 2 : le taux d’une personne retirée n’est plus effacé', () => {
  it('écriture du module par un compte sans le droit des taux, puis par l’Administrateur : la ligne du taux reste, aucun événement de taux, et il n’est toujours ni rendu ni appliqué', async () => {
    const s = await team();
    const jean = await s.person('Jean Martin');
    const j = await s.person('J. Martin');
    const item = await s.action(s.alpha.id, 'Serveurs', { responsable: 'Paul Roux', charge: 10 });
    await rate(s.a, jean, 450);
    await rate(s.a, j, 317);
    await s.a.call('resources.assign', { projectId: s.alpha.id, itemId: item.id, parts: [{ personId: jean, percent: 40 }, { personId: j, percent: 30 }] });
    await s.a.call('people.remove', { id: j });
    const rateEvents = count(s.a, "entity_kind = 'resource_rate'");
    const rows = table(s.a, 'resources_rates');
    expect(rows.map((x) => [x.person_id, x.amount]).sort()).toEqual([[jean, 450], [j, 317]].sort());

    // Un Responsable limité à un projet n'a pas le droit des taux : son affectation n'efface le taux de personne.
    const lea = await s.member('Léa Limitée', { fromPreset: 'responsable-projet' }, { kind: 'project', projectId: s.alpha.id });
    expect((await s.a.call('resources.project', { projectId: s.alpha.id })).rateAccess).toBe(false);
    await s.a.call('resources.assign', { projectId: s.alpha.id, itemId: item.id, parts: [{ personId: jean, percent: 50 }] });
    expect(table(s.a, 'resources_rates')).toEqual(rows);
    expect(count(s.a, "entity_kind = 'resource_rate'")).toBe(rateEvents);

    // L'Administrateur écrit un taux : celui de la personne retirée reste, sans être rendu ni appliqué.
    await s.as(s.admin.id);
    await rate(s.a, jean, 460);
    expect(table(s.a, 'resources_rates').map((x) => [x.person_id, x.amount]).sort()).toEqual([[jean, 460], [j, 317]].sort());
    expect(count(s.a, "entity_kind = 'resource_rate'")).toBe(rateEvents + 1);
    const r = await s.a.call('resources.project', { projectId: s.alpha.id });
    expect(r.rates!.map((x) => x.personId)).toEqual([jean]);
    // Identifiants et heures retirés : leurs chiffres sont quelconques. 317 (le taux gardé) ne paraît nulle part.
    expect(JSON.stringify(r).replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, 'ID').replace(/\d{4}-\d{2}-\d{2}T[\d:.]+Z/g, 'HEURE')).not.toContain('317');
    expect(lea.id).not.toBe(s.admin.id);
  }, 60_000);
});

describe('BAO-5 relance 1 — point 3 : compte limité à un type ou à des éléments', () => {
  it('lecture « Budget et charge » accordée et éléments limités : aperçu « granted », lecture servie élément par élément, sans refus inscrit', async () => {
    const s = await team();
    const marie = await s.person('Marie Durand');
    const serveurs = await s.action(s.alpha.id, 'Serveurs', { responsable: 'Marie Durand', charge: 10 });
    await s.action(s.alpha.id, 'Secret', { responsable: 'Marie Durand', charge: 4 });
    await s.a.call('resources.assign', { projectId: s.alpha.id, itemId: serveurs.id, parts: [{ personId: marie, percent: 60 }] });
    await s.member('Basile Partiel', { permissions: [{ grant: { kind: 'group', group: 'finance', nature: 'read' }, scope: WS }, { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: serveurs.id } }] });
    expect((await s.a.call('access.myPermissions', { projectId: s.alpha.id })).capabilities.find((c) => c.method === 'resources.project')?.decision).toBe('granted');
    const before = denials(s.a);
    const r = await s.a.call('resources.project', { projectId: s.alpha.id });
    expect(r.items.map((i) => [i.title, i.parts.map((p) => [p.name, p.percent])])).toEqual([['Serveurs', [['Marie Durand', 60]]]]);
    // La charge par personne ne compte que l'élément lu : 10 j, pas 14.
    expect(r.loads).toEqual([{ personId: marie, name: 'Marie Durand', load: 10 }]);
    expect(JSON.stringify(r)).not.toContain('Secret');
    expect(denials(s.a)).toBe(before);
  }, 60_000);

  /**
   * Pourquoi l'écran s'abstient sur « partial » (et ne lit pas « pour voir ») : le centre des droits refuse alors `resources.project`
   * avant le service — comme `finance.workload` — et **inscrit le refus au Journal**. Si cet essai devient rouge parce que le centre
   * sert désormais ces comptes, l'écran pourra lire sur « partial » (`resourcesReadMode`).
   */
  it.each(['un élément', 'un type', 'un autre projet'])('droits limités à %s, sans lecture du groupe sur ce projet : aperçu « partial », et l’appel serait refusé avec un refus inscrit', async (name) => {
    const s = await team();
    const serveurs = await s.action(s.alpha.id, 'Serveurs', { responsable: 'Marie Durand', charge: 10 });
    if (name === 'un élément') await s.member('Tom Limité', { permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: serveurs.id } }] });
    else if (name === 'un type') await s.member('Tom Limité', { permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', projectId: s.alpha.id, typeKey: 'action' } as never }] });
    else await s.member('Tom Limité', { fromPreset: 'observateur' }, { kind: 'project', projectId: s.beta.id });
    const decisionOf = async (method: string) => (await s.a.call('access.myPermissions', { projectId: s.alpha.id })).capabilities.find((c) => c.method === method)?.decision;
    expect(await decisionOf('resources.project')).toBe('partial');
    expect(await decisionOf('finance.workload')).toBe('partial');
    const before = denials(s.a);
    await expect(s.a.call('resources.project', { projectId: s.alpha.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(denials(s.a)).toBe(before + 1);
  }, 60_000);
});

describe('BAO-5 relance 1 — point 4 : mineurs', () => {
  it('mêmes parts envoyées dans un autre ordre : rien n’est réécrit, aucun événement', async () => {
    const s = await team();
    const marie = await s.person('Marie Durand');
    const paul = await s.person('Paul Petit');
    const item = await s.action(s.alpha.id, 'Serveurs', { responsable: 'Marie Durand', charge: 10 });
    const assign = (parts: { personId: string; percent: number }[]) => s.a.call('resources.assign', { projectId: s.alpha.id, itemId: item.id, parts });
    const first = await assign([{ personId: marie, percent: 60 }, { personId: paul, percent: 40 }]);
    const rows = table(s.a, 'resources_assignments');
    const events = count(s.a, "entity_kind = 'resource_assignment'");
    expect(await assign([{ personId: paul, percent: 40 }, { personId: marie, percent: 60 }])).toEqual(first);
    expect(table(s.a, 'resources_assignments')).toEqual(rows);
    expect(count(s.a, "entity_kind = 'resource_assignment'")).toBe(events);
    // Un vrai changement reste écrit.
    await assign([{ personId: paul, percent: 60 }, { personId: marie, percent: 40 }]);
    expect(count(s.a, "entity_kind = 'resource_assignment'")).toBe(events + 1);
  }, 60_000);

  it('fiche ressource : un projet archivé ou à la corbeille n’est ni rendu ni compté ; un projet clos reste', async () => {
    const s = await team();
    const marie = await s.person('Marie Durand');
    const gamma = await s.a.call('projects.create', { name: 'Gamma', methodKey: METHOD.key, fields: {} });
    const delta = await s.a.call('projects.create', { name: 'Delta', methodKey: METHOD.key, fields: {} });
    for (const p of [s.alpha, s.beta, gamma, delta]) await s.action(p.id, `Travail ${p.name}`, { responsable: 'Marie Durand', charge: 2 });
    const names = async () => (await s.a.call('resources.person', { personId: marie })).projects.map((p) => p.name);
    expect(await names()).toEqual(['Alpha', 'Beta', 'Delta', 'Gamma']);
    const rev = async (id: string) => (await s.a.call('projects.get', { id })).project.rev;
    await s.a.call('projects.close', { id: delta.id, rev: await rev(delta.id), kind: 'approved', comment: 'Clos pour l’essai' });
    await s.a.call('projects.close', { id: gamma.id, rev: await rev(gamma.id), kind: 'approved', comment: 'Clos pour l’essai' });
    await s.a.call('projects.archive', { id: gamma.id, rev: await rev(gamma.id) });
    await s.a.call('projects.delete', { id: s.beta.id, rev: await rev(s.beta.id) });
    expect(await names()).toEqual(['Alpha', 'Delta']);
  }, 60_000);
});

describe('BAO-5 relance 1 — limite connue, hors des fichiers du chantier (demande D8)', () => {
  /**
   * Le journal local des opérations du poste (`sync_ops`, zone SD) garde les paramètres de toute méthode déclarée « non captée » :
   * le montant d'un taux y reste donc en clair (ligne « local / declared », jamais envoyée). Attendu : aucun montant hors de
   * `resources_rates`. Essai marqué « échec attendu » tant que la demande D8 n'est pas traitée ; il passera au vert ce jour-là
   * (retirer alors `.fails`).
   */
  it.fails('le montant d’un taux n’est gardé nulle part ailleurs que dans la table des taux (journal local du poste compris)', async () => {
    const s = await team();
    const marie = await s.person('Marie Durand');
    await rate(s.a, marie, 457.25);
    const kept = db(s.a).all<{ params: string | null }>("SELECT params FROM sync_ops WHERE method = 'resources.setRate'");
    expect(kept).toHaveLength(1);
    expect(kept[0]!.params ?? '').not.toContain('457.25');
  }, 60_000);
});
