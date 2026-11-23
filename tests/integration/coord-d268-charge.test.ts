/**
 * COORD-FUITES-D268, fuite 3 (UC-18 ; même règle que BAO-5 relance 1, D-267 question 6) contre le vrai serveur : un rôle réglé
 * capacité par capacité qui a « Lire la charge » (`finance.workload`) sans « Budget et charge » des ressources (`resources.project`)
 * ne reçoit ni nom ni part venus des affectations — que le compte lise tout le projet ou une partie. La charge se répartit alors par
 * le champ « personne » de l'élément. Avec `resources.project` : les affectations. Aucun refus inscrit. Attendus écrits en dur.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const METHOD = pilotageSimpleMethod();
const WS = { kind: 'workspace' } as const;
const capability = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });
/** Lecture de la fiche et de tous les éléments. */
const FULL: AccessPermission[] = [capability('projects.get'), { grant: { kind: 'group', group: 'items', nature: 'read' }, scope: WS }];
/** Lecture de la fiche et du seul élément « Serveurs ». */
const PARTIAL: AccessPermission[] = [capability('projects.get'), { grant: { kind: 'group', group: 'items', nature: 'read' }, scope: WS, rule: { op: 'eq', field: 'title', value: 'Serveurs' } }];

async function team() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  await a.call('methods.importDefinition', { definition: METHOD });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: METHOD.key, fields: {} });
  const person = async (name: string) => (await a.call('people.add', { name })).people.find((p) => p.name === name)!.id;
  const paul = await person('Paul Petit');
  const marie = await person('Marie Durand');
  // « Serveurs » : 10 j, écrit sous « Zoé Externe » ; Paul 20 %, Marie 30 % par affectation (le reste à Zoé).
  const serveurs = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Serveurs', fields: { responsable: 'Zoé Externe', charge: 10, echeance: '2026-10-06' } });
  await a.call('resources.assign', { projectId: alpha.id, itemId: serveurs.id, parts: [{ personId: paul, percent: 20 }, { personId: marie, percent: 30 }] });
  // « Câblage » : 4 j, à « Luc Autre », sans affectation (jamais lu par le lecteur partiel).
  await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Câblage', fields: { responsable: 'Luc Autre', charge: 4, echeance: '2026-10-07' } });
  const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc Petit' })).currentAccount!;
  const member = async (name: string, permissions: AccessPermission[]) => {
    await a.call('access.selectAccount', { accountId: admin.id });
    const acc = await a.call('access.createAccount', { name });
    const r = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await a.call('access.assign', { accountId: acc.id, roleId: r.id, scope: WS });
    await a.call('access.selectAccount', { accountId: acc.id });
    return acc;
  };
  return { a, alpha, admin, member };
}
const denials = (a: BackendApp) => a.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'access_denial'")!.n;
const totals = async (a: BackendApp, projectId: string) => {
  const load = await a.call('finance.workload', { projectId });
  return { load, totals: load.resources.map((x) => [x.resource, x.total]) };
};

describe('COORD-FUITES-D268, fuite 3 — la charge d’un projet ne montre les affectations qu’avec « Budget et charge » des ressources', () => {
  it('lecteur de tout le projet sans `resources.project` : ni nom ni part d’affectation ; la charge suit le champ « personne »', async () => {
    const s = await team();
    await s.member('Sam', [...FULL, capability('finance.workload')]);
    const n = denials(s.a);
    const r = await totals(s.a, s.alpha.id);
    expect(r.totals).toEqual([['Luc Autre', 4], ['Zoé Externe', 10]]);
    for (const secret of ['Paul Petit', 'Marie Durand']) expect(JSON.stringify(r.load), secret).not.toContain(secret);
    expect(denials(s.a)).toBe(n);
  }, 60_000);

  it('lecteur d’une partie du projet sans `resources.project` : ni nom ni part d’affectation, et rien de l’élément non lu', async () => {
    const s = await team();
    await s.member('Pia', [...PARTIAL, capability('finance.workload')]);
    const n = denials(s.a);
    const r = await totals(s.a, s.alpha.id);
    expect(r.totals).toEqual([['Zoé Externe', 10]]);
    for (const secret of ['Paul Petit', 'Marie Durand', 'Luc Autre', 'Câblage']) expect(JSON.stringify(r.load), secret).not.toContain(secret);
    expect(denials(s.a)).toBe(n);
  }, 60_000);

  it('avec `resources.project` : les affectations, pour le lecteur complet comme pour le lecteur partiel ; l’administrateur aussi', async () => {
    const s = await team();
    const admin = await totals(s.a, s.alpha.id);
    expect(admin.totals).toEqual([['Luc Autre', 4], ['Marie Durand', 3], ['Paul Petit', 2], ['Zoé Externe', 5]]);
    await s.member('Sam', [...FULL, capability('finance.workload'), capability('resources.project')]);
    const n = denials(s.a);
    expect((await totals(s.a, s.alpha.id)).totals).toEqual([['Luc Autre', 4], ['Marie Durand', 3], ['Paul Petit', 2], ['Zoé Externe', 5]]);
    await s.member('Pia', [...PARTIAL, capability('finance.workload'), capability('resources.project')]);
    expect((await totals(s.a, s.alpha.id)).totals).toEqual([['Marie Durand', 3], ['Paul Petit', 2], ['Zoé Externe', 5]]);
    expect(denials(s.a)).toBe(n);
  }, 60_000);

  it('mode individuel : les affectations sont rendues (inchangé)', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
    await a.call('methods.importDefinition', { definition: METHOD });
    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: METHOD.key, fields: {} });
    const paul = (await a.call('people.add', { name: 'Paul Petit' })).people.find((p) => p.name === 'Paul Petit')!.id;
    const it1 = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Serveurs', fields: { responsable: 'Zoé Externe', charge: 10, echeance: '2026-10-06' } });
    await a.call('resources.assign', { projectId: alpha.id, itemId: it1.id, parts: [{ personId: paul, percent: 20 }] });
    expect((await totals(a, alpha.id)).totals).toEqual([['Paul Petit', 2], ['Zoé Externe', 8]]);
  }, 60_000);
});
