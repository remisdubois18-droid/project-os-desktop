/**
 * SM-17 (4) — lecture partielle (D-60 (14), D-114, ARB-I-17, SM-08) : le prérequis « Documents obligatoires fournis » est recompté sur ce que le
 * compte lit ; un compte qui ne lit pas les éléments qui portent les documents ne voit ni titre, ni référence, ni nombre d'un élément qu'il
 * ne lit pas, seulement la phrase unique. Modèle : `sm14-confidentialite`.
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

const SECRET = 'Contrat confidentiel Orion';
const PHRASE = 'Vérification incomplète : votre compte ne lit pas tous les éléments concernés.';

function methode(): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  d.key = 'user.sm17_fuite';
  d.version = '1.0.0';
  d.formatVersion = 2;
  d.phases = [{ key: 'cadrage', label: 'Cadrage', exit: { id: 'sortie_cadrage', label: 'Validation du cadrage', derogable: true, checks: [] } }];
  d.deliverables = [
    { id: 'doc_a', label: 'Document A', phase: 'cadrage', typeKey: 'livrable', obligation: 'required' },
    { id: 'doc_b', label: 'Document B', phase: 'cadrage', typeKey: 'livrable', obligation: 'required' },
  ];
  return d as MethodDefinition;
}
const WS = { kind: 'workspace' } as const;
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readType = (typeKey: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey } });
const docCheck = (checks: Json[]): Json => checks.find((c) => c.message === 'Documents obligatoires fournis')!;

describe('SM-17 (4) — un compte à lecture partielle ne lit rien d’un élément qu’il ne lit pas dans « Documents obligatoires fournis »', () => {
  it('texte recompté : phrase seule ; aucun titre, aucun nombre ; le drapeau reste calculé sur tout ; le propriétaire voit tout ; historique gardé de même', async () => {
    env = testEnv();
    const app: BackendApp = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    await app.call('methods.importDefinition', { definition: methode() });
    const projet = (await app.call('projects.create', { name: 'Projet', methodKey: 'user.sm17_fuite' })).id;
    const secret = (await app.call('items.create', { projectId: projet, typeKey: 'livrable', title: SECRET, methodElement: 'doc_a' } as never)) as Json;
    await app.call('items.transition', { id: secret.id, rev: secret.rev, to: 'valide' });
    const complet = (await app.call('phases.overview', { projectId: projet })) as Json;
    expect(docCheck(complet.checks).detail).toBe('1 sur 2 fournis. Manquant : « Document B ».');

    // Une décision de la sortie par exception : le texte de ses prérequis est gardé avec elle.
    const rev = async () => (await app.call('projects.get', { id: projet })).project.rev as number;
    await app.call('phases.decide', { projectId: projet, rev: await rev(), phaseKey: 'cadrage', kind: 'derogation', comment: 'Document B à venir' });

    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect(docCheck(((await app.call('phases.overview', { projectId: projet })) as Json).decisions[0].checks).detail).toBe('1 sur 2 fournis. Manquant : « Document B ».');

    const nina = await app.call('access.createAccount', { name: 'Nina' });
    const role = await app.call('access.createRole', { name: 'Pilotage seul', permissions: [group('projects'), group('milestones'), readType('reunion')] });
    await app.call('access.assign', { accountId: nina.id, roleId: role.id, scope: WS });
    await app.call('access.selectAccount', { accountId: nina.id });
    const clot = JSON.stringify(await app.call('projects.closureOverview', { id: projet } as never));
    const partiel = (await app.call('phases.overview', { projectId: projet })) as Json;
    const texte = JSON.stringify(partiel);
    expect(texte).not.toContain(SECRET);
    expect(clot).not.toContain(SECRET);
    expect(texte).not.toMatch(/\d+ sur \d+ fourni/);
    expect(docCheck(partiel.decisions[0].checks).detail).toBe(PHRASE);
    expect(docCheck(partiel.decisions[0].checks).failing).toEqual([]);
    void owner;
  }, 60_000);

  it('vue en cours : phrase seule pour qui ne lit aucun livrable ; texte intact pour un compte qui les lit tous', async () => {
    env = testEnv();
    const app: BackendApp = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    await app.call('methods.importDefinition', { definition: methode() });
    const projet = (await app.call('projects.create', { name: 'Projet', methodKey: 'user.sm17_fuite' })).id;
    const a = (await app.call('items.create', { projectId: projet, typeKey: 'livrable', title: SECRET, methodElement: 'doc_a' } as never)) as Json;
    await app.call('items.transition', { id: a.id, rev: a.rev, to: 'valide' });
    await app.call('access.enableTeam', { confirm: true });
    const aveugle = await app.call('access.createAccount', { name: 'Aveugle' });
    const lecteur = await app.call('access.createAccount', { name: 'Lecteur' });
    const r1 = await app.call('access.createRole', { name: 'Sans livrables', permissions: [group('projects'), group('milestones'), readType('reunion')] });
    const r2 = await app.call('access.createRole', { name: 'Avec livrables', permissions: [group('projects'), group('milestones'), readType('livrable')] });
    await app.call('access.assign', { accountId: aveugle.id, roleId: r1.id, scope: WS });
    await app.call('access.assign', { accountId: lecteur.id, roleId: r2.id, scope: WS });
    await app.call('access.selectAccount', { accountId: aveugle.id });
    const v1 = (await app.call('phases.overview', { projectId: projet })) as Json;
    expect(docCheck(v1.checks)).toMatchObject({ detail: PHRASE, ok: false, failing: [] });
    await app.call('access.selectAccount', { accountId: lecteur.id });
    const v2 = (await app.call('phases.overview', { projectId: projet })) as Json;
    expect(docCheck(v2.checks).detail).toBe('1 sur 2 fournis. Manquant : « Document B ».');
  }, 60_000);
});
