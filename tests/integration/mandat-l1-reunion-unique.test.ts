/**
 * Mandat D-288, lot 1, tranche L1-B — réunion de lancement créée une seule fois.
 *
 * Constat reproduit sur la base (c45633769) : la méthode prévoit une réunion de départ dans une étape différente de l'étape
 * courante du projet ; l'assistant la créait par `meetings.schedule` puis la rattachait par `items.update`. Un compte qui
 * peut planifier une réunion sans pouvoir modifier un élément voyait chaque essai « échouer » (refus du rattachement)
 * en laissant une réunion de plus, dans la mauvaise étape (deux essais : R-1 et R-2 en « cadrage »).
 *
 * Règle retenue : `meetings.schedule` reçoit l'étape facultative `phase` et crée la réunion directement dans cette étape, en
 * une transaction, avec le contrôle d'étape de `items.create`/`items.update` (même fonction `resolvePhase`) et le droit de
 * création de l'élément. L'assistant n'envoie plus qu'un appel (`starterRequest` porte l'étape dans les paramètres).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { STARTER_MODULE_ID, type MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod_1_0_0 } from '../../src/core/methods/builtin';
import { starterItems, starterRequest, type StarterRequest } from '../../src/core/studio/starter-items';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const DATE = '2026-12-15';

/** Méthode fictive : une note de cadrage (étape courante) et une réunion de lancement prévue en « Réalisation ». */
const def: MethodDefinition = {
  ...structuredClone(phasesMethod_1_0_0),
  key: 'user.lancement',
  version: '1.0.0',
  name: 'Lancement fictif',
  modules: {
    ...(phasesMethod_1_0_0.modules ?? {}),
    [STARTER_MODULE_ID]: {
      items: [
        { key: 'note', typeKey: 'livrable', title: 'Note de cadrage', phase: 'cadrage' },
        { key: 'lancement', typeKey: 'reunion', title: 'Réunion de lancement', phase: 'realisation' },
        { key: 'point', typeKey: 'reunion', title: 'Point d’équipe' },
        { key: 'libre', typeKey: 'reunion', title: 'Réunion hors étape', phase: null },
      ],
    },
  },
};
const starter = (key: string) => starterItems(def).find((i) => i.key === key)!;

async function workspace(): Promise<{ app: BackendApp; projectId: string }> {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Essai' });
  await app.call('methods.importDefinition', { definition: def });
  const project = await app.call('projects.create', { name: 'Portail fictif', methodKey: def.key });
  return { app, projectId: project.id };
}

/** Même envoi que l'assistant de création (`NewProjectWizard.tsx`) : un seul appel, l'étape comprise. */
const send = (app: BackendApp, req: StarterRequest) => app.call(req.method, req.params as never) as Promise<unknown>;

const meetingsOf = async (app: BackendApp, projectId: string) => app.call('items.list', { projectId, typeKeys: ['reunion'] });
const actionsOf = async (app: BackendApp, id: string) => (await app.call('history.list', { entityId: id })).map((h) => h.action);

/** Compte d'équipe aux seules permissions données (lecture de tout l'espace en plus). */
async function account(app: BackendApp, name: string, extra: AccessPermission[]): Promise<{ id: string; roleId: string; roleRev: number }> {
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }, ...extra] });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  return { id: acc.id, roleId: role.id, roleRev: role.rev };
}
const cap = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });

