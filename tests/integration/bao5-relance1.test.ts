/**
 * BAO-5, relance 1 (UC-18) contre le vrai serveur — corrections de la relecture indépendante :
 *   1. la charge par personne est rendue par le serveur (`loads`) : éléments terminés comptés quand la méthode le demande, autre
 *      écriture rattachée à sa personne, arrondi par part — l'écran ne calcule plus ;
 *   4. mêmes parts dans un autre ordre : rien n'est écrit ; la fiche ressource écarte la corbeille et les archives.
 * V1 individuelle (D-313) : les points 2 et 3 (droits des comptes) et la limite du journal des opérations (retiré) sont ôtés.
 * Attendus écrits en dur, jamais recalculés par la fonction essayée.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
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
async function solo(method: MethodDefinition = METHOD) {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  await a.call('methods.importDefinition', { definition: method });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: method.key, fields: {} });
  const beta = await a.call('projects.create', { name: 'Beta', methodKey: method.key, fields: {} });
  const action = (projectId: string, title: string, fields: Record<string, string | number>) => a.call('items.create', { projectId, typeKey: 'action', title, fields });
  const person = async (name: string) => (await a.call('people.add', { name })).people.find((p) => p.name === name)!.id;
  return { a, alpha, beta, action, person };
}
const db = (a: BackendApp) => a.requireSession().db;
const table = (a: BackendApp, name: string) => db(a).all<Record<string, unknown>>(`SELECT * FROM ${name}`);
const count = (a: BackendApp, where: string) => db(a).get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE ${where}`)!.n;
const rate = (a: BackendApp, personId: string, amount: number | null) => a.call('resources.setRate', { personId, amount, currency: '€', unit: 'j' });

describe('BAO-5 relance 1 — point 1 : la charge par personne vient du serveur, sans aucun coût', () => {
  it('méthode qui compte les terminés : élément terminé compté, autre écriture rattachée à sa personne, arrondi par part ; même charge que le coût', async () => {
    const s = await solo(withDone());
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
    const r = await s.a.call('resources.project', { projectId: s.alpha.id });
    expect(r.loads).toEqual(expected);
    expect(r.cost!.people.map((p) => ({ personId: p.personId, name: p.name, load: p.load }))).toEqual(expected);
    // D-264 q. 11 (lecture d'ORCH) : l'onglet « Ressources » montre la charge totale par personne, terminées comprises ;
    // l'onglet « Charge » montre le reste à faire, terminées exclues (« Fini » n'y compte pas). Les deux chiffres diffèrent.
    expect((await s.a.call('finance.workload', { projectId: s.alpha.id })).resources.map((x) => [x.resource, x.total])).toEqual([['Marie Durand', 1.34], ['Paul Petit', 0.66]]);
  }, 60_000);

  it('responsable ajouté depuis le champ (D-319 : fiche inscrite), charge sans ressource et personne retirée : rendus à part, jamais sous une autre personne', async () => {
    const s = await solo();
    const paul = await s.person('Paul Petit');
    const jean = await s.person('Jean Martin');
    const it = await s.action(s.alpha.id, 'Serveurs', { responsable: 'Zoé Externe', charge: 10 });
    await s.action(s.alpha.id, 'Câblage', { charge: 4 });
    await s.a.call('resources.assign', { projectId: s.alpha.id, itemId: it.id, parts: [{ personId: paul, percent: 20 }, { personId: jean, percent: 30 }] });
    await s.a.call('people.remove', { id: jean });
    const r = await s.a.call('resources.project', { projectId: s.alpha.id });
    // Sans ressource : 4 j de « Câblage » et 3 j de la personne retirée.
    const zoe = (await s.a.call('people.list')).people.find((p) => p.name === 'Zoé Externe')!.id;
    expect(r.loads).toEqual([{ personId: paul, name: 'Paul Petit', load: 2 }, { personId: zoe, name: 'Zoé Externe', load: 5 }, { personId: null, name: null, load: 7 }]);
  }, 60_000);
});

describe('BAO-5 relance 1 — point 4 : mineurs', () => {
  it('mêmes parts envoyées dans un autre ordre : rien n’est réécrit, aucun événement', async () => {
    const s = await solo();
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
    const s = await solo();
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

