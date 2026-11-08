/**
 * CAL-h (D-60 (14), D-114, D-136 Q2 (1), D-158, D-170, D-175) — essais de fuite de `planning.workdays`, comptes réels, un chemin par essai.
 *
 * Accepté par le propriétaire (Q2 (1)) : « jours grisés sur la ligne de Claire au planning, pour ceux qui lisent ce planning… Paul devinera l'absence de Claire ».
 * Mais « Sophie aura ces dates sur son disque sans les voir à l'écran » : un compte qui ne lit aucun élément de Claire ne reçoit d'elle ni nom, ni calendrier,
 * ni plage. Contrairement à la charge (D-170, jamais une date), le planning montre des jours : la borne est « pendant la période d'un élément lu ».
 * Dates d'absence distinctives (2031-03-12 à 2031-03-14).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { calendarsOf } from '../../src/core/domain/workcal-resolve';
import { planningDays } from '../../src/core/domain/workday-spans';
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
const DATES = /2031-03-1[234]/;
const WIN = { from: '2031-03-01', to: '2031-03-31' };

async function member(app: BackendApp, ownerId: string, name: string, permissions: AccessPermission[], scope: AccessPermission['scope'] = WS) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
  return acc;
}
const denials = (app: BackendApp) => app.requireSession().db.all<{ entity_id: string }>(`SELECT entity_id FROM events WHERE action = 'access.denied'`).map((r) => r.entity_id);
const eventCount = (app: BackendApp) => app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;

async function world() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  await app.call('methods.importDefinition', { definition: pilotagePhasesMethod() });
  const alpha = (await app.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
  const beta = (await app.call('projects.create', { name: 'Beta', methodKey: 'exemple.simple_pilotage' })).id;
  const mk = (projectId: string, title: string, who: string) => app.call('items.create', { projectId, typeKey: 'action', title, fields: { responsable: who, debut: '2031-03-10', echeance: '2031-03-16' } });
  const claire = await mk(alpha, 'Action de Claire', 'Claire');
  const dan = await mk(alpha, 'Action de Dan', 'Dan');
  const eva = await mk(beta, 'Action d’Eva', 'Eva');
  await app.call('workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [span('2031-03-12', '2031-03-14')], worked: [] });
  const owner = (await app.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  return { app, alpha, beta, claire, dan, eva, owner };
}
const days = (app: BackendApp, projectId: string) => app.call('planning.workdays', { projectId, viewKey: 'planning', ...WIN });
const decisionOf = async (app: BackendApp, projectId: string) => (await app.call('access.myPermissions', { projectId })).capabilities.find((c) => c.method === 'planning.workdays')?.decision;

describe('CAL-h, fuite (a) : Sophie lit le seul projet Beta', () => {
  it('la réponse de Beta est identique à celle d’un espace où Claire n’a aucun jour noté : ni « Claire », ni ses dates', async () => {
    const w = await world();
    const sophie = await member(w.app, w.owner.id, 'Sophie', [readProject(w.beta)]);
    await w.app.call('access.selectAccount', { accountId: sophie.id });
    expect(await decisionOf(w.app, w.beta)).toBe('granted');
    const seen = await days(w.app, w.beta);
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    // Contrôle : l'administrateur voit bien les jours de Claire sur Alpha (sinon l'essai ne prouverait rien).
    expect(JSON.stringify(await days(w.app, w.alpha))).toMatch(DATES);
    await w.app.call('workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [], worked: [] });
    await w.app.call('access.selectAccount', { accountId: sophie.id });
    const without = await days(w.app, w.beta);
    expect(JSON.stringify(seen)).not.toMatch(/Claire|2031-03-1[234]/);
    expect(seen).toEqual(without);
    // Elle n'y a pas d'élément de Claire : même sur Alpha, qu'elle ne lit pas, l'appel est refusé (et inscrit : c'est un vrai refus).
    await expect(days(w.app, w.alpha)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});

describe('CAL-h, fuite (b) : Basile, la capacité planning.workdays et la lecture d’un seul élément', () => {
  it('précondition : « granted » pour la capacité ; la réponse est la seule ligne de Dan, sans calendrier ni nom de Claire, identique à planningDays sur la seule action de Dan', async () => {
    const w = await world();
    const basile = await member(w.app, w.owner.id, 'Basile', [group('projects'), { grant: { kind: 'capability', method: 'planning.workdays' }, scope: WS }, readObject(w.dan.id)], { kind: 'project', projectId: w.alpha });
    await w.app.call('access.selectAccount', { accountId: basile.id });
    expect(await decisionOf(w.app, w.alpha)).toBe('granted');
    const seen = await days(w.app, w.alpha);
    expect(seen.rows.map((r) => r.itemId)).toEqual([w.dan.id]);
    expect(JSON.stringify(seen)).not.toMatch(/Claire|2031-03-1[234]/);
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    const state = await w.app.call('workcal.get');
    const only = planningDays({ calendars: calendarsOf(state), def: pilotageSimpleMethod(), items: [w.dan], typeKeys: ['action'], ...WIN });
    expect(seen).toEqual({ projectId: w.alpha, ...only });
    await w.app.call('workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [], worked: [] });
    await w.app.call('access.selectAccount', { accountId: basile.id });
    expect(await days(w.app, w.alpha)).toEqual(seen);
  });
});

describe('CAL-h, fuite (c) : Paul lit le projet Alpha', () => {
  it('il reçoit les jours de Claire pendant la période de son élément, et aucun autre', async () => {
    const w = await world();
    await w.app.call('workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [span('2031-03-12', '2031-03-14'), span('2031-03-24')], worked: [] });
    const paul = await member(w.app, w.owner.id, 'Paul', [readProject(w.alpha)]);
    await w.app.call('access.selectAccount', { accountId: paul.id });
    const seen = await days(w.app, w.alpha);
    expect(seen.calendars.find((c) => c.key.kind === 'person')).toEqual({ key: { kind: 'person', name: 'Claire' }, origin: 'person', off: [span('2031-03-12', '2031-03-14')] });
    expect(JSON.stringify(seen)).not.toContain('2031-03-24');
  });
});

describe('CAL-h, fuite (d) : rien de personnel au-delà des jours', () => {
  it('aucun rythme, aucun motif, aucune date retirée, aucun compte, ni « qui » ni « quand », dans aucune réponse', async () => {
    const w = await world();
    await w.app.call('workcal.setPerson', { account: null, name: 'Claire', rhythms: [{ from: '2031-01-06', rhythm: { weeks: [[{ day: 1, part: 'day' }, { day: 2, part: 'day' }]], anchor: null } }], off: [span('2031-03-12'), span('2031-03-13')], worked: [] });
    await w.app.call('workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [span('2031-03-13')], worked: [] }); // 03-12 retirée : gardée « retirée »
    const paul = await member(w.app, w.owner.id, 'Paul', [readProject(w.alpha)]);
    for (const id of [w.owner.id, paul.id]) {
      await w.app.call('access.selectAccount', { accountId: id });
      const text = JSON.stringify(await days(w.app, w.alpha));
      expect(text).not.toMatch(/rhythm|weeks|account|removed|updatedBy|updatedAt|actor|Marc|Paul/);
      expect(text).not.toContain('2031-03-12');
    }
  });
});

describe('CAL-h, fuite (e) : aucune trace', () => {
  it('le droit est lu par access.myPermissions avant l’appel ; aucun refus inscrit ; aucun événement', async () => {
    const w = await world();
    const paul = await member(w.app, w.owner.id, 'Paul', [readProject(w.alpha)]);
    await w.app.call('access.selectAccount', { accountId: paul.id });
    const before = eventCount(w.app);
    expect(await decisionOf(w.app, w.alpha)).toBe('granted');
    await days(w.app, w.alpha);
    expect(denials(w.app).filter((m) => m === 'planning.workdays')).toEqual([]);
    expect(eventCount(w.app)).toBe(before);
  });
});

describe('CAL-h, fuite (f) : l’administrateur', () => {
  it('reçoit la réponse du module (non-régression)', async () => {
    const w = await world();
    const r = await days(w.app, w.alpha);
    expect(r.rows.map((x) => x.itemId).sort()).toEqual([w.claire.id, w.dan.id].sort());
    expect(r.calendars.find((c) => c.key.kind === 'person')!.off).toEqual([span('2031-03-12', '2031-03-14')]);
  });
});

describe('CAL-h, fuite (g) : précondition de l’abstention de l’écran, figée', () => {
  it('« partial » pour Rémi (type) et Inès (règle), « denied » pour Lou (capacités nommées) ; aucun d’eux n’appelle planning.workdays : aucun refus inscrit', async () => {
    const w = await world();
    const remi = await member(w.app, w.owner.id, 'Rémi', [group('projects'), { grant: { kind: 'group', group: 'items', nature: 'read' }, scope: { kind: 'type', typeKey: 'action', projectId: w.alpha } }]);
    const ines = await member(w.app, w.owner.id, 'Inès', [group('projects'), { grant: { kind: 'group', group: 'items', nature: 'read' }, scope: WS, rule: { op: 'eq', field: 'responsable', value: '@moi' } }]);
    const lou = await member(w.app, w.owner.id, 'Lou', [group('projects'), { grant: { kind: 'capability', method: 'items.list' }, scope: WS }, { grant: { kind: 'capability', method: 'items.get' }, scope: WS }], { kind: 'project', projectId: w.alpha });
    const seen: Record<string, string | undefined> = {};
    for (const [name, acc] of [['Rémi', remi], ['Inès', ines], ['Lou', lou]] as const) {
      await w.app.call('access.selectAccount', { accountId: acc.id });
      seen[name] = await decisionOf(w.app, w.alpha);
    }
    expect(seen).toEqual({ Rémi: 'partial', Inès: 'partial', Lou: 'denied' });
    expect(denials(w.app).filter((m) => m === 'planning.workdays')).toEqual([]);
  });
});