describe('L1-B : la réunion de départ est créée une fois, directement dans son étape', () => {
  it('l’envoi de l’assistant porte l’étape : une réunion, dans l’étape prévue, une seule création au Journal, aucun rattachement', async () => {
    const { app, projectId } = await workspace();
    expect((await app.call('projects.get', { id: projectId })).project.currentPhase).toBe('cadrage');
    const req = starterRequest(def, starter('lancement'), projectId, { date_reunion: DATE });
    expect(req).toMatchObject({ method: 'meetings.schedule', params: { phase: 'realisation', date: DATE } });
    await send(app, req);
    const meetings = await meetingsOf(app, projectId);
    expect(meetings.map((m) => [m.title, m.phase, m.fields.date_reunion])).toEqual([['Réunion de lancement', 'realisation', DATE]]);
    // Journal : la planification et la création de l'élément (étape comprise), rien d'autre — aucune modification après coup.
    expect(await actionsOf(app, meetings[0]!.id)).toEqual(['meetings.scheduled', 'created']);
    const created = (await app.call('history.list', { entityId: meetings[0]!.id })).find((h) => h.action === 'created')!;
    expect((created.data as { phase?: unknown }).phase).toBe('realisation');
  });

  it('réunion sans étape prévue : étape courante du projet, comme avant ; « hors étape » : aucune étape', async () => {
    const { app, projectId } = await workspace();
    const point = starterRequest(def, starter('point'), projectId, { date_reunion: DATE });
    expect('phase' in point.params).toBe(false);
    await send(app, point);
    await send(app, starterRequest(def, starter('libre'), projectId, { date_reunion: DATE }));
    const byTitle = Object.fromEntries((await meetingsOf(app, projectId)).map((m) => [m.title, m.phase]));
    expect(byTitle).toEqual({ 'Point d’équipe': 'cadrage', 'Réunion hors étape': null });
  });

  it('étape contrôlée comme `items.update` : inconnue ou méthode sans étapes → refus sur `phase`, rien d’écrit', async () => {
    const { app, projectId } = await workspace();
    await expect(app.call('meetings.schedule', { projectId, title: 'Mauvaise étape', date: DATE, phase: 'inexistante' })).rejects.toMatchObject({
      code: 'VALIDATION',
      details: [expect.objectContaining({ path: 'phase', message: 'Étape inconnue : inexistante.' })],
    });
    // Même message que `items.update` sur une réunion existante.
    const existing = (await app.call('meetings.schedule', { projectId, title: 'Témoin', date: DATE })).meeting;
    await expect(app.call('items.update', { id: existing.id, rev: existing.rev, phase: 'inexistante' })).rejects.toMatchObject({
      details: [expect.objectContaining({ path: 'phase', message: 'Étape inconnue : inexistante.' })],
    });
    expect((await meetingsOf(app, projectId)).map((m) => m.title)).toEqual(['Témoin']);
    expect((await app.call('history.list', { projectId })).filter((h) => h.action === 'meetings.scheduled')).toHaveLength(1);

    const simple = await app.call('projects.create', { name: 'Sans étapes', methodKey: 'builtin.simple' });
    await expect(app.call('meetings.schedule', { projectId: simple.id, title: 'Copil', date: DATE, phase: 'cadrage' })).rejects.toMatchObject({
      code: 'VALIDATION',
      details: [expect.objectContaining({ path: 'phase', message: 'La méthode du projet ne définit pas d’étapes.' })],
    });
    expect(await app.call('items.list', { projectId: simple.id })).toHaveLength(0);
    // Sans étape : inchangé pour une méthode sans étapes.
    expect((await app.call('meetings.schedule', { projectId: simple.id, title: 'Copil', date: DATE })).meeting.phase).toBeNull();
  });

  it('compte qui planifie sans pouvoir modifier un élément : la réunion de départ est créée, une fois, dans son étape (cas reproduit)', async () => {
    const { app, projectId } = await workspace();
    await app.call('access.enableTeam', { confirm: true });
    const ana = await account(app, 'Ana', [cap('meetings.schedule'), cap('items.create')]);
    await app.call('access.selectAccount', { accountId: ana.id });
    // Le compte ne peut pas rattacher une réunion après coup (ancien parcours) :
    const temoin = (await app.call('meetings.schedule', { projectId, title: 'Témoin', date: DATE })).meeting;
    await expect(app.call('items.update', { id: temoin.id, rev: temoin.rev, phase: 'realisation' })).rejects.toMatchObject({ code: 'FORBIDDEN' });

    await send(app, starterRequest(def, starter('lancement'), projectId, { date_reunion: DATE }));
    const lancement = (await meetingsOf(app, projectId)).filter((m) => m.title === 'Réunion de lancement');
    expect(lancement.map((m) => m.phase)).toEqual(['realisation']);
    expect(await actionsOf(app, lancement[0]!.id)).toEqual(['meetings.scheduled', 'created']);
  });

  it('refus puis nouvel essai : rien n’est créé par l’essai refusé ; après le droit accordé, exactement une réunion', async () => {
    const { app, projectId } = await workspace();
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const lou = await account(app, 'Lou', [cap('items.create')]);
    await app.call('access.selectAccount', { accountId: lou.id });
    const req = starterRequest(def, starter('lancement'), projectId, { date_reunion: DATE });
    // Compte qui ne peut pas créer de réunion : refus, rien d'écrit (ni réunion, ni Journal).
    await expect(send(app, req)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await meetingsOf(app, projectId)).toHaveLength(0);
    await app.call('access.selectAccount', { accountId: owner.id });
    expect((await app.call('history.list', { projectId })).filter((h) => h.action === 'meetings.scheduled' || (h.action === 'created' && h.entityKind === 'item'))).toHaveLength(0);

    // Droit accordé : le nouvel essai crée exactement une réunion, dans son étape.
    await app.call('access.updateRole', { id: lou.roleId, rev: lou.roleRev, permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }, cap('items.create'), cap('meetings.schedule')] });
    await app.call('access.selectAccount', { accountId: lou.id });
    await send(app, req);
    await app.call('access.selectAccount', { accountId: owner.id });
    const meetings = await meetingsOf(app, projectId);
    expect(meetings.map((m) => [m.title, m.phase])).toEqual([['Réunion de lancement', 'realisation']]);
    expect((await app.call('history.list', { projectId })).filter((h) => h.action === 'meetings.scheduled')).toHaveLength(1);
  });

  it('compte au seul droit de planifier une réunion : créée dans son étape (le droit de planifier couvre la création, étape comprise)', async () => {
    const { app, projectId } = await workspace();
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const eve = await account(app, 'Ève', [cap('meetings.schedule')]);
    await app.call('access.selectAccount', { accountId: eve.id });
    await send(app, starterRequest(def, starter('lancement'), projectId, { date_reunion: DATE }));
    await expect(app.call('items.create', { projectId, typeKey: 'livrable', title: 'Hors droit' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await app.call('access.selectAccount', { accountId: owner.id });
    expect((await meetingsOf(app, projectId)).map((m) => [m.title, m.phase])).toEqual([['Réunion de lancement', 'realisation']]);
  });
});
