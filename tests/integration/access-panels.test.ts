/**
 * Précisions d'accès des panneaux d'extension (N-8, LIV-20260929-1615-K point 4) en mode équipe : lire les panneaux
 * d'un projet demande la lecture de ce projet ; ceux de l'accueil, la lecture de l'espace ; agir sur un panneau demande
 * l'écriture sur le projet du panneau (comme `extensions.run`). Refus avant tout traitement du module.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { AccessPermission } from '../../src/core/contracts/api/access';

let root: string;
let app: BackendApp;
afterEach(() => {
  app?.dispose();
  rmSync(root, { recursive: true, force: true });
});

const code = (p: Promise<unknown>) =>
  p.then(
    () => 'permis',
    (e: { code?: string }) => (e.code === 'FORBIDDEN' ? 'refusé' : `autre : ${e.code ?? ''}`),
  );

it('N-8 : lecture des panneaux par projet ou espace ; action sur un panneau en écriture sur le projet du panneau', async () => {
  root = mkdtempSync(join(tmpdir(), 'pos-access-panneaux-'));
  app = new BackendApp({ settingsDir: join(root, 'settings'), appName: 'Project OS', appVersion: '0.0.0-test', platform: process.platform, desktop: false, defaultWorkspacesDir: join(root, 'ws'), defaultUserName: 'Responsable', secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(root, 'ws', 'espace'), name: 'Équipe' });
  const alpha = (await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const beta = (await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' })).id;
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  const account = async (name: string, permissions: AccessPermission[]) => {
    await app.call('access.selectAccount', { accountId: owner.id });
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'project', projectId: alpha } });
    return acc;
  };
  const WS = { kind: 'workspace' } as const;
  const reader = await account('Lecteur', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }]);
  const writer = await account('Rédacteur', [{ grant: { kind: 'nature', nature: 'write' }, scope: WS }]);

  await app.call('access.selectAccount', { accountId: reader.id });
  expect(await code(app.call('extensions.panels', { placement: 'project', projectId: alpha }))).toBe('permis');
  expect(await code(app.call('extensions.panels', { placement: 'project', projectId: beta }))).toBe('refusé');
  // Accueil : lecture de l'espace (le rôle n'est attribué que sur Alpha).
  expect(await code(app.call('extensions.panels', { placement: 'workspace' }))).toBe('refusé');
  // LK4-2 (E7) : l'accueil reste l'espace même si un projet lisible est fourni (le module ignore alors le projet).
  expect(await code(app.call('extensions.panels', { placement: 'workspace', projectId: alpha }))).toBe('refusé');
  // Action : écriture exigée (la lecture ne suffit pas), refusée avant que le module ne cherche l'extension.
  expect(await code(app.call('extensions.panelAction', { id: 'ext.inconnue', placement: 'project', projectId: alpha }))).toBe('refusé');

  await app.call('access.selectAccount', { accountId: writer.id });
  // Écriture sur Alpha : le contrôle d'accès laisse passer ; le module répond ensuite (extension inconnue).
  expect(await code(app.call('extensions.panelAction', { id: 'ext.inconnue', placement: 'project', projectId: alpha }))).not.toBe('refusé');
  expect(await code(app.call('extensions.panelAction', { id: 'ext.inconnue', placement: 'project', projectId: beta }))).toBe('refusé');
  expect(await code(app.call('extensions.panelAction', { id: 'ext.inconnue', placement: 'workspace' }))).toBe('refusé');
  // LK4-2 (E7) : action sur un panneau de l'accueil avec un projet où le compte écrit : toujours refusée (espace).
  expect(await code(app.call('extensions.panelAction', { id: 'ext.inconnue', placement: 'workspace', projectId: alpha }))).toBe('refusé');

  // Propriétaire (tous les droits sur l'espace) : accueil permis.
  await app.call('access.selectAccount', { accountId: owner.id });
  expect(await code(app.call('extensions.panels', { placement: 'workspace' }))).toBe('permis');
});
