/**
 * CAL-g (D-60 (14), D-114, D-136 Q2 (1), D-170) — essais de fuite de la charge et de la capacité.
 *
 * Accepté par le propriétaire (Q2 (1)) : « capacité de la semaine réduite sur la charge… Paul devinera l'absence de Claire » — le lecteur d'au moins un
 * élément d'une personne voit sa capacité de période réduite et l'origine de ses jours. Mais « Sophie aura ces dates sur son disque sans les voir à
 * l'écran » : un compte qui ne lit pas tout l'espace ne voit, pour une ressource dont il ne lit AUCUN élément, que sa capacité saisie, sans capacité de
 * période ni origine des jours — y compris par le raccourci « chaque projet vu est lu en entier ». Jamais une date dans une réponse.
 *   (a) portefeuille : Eva lit tout Alpha et le portefeuille ; Claire n'a d'éléments que dans Beta, une capacité partagée et deux jours d'absence ;
 *   (b) onglet « Charge » : Basile ne lit qu'une action de Dan ; Eve n'a qu'une capacité du projet.
 * La réponse doit être identique à celle d'un espace où la personne n'a aucun jour noté. Dates d'absence distinctives (2031-03-11 à 2031-03-14).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { pilotagePhasesMethod, pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readProject = (projectId: string): AccessPermission => ({ grant: READ, scope: { kind: 'project', projectId } });
const readObject = (objectId: string): AccessPermission => ({ grant: READ, scope: { kind: 'object', objectId } });
const span = (from: string, to: string = from) => ({ from, to, part: 'day' as const });
const DATES = /2031-03-(11|12|13|14)/;

async function member(app: BackendApp, ownerId: string, name: string, permissions: AccessPermission[]) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await app.call('access.selectAccount', { accountId: acc.id });
  return acc;
}

async function workspace() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  await app.call('methods.importDefinition', { definition: pilotagePhasesMethod() });
  return app;
}

/** Essai (a). Claire note deux jours non travaillés dans la semaine du 10 mars 2031. */
async function portfolioWorld() {
  const app = await workspace();
  const alpha = (await app.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
  const beta = (await app.call('projects.create', { name: 'Beta', methodKey: 'exemple.phases_pilotage' })).id;
  await app.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Action d’Eva', fields: { responsable: 'Eva', charge: 2, echeance: '2031-03-12' } });
  await app.call('items.create', { projectId: beta, typeKey: 'action', title: 'Action de Claire', fields: { responsable: 'Claire', charge: 3, echeance: '2031-03-12' } });
  await app.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 5 });
  await app.call('portfolio.setCapacity', { resource: 'Eva', unit: 'j', period: 'week', capacity: 5 });
  await app.call('workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [span('2031-03-13', '2031-03-14')], worked: [] });
  const owner = (await app.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  const eva = await member(app, owner.id, 'Eva', [group('portfolio'), readProject(alpha)]);
  return { app, alpha, beta, owner, eva };
}

describe('CAL-g, fuite (a) : portefeuille', () => {
  it('Eva lit tout Alpha : la ligne de Claire (capacité partagée seule) n’a ni capacité de période ni origine des jours ; réponse identique à un espace sans jour noté', async () => {
    const w = await portfolioWorld();
    const seenWith = await w.app.call('portfolio.workload', { period: 'week' });
    // Contrôle : l’administrateur, lui, voit bien les jours de Claire (sinon l’essai ne prouverait rien).
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    expect((await w.app.call('portfolio.workload', { period: 'week' })).groups[0]!.resources.find((r) => r.resource === 'Claire')!.days).toEqual({ origin: 'person', person: 'Claire' });
    await w.app.call('access.selectAccount', { accountId: w.eva.id });
    // Le même espace, sans aucun jour noté pour Claire (retirés par l’administrateur) : Eva doit recevoir exactement la même réponse.
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    await w.app.call('workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [], worked: [] });
    await w.app.call('access.selectAccount', { accountId: w.eva.id });
    const seenWithout = await w.app.call('portfolio.workload', { period: 'week' });
    const claire = seenWith.groups[0]!.resources.find((r) => r.resource === 'Claire')!;
    expect(claire.capacity).toBe(5);
    expect(claire.days).toBeUndefined();
    expect(claire.cells.every((c) => c.capacity === undefined)).toBe(true);
    expect(JSON.stringify(seenWith)).not.toMatch(DATES);
    expect(seenWith).toEqual(seenWithout);
  });

  it('non-régression : l’administrateur voit les jours de Claire (origine de ses jours, capacité de la période réduite) ; Eva voit les siens', async () => {
    const w = await portfolioWorld();
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    const admin = (await w.app.call('portfolio.workload', { period: 'week' })).groups[0]!.resources;
    const claire = admin.find((r) => r.resource === 'Claire')!;
    expect(claire.days).toEqual({ origin: 'person', person: 'Claire' });
    expect(claire.cells.find((c) => c.period === '2031-03-10')).toMatchObject({ load: 3, capacity: 3 });
    await w.app.call('access.selectAccount', { accountId: w.eva.id });
    const eva = (await w.app.call('portfolio.workload', { period: 'week' })).groups[0]!.resources.find((r) => r.resource === 'Eva')!;
    expect(eva.days).toEqual({ origin: 'default', person: null });
    expect(eva.cells.every((c) => c.capacity === undefined)).toBe(true);
  });

  it('Eva ne lit qu’une action de Claire (Beta) : elle voit la capacité de période réduite et l’origine de ses jours, jamais une date (Q2 (1))', async () => {
    const w = await portfolioWorld();
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    const item = (await w.app.call('items.list', { projectId: w.beta })).find((i) => i.title === 'Action de Claire')!;
    // Une seconde action de Beta, non lue par Eva : Beta n'est plus lu en entier, le filtre d'accès recalcule (et non plus le raccourci) — D-174.
    await w.app.call('items.create', { projectId: w.beta, typeKey: 'action', title: 'Action cachée de Dan', fields: { responsable: 'Dan', charge: 2, echeance: '2031-03-12' } });
    const role = await w.app.call('access.createRole', { name: 'Une action', permissions: [readObject(item.id), group('projects')] });
    await w.app.call('access.assign', { accountId: w.eva.id, roleId: role.id, scope: WS });
    await w.app.call('access.selectAccount', { accountId: w.eva.id });
    const seen = await w.app.call('portfolio.workload', { period: 'week' });
    const claire = seen.groups[0]!.resources.find((r) => r.resource === 'Claire')!;
    expect(claire.days).toEqual({ origin: 'person', person: 'Claire' });
    expect(claire.cells.find((c) => c.period === '2031-03-10')).toMatchObject({ load: 3, capacity: 3 });
    expect(seen.groups[0]!.resources.find((r) => r.resource === 'Dan')).toBeUndefined();
    expect(JSON.stringify(seen)).not.toMatch(DATES);
  });
});

/** Essai (b). Dan : une action lue et une action cachée la même semaine ; Eve : une capacité du projet seule et quatre jours non travaillés. */
async function financeWorld() {
  const app = await workspace();
  const p = (await app.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
  const lue = await app.call('items.create', { projectId: p, typeKey: 'action', title: 'Action lue', fields: { responsable: 'Dan', charge: 1, echeance: '2031-03-12' } });
  await app.call('items.create', { projectId: p, typeKey: 'action', title: 'Action cachée', fields: { responsable: 'Dan', charge: 3, echeance: '2031-03-12' } });
  await app.call('finance.setCapacity', { projectId: p, resource: 'Dan', capacity: 5 });
  await app.call('finance.setCapacity', { projectId: p, resource: 'Eve', capacity: 5 });
  await app.call('workcal.setPerson', { account: null, name: 'Dan', rhythms: [], off: [span('2031-03-14')], worked: [] });
  await app.call('workcal.setPerson', { account: null, name: 'Eve', rhythms: [], off: [span('2031-03-11', '2031-03-14')], worked: [] });
  const owner = (await app.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  const basile = await member(app, owner.id, 'Basile', [group('projects'), group('finance'), readObject(lue.id)]);
  return { app, p, owner, basile };
}

describe('CAL-g, fuite (b) : onglet « Charge »', () => {
  it('Basile ne lit qu’une action de Dan : Dan garde sa capacité de période réduite ; Eve (capacité du projet seule) n’a ni capacité de période ni origine ; réponse identique à un espace où Eve n’a aucun jour noté', async () => {
    const w = await financeWorld();
    const seenWith = await w.app.call('finance.workload', { projectId: w.p });
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    expect((await w.app.call('finance.workload', { projectId: w.p })).resources.find((r) => r.resource === 'Dan')!.days).toEqual({ origin: 'person', person: 'Dan' });
    await w.app.call('workcal.setPerson', { account: null, name: 'Eve', rhythms: [], off: [], worked: [] });
    await w.app.call('access.selectAccount', { accountId: w.basile.id });
    const seenWithout = await w.app.call('finance.workload', { projectId: w.p });
    const eve = seenWith.resources.find((r) => r.resource === 'Eve')!;
    expect(eve.capacity).toBe(5);
    expect(eve.days).toBeUndefined();
    expect(eve.cells.every((c) => c.capacity === undefined)).toBe(true);
    const dan = seenWith.resources.find((r) => r.resource === 'Dan')!;
    expect(dan.days).toEqual({ origin: 'person', person: 'Dan' });
    expect(dan.cells[0]).toMatchObject({ load: 1, capacity: 4 }); // Q2 (1) : la capacité réduite d’une ressource dont il lit un élément est montrée
    expect(JSON.stringify(seenWith)).not.toMatch(DATES);
    expect(seenWith).toEqual(seenWithout);
  });

  it('non-régression : l’administrateur voit les jours de Dan (capacité de la période 4) ; Eve, sans aucun élément, n’a pour tout le monde que sa capacité saisie', async () => {
    const w = await financeWorld();
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    const seen = await w.app.call('finance.workload', { projectId: w.p });
    expect(seen.resources.find((r) => r.resource === 'Dan')!.cells[0]).toMatchObject({ load: 4, capacity: 4 });
    const eve = seen.resources.find((r) => r.resource === 'Eve')!;
    expect(eve.days).toBeUndefined();
    expect(eve.cells.every((c) => c.capacity === undefined)).toBe(true);
  });

  it('un lecteur de tout le projet (raccourci « chaque objet lu ») ne voit pas non plus les jours d’Eve, qui n’a aucun élément', async () => {
    const w = await financeWorld();
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    const acc = await w.app.call('access.createAccount', { name: 'Chef de projet' });
    const role = await w.app.call('access.createRole', { name: 'Un projet', permissions: [readProject(w.p), group('finance')] });
    await w.app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'project', projectId: w.p } });
    await w.app.call('access.selectAccount', { accountId: acc.id });
    const seen = await w.app.call('finance.workload', { projectId: w.p });
    const eve = seen.resources.find((r) => r.resource === 'Eve')!;
    expect(eve.days).toBeUndefined();
    expect(eve.cells.every((c) => c.capacity === undefined)).toBe(true);
    expect(seen.resources.find((r) => r.resource === 'Dan')!.cells[0]).toMatchObject({ capacity: 4 });
    expect(JSON.stringify(seen)).not.toMatch(DATES);
  });
});
