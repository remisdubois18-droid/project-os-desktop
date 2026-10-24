/**
 * Chantier `sec-fuites-modules`, correctif C (UC-38, UC-36) : le libellé de portée des accords d'une extension
 * (`grants[].scopeText` de `extensions.get`, `existingGrants[].scopeText` de `extensions.inspect`) ne nomme pas un projet
 * que le compte ne lit pas (« Lire un projet »). Repris du cas T5 de la sonde « totaux et textes libres ».
 *
 * Projet non lu : même mot que les refus du contrôle d'accès, « (projet non visible) ». Mode individuel et propriétaire
 * en mode équipe : libellés inchangés (égalité stricte avec le relevé fait avant le passage en équipe).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission, AccessScope } from '../../src/core/contracts/api/access';
import { registerExtensionHost } from '../../src/backend/modules/extensions/host-port';
import { buildCodeExtension } from '../fixtures/extensions/builder';
import { FakeHost } from '../fixtures/extensions/fake-host';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const ID = 'exemple.lecture';
const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readProject = (projectId: string): AccessPermission => ({ grant: READ, scope: { kind: 'project', projectId } });
const leaks = (value: unknown, secrets: string[]) => {
  const text = JSON.stringify(value);
  return secrets.filter((s) => text.includes(s));
};

/** Compte créé par le propriétaire, rôle à ces permissions assigné sur tout l'espace, puis choisi sur le poste. */
async function member(app: BackendApp, ownerId: string, name: string, permissions: AccessPermission[]) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await app.call('access.selectAccount', { accountId: acc.id });
  return acc;
}

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  // Reprise SEC-2d (C-1) : sans hôte branché, la règle des extensions à code refuse l'installation et l'accord.
  registerExtensionHost(app, new FakeHost());
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const alpha = await app.call('projects.create', { name: 'Projet Alpha', methodKey: 'builtin.simple' });
  const beta = await app.call('projects.create', { name: 'Projet SECRET-EXT', methodKey: 'builtin.simple' });
  const item = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Action Beta' });
  const scopes: AccessScope[] = [
    WS,
    { kind: 'project', projectId: alpha.id },
    { kind: 'project', projectId: beta.id },
    { kind: 'type', typeKey: 'action', projectId: beta.id },
    { kind: 'object', objectId: item.id },
  ];
  const path = buildCodeExtension(join(env.root, 'code.posext'), 'return 1;');
  const inspection = await app.call('extensions.inspect', { path });
  await app.call('extensions.install', { path, checksum: inspection.checksum, acceptUnsigned: true, grants: scopes.map((scope) => ({ permission: 'data.read', scope })) });
  return { app, alpha, beta, item, path };
}

describe('C extensions.get / extensions.inspect : libellé de portée d’un accord', () => {
  it('un projet que le compte ne lit pas n’est pas nommé ; projets lus et espace : inchangés ; propriétaire et mode individuel : identiques', async () => {
    const { app, alpha, beta, item, path } = await setup();
    const individual = await app.call('extensions.get', { id: ID });
    const individualInspect = (await app.call('extensions.inspect', { path })).existingGrants;
    // Relevé de départ : les libellés nomment les projets.
    expect(individual.grants.map((g) => g.scopeText).sort()).toEqual([
      'le projet « Projet Alpha »',
      'le projet « Projet SECRET-EXT »',
      'les objets de type « action » du projet « Projet SECRET-EXT »',
      `l’objet ${item.id}`,
      'tout l’espace',
    ]);
    expect(individualInspect).toEqual(individual.grants);

    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    // Propriétaire en mode équipe : rien ne change.
    expect(await app.call('extensions.get', { id: ID })).toEqual(individual);
    expect((await app.call('extensions.inspect', { path })).existingGrants).toEqual(individualInspect);

    const alphaId = alpha.id;
    await member(app, owner.id, 'Eli', [group('extensions'), readProject(alphaId)]);
    await expect(app.call('projects.get', { id: beta.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await app.call('projects.get', { id: alphaId })).project.name).toBe('Projet Alpha');

    const detail = await app.call('extensions.get', { id: ID });
    expect(leaks(detail, ['SECRET-EXT'])).toEqual([]);
    expect(detail.grants.map((g) => g.scopeText).sort()).toEqual([
      'le projet « (projet non visible) »',
      'le projet « Projet Alpha »',
      'les objets de type « action » du projet « (projet non visible) »',
      `l’objet ${item.id}`,
      'tout l’espace',
    ]);
    // Le reste de chaque accord est inchangé (seul le libellé dépend du compte).
    expect(detail.grants.map((g) => ({ ...g, scopeText: '' }))).toEqual(individual.grants.map((g) => ({ ...g, scopeText: '' })));

    const inspection = await app.call('extensions.inspect', { path });
    expect(leaks(inspection, ['SECRET-EXT'])).toEqual([]);
    expect(inspection.existingGrants).toEqual(detail.grants);

    // Retour au propriétaire : libellés complets, identiques au relevé de départ.
    await app.call('access.selectAccount', { accountId: owner.id });
    expect(await app.call('extensions.get', { id: ID })).toEqual(individual);
  }, 60_000);
});
