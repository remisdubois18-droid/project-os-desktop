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
import { _electron as electron, expect, test } from '@playwright/test';
import { build } from 'esbuild';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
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
  // Compte rendu complet dans la ligne de l'activité (LN5-1) : objet (référence et titre lus sous le compte), rappel avec
  // l'origine, lien vers l'historique du projet ; aucun pour l'exécution qui n'a rien appliqué.
  await expect(rows.nth(1).getByRole('status')).toHaveCount(0);
  const notice = rows.nth(2).getByRole('status', { name: 'Écritures appliquées sans confirmation' });
  await expect(notice).toContainText('1 écriture appliquée sans confirmation');
  await expect(notice).toContainText('Action reformulée par l’extension');
  await expect(notice).toContainText('(modifié)');
  await expect(notice).toContainText('Rappel : cette extension a aussi accès au réseau (https://api.exemple.org)');
  await shot(page, 'extensions-applied-01-activite');
  // Le lien mène à l'historique du projet, où figure la modification.
  await notice.getByRole('button', { name: 'Voir l’historique du projet' }).click();
  await expect(page.getByRole('heading', { name: 'Projet appliqué' }).first()).toBeVisible();
  await expect(page.getByText('Action reformulée par l’extension').first()).toBeVisible();
  await app.close();
});

/**
 * LN5-2 : branchement du bandeau dans `CodePanel` (après « Exécuter ») et dans `PanelFrame` (après « Afficher »), rendus
 * dans Chromium par le harnais d'interface (pont simulé, `NavigationContext` réel).
 */
test.describe('bandeau R-36 branché dans CodePanel et PanelFrame (harnais d’interface)', () => {
  let dir = '';
  test.beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'pos-ui-harness-'));
    await build({
      entryPoints: ['tests/fixtures/extensions/ui-harness/entry.jsx'],
      bundle: true,
      platform: 'browser',
      format: 'iife',
      jsx: 'automatic',
      loader: { '.css': 'empty' },
      define: { 'process.env.NODE_ENV': '"production"' },
      outfile: join(dir, 'harness.js'),
      logLevel: 'warning',
    });
    writeFileSync(join(dir, 'index.html'), '<!doctype html><meta charset="utf-8"><div id="root"></div><script src="harness.js"></script>');
    // Fenêtre Electron minimale (même moteur que l'application) : aucun pont réel, le harnais simule `window.projectOs`.
    writeFileSync(
      join(dir, 'main.cjs'),
      `const { app, BrowserWindow } = require('electron');
app.whenReady().then(() => {
  const w = new BrowserWindow({ width: 1200, height: 900, webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } });
  w.loadFile(${JSON.stringify(join(dir, 'index.html'))}, { search: process.env.POS_UI_SCENARIO });
});`,
    );
  });
  test.afterAll(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  for (const scenario of ['applied', 'none'] as const) {
    test(`exécution ${scenario === 'applied' ? 'qui a appliqué : bandeau, objets, lien, rappel' : 'sans application : aucun bandeau'}`, async () => {
      const args = [join(dir, 'main.cjs')];
      if (process.platform === 'linux') args.unshift('--no-sandbox');
      const browser = await electron.launch({ args, env: { ...process.env, POS_UI_SCENARIO: `scenario=${scenario}` } });
      const page = await browser.firstWindow();
      await page.waitForLoadState('domcontentloaded');
      const code = page.getByRole('region', { name: 'Exécution isolée' });
      await code.getByRole('button', { name: 'Exécuter' }).click();
      await expect(code.getByLabel('Résultat de l’exécution')).toBeVisible();
      const panel = page.getByRole('article', { name: 'Panneau de l’extension exemple.ui' });
      await panel.getByRole('button', { name: 'Afficher' }).click();
      const notices = page.getByRole('status', { name: 'Écritures appliquées sans confirmation' });
      if (scenario === 'none') {
        await expect(code.getByLabel('Résultat de l’exécution')).toContainText('Terminée.');
        await expect(notices).toHaveCount(0);
      } else {
        await expect(notices).toHaveCount(2);
        for (const notice of [code.getByRole('status'), panel.getByRole('status')]) {
          await expect(notice).toContainText('3 écritures appliquées sans confirmation');
          await expect(notice).toContainText('ACT-1 — Action reformulée');
          await expect(notice).toContainText('(modifié, état changé)');
          await expect(notice).toContainText('ACT-2 — Action créée');
          await expect(notice).toContainText('Rappel : cette extension a aussi accès au réseau (https://api.exemple.org)');
          await expect(notice.getByRole('button', { name: 'Voir l’historique du projet' })).toHaveCount(1);
        }
        await code.getByRole('status').getByRole('button', { name: 'Voir l’historique du projet' }).click();
        await panel.getByRole('button', { name: 'ACT-2 — Action créée' }).click();
        expect(await page.evaluate(() => (globalThis as unknown as { routes: unknown[] }).routes)).toEqual([
          { kind: 'project', projectId: 'p1', tab: 'history' },
          { kind: 'project', projectId: 'p1', itemId: 'a2' },
        ]);
      }
      await browser.close();
    });
  }
});
