/**
 * SM-20 — lecture partielle (D-60 (14), ARB-I-17, SM-08) : le prérequis « Réunions obligatoires tenues » est recompté sur ce que le compte
 * lit ; un compte qui ne lit pas les réunions ne voit ni titre, ni référence, ni nombre d'une réunion qu'il ne lit pas, seulement la
 * phrase unique. Modèle : `sm17-confidentialite`.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';

type Json = Record<string, any>;
type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let env: TestEnv | undefined;
afterEach(() => env?.cleanup());

const SECRET = 'Comité confidentiel Orion';
const PHRASE = 'Vérification incomplète : votre compte ne lit pas tous les éléments concernés.';

function methode(): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  d.key = 'user.sm20_fuite';
  d.version = '1.0.0';
  d.formatVersion = 2;
  d.phases = [{ key: 'cadrage', label: 'Cadrage', exit: { id: 'sortie_cadrage', label: 'Validation du cadrage', derogable: true, checks: [] } }];
  d.expectedMeetings = [
    { id: 'reu_a', label: 'Réunion A', phase: 'cadrage', obligation: 'required' },
    { id: 'reu_b', label: 'Réunion B', phase: 'cadrage', obligation: 'required' },
  ];
  return d as MethodDefinition;
}
const WS = { kind: 'workspace' } as const;
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readType = (typeKey: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey } });
const reuCheck = (checks: Json[]): Json => checks.find((c) => c.message === 'Réunions obligatoires tenues')!;

describe('SM-20 — un compte à lecture partielle ne lit rien d’une réunion qu’il ne lit pas dans « Réunions obligatoires tenues »', () => {
  it('texte recompté : phrase seule, aucun titre, aucun nombre ; le propriétaire voit tout ; l’historique garde la même phrase', async () => {
    env = testEnv();
    const app: BackendApp = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    await app.call('methods.importDefinition', { definition: methode() });
    const projet = (await app.call('projects.create', { name: 'Projet', methodKey: 'user.sm20_fuite' })).id;
    const secret = (await app.call('items.create', { projectId: projet, typeKey: 'reunion', title: SECRET, fields: { date_reunion: '2026-11-20' }, methodElement: 'reu_a' } as never)) as Json;
    await app.call('items.transition', { id: secret.id, rev: secret.rev, to: 'tenue' });
    const complet = (await app.call('phases.overview', { projectId: projet })) as Json;
    expect(reuCheck(complet.checks).detail).toBe('1 sur 2 tenues. Manquante : « Réunion B ».');

    const rev = async () => (await app.call('projects.get', { id: projet })).project.rev as number;
    await app.call('phases.decide', { projectId: projet, rev: await rev(), phaseKey: 'cadrage', kind: 'derogation', comment: 'Réunion B à venir' });
    await app.call('access.enableTeam', { confirm: true });
    expect(reuCheck(((await app.call('phases.overview', { projectId: projet })) as Json).decisions[0].checks).detail).toBe('1 sur 2 tenues. Manquante : « Réunion B ».');

    const nina = await app.call('access.createAccount', { name: 'Nina' });
    const role = await app.call('access.createRole', { name: 'Pilotage seul', permissions: [group('projects'), group('milestones'), readType('livrable')] });
    await app.call('access.assign', { accountId: nina.id, roleId: role.id, scope: WS });
    await app.call('access.selectAccount', { accountId: nina.id });
    const clot = JSON.stringify(await app.call('projects.closureOverview', { id: projet } as never));
    const partiel = (await app.call('phases.overview', { projectId: projet })) as Json;
    const texte = JSON.stringify(partiel);
    expect(texte).not.toContain(SECRET);
    expect(clot).not.toContain(SECRET);
    expect(texte).not.toMatch(/\d+ sur \d+ tenue/);
    expect(reuCheck(partiel.decisions[0].checks).detail).toBe(PHRASE);
    expect(reuCheck(partiel.decisions[0].checks).failing).toEqual([]);
  }, 60_000);

  it('vue en cours : phrase seule pour qui ne lit aucune réunion ; texte intact pour qui les lit toutes', async () => {
    env = testEnv();
    const app: BackendApp = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    await app.call('methods.importDefinition', { definition: methode() });
    const projet = (await app.call('projects.create', { name: 'Projet', methodKey: 'user.sm20_fuite' })).id;
    const a = (await app.call('items.create', { projectId: projet, typeKey: 'reunion', title: SECRET, fields: { date_reunion: '2026-11-20' }, methodElement: 'reu_a' } as never)) as Json;
    await app.call('items.transition', { id: a.id, rev: a.rev, to: 'tenue' });
    await app.call('access.enableTeam', { confirm: true });
    const aveugle = await app.call('access.createAccount', { name: 'Aveugle' });
    const lecteur = await app.call('access.createAccount', { name: 'Lecteur' });
    const r1 = await app.call('access.createRole', { name: 'Sans réunions', permissions: [group('projects'), group('milestones'), readType('livrable')] });
    const r2 = await app.call('access.createRole', { name: 'Avec réunions', permissions: [group('projects'), group('milestones'), readType('reunion')] });
    await app.call('access.assign', { accountId: aveugle.id, roleId: r1.id, scope: WS });
    await app.call('access.assign', { accountId: lecteur.id, roleId: r2.id, scope: WS });
    await app.call('access.selectAccount', { accountId: aveugle.id });
    const v1 = (await app.call('phases.overview', { projectId: projet })) as Json;
    expect(reuCheck(v1.checks)).toMatchObject({ detail: PHRASE, ok: false, failing: [] });
    expect(JSON.stringify(v1)).not.toContain(SECRET);
    await app.call('access.selectAccount', { accountId: lecteur.id });
    const v2 = (await app.call('phases.overview', { projectId: projet })) as Json;
    expect(reuCheck(v2.checks).detail).toBe('1 sur 2 tenues. Manquante : « Réunion B ».');
  }, 60_000);
});
