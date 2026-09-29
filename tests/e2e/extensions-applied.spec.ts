/**
 * Chantier N, décision R-36 du propriétaire (avertissement au moment des écritures) dans l'application assemblée : une
 * exécution qui a appliqué des écritures sans confirmation est signalée dans l'activité de l'extension, avec le rappel
 * réseau ; une exécution qui n'a rien appliqué ne l'est pas.
 *
 * Dans le Cloud (root, `--no-sandbox`), l'application assemblée n'exécute aucun code d'extension : l'espace est donc
 * préparé AVANT le lancement par le backend réel avec le DOUBLE DE TEST de l'hôte (`FakeHost`, aucune isolation), puis
 * ouvert dans l'application. Le compte rendu affiché juste après « Exécuter » est vérifié par le rendu React réel
 * (`tests/unit/extensions-panel.test.ts`).
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { BackendApp } from '../../src/backend/app/backend-app';
import { registerExtensionHost } from '../../src/backend/modules/extensions/host-port';
import { buildCodeExtension } from '../fixtures/extensions/builder';
import { FakeHost } from '../fixtures/extensions/fake-host';
import { launch, sandbox, shot } from './app';

test('activité : écritures appliquées sans confirmation signalées, avec rappel réseau ; rien pour une exécution sans application', async () => {
  const s = sandbox();
  const directory = join(s.workspaces, 'Appliquées');
  const backend = new BackendApp({
    settingsDir: join(s.root, 'preparation'),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: s.workspaces,
    defaultUserName: 'Préparation',
  });
  const host = new FakeHost();
  registerExtensionHost(backend, host);
  await backend.call('workspace.create', { directory, name: 'Appliquées' });
  const p1 = (await backend.call('projects.create', { name: 'Projet appliqué', methodKey: 'builtin.simple' })).id;
  const action = (await backend.call('items.create', { projectId: p1, typeKey: 'action', title: 'Action à reformuler' })).id;
  const ext = buildCodeExtension(join(s.root, 'appliquer.posext'), 'return 1;', {
    id: 'exemple.appliquer',
    name: 'Application réseau',
    permissions: ['data.write', 'data.apply', 'data.read', 'network.hosts'],
    network: { hosts: [{ url: 'https://api.exemple.org' }] },
  });
  const i = await backend.call('extensions.inspect', { path: ext });
  const scope = { kind: 'project' as const, projectId: p1 };
  await backend.call('extensions.install', {
    path: ext,
    checksum: i.checksum,
    acceptUnsigned: true,
    grants: [
      { permission: 'data.write', scope },
      { permission: 'data.apply', scope },
      { permission: 'data.read', scope },
      { permission: 'network.hosts', scope: { kind: 'workspace' }, hosts: ['https://api.exemple.org'] },
    ],
  });
  host.program = async (ctx) => {
    await ctx.call('items.get', { id: action });
    return ctx.call('proposals.create', { kind: 'update', itemId: action, baseRev: 1, title: 'Action reformulée par l’extension' });
  };
  const applied = await backend.call('extensions.run', { id: 'exemple.appliquer' });
  expect(applied.run.appliedWrites).toMatchObject({ count: 1 });
  host.program = async () => null;
  const quiet = await backend.call('extensions.run', { id: 'exemple.appliquer' });
  expect(quiet.run.appliedWrites).toBeNull();
  backend.dispose();

  const { app, page } = await launch(s);
  await page.getByLabel('Chemin d’un espace existant').fill(directory);
  await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Extensions', exact: true }).click();
  await page.getByRole('button', { name: 'Détails de Application réseau' }).click();
  const activity = page.getByRole('table', { name: 'Activité de l’extension' });
  const rows = activity.getByRole('row');
  // En-tête, puis la plus récente (rien appliqué) et celle qui a appliqué.
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(1)).not.toContainText('sans confirmation');
  await expect(rows.nth(2)).toContainText('1 appliquée(s) sans confirmation — accès au réseau');
  await shot(page, 'extensions-applied-01-activite');
  // L'objet a bien été modifié, et la modification figure à l'historique du projet.
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByText('Projet appliqué').first().click();
  await expect(page.getByText('Action reformulée par l’extension').first()).toBeVisible();
  await app.close();
});
