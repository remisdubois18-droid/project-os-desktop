/**
 * Chantier N, décision R-36 du propriétaire (avertissement au moment des écritures) dans l'application assemblée : une
 * exécution qui a appliqué des écritures sans confirmation est signalée dans l'activité de l'extension ; une exécution
 * qui n'a rien appliqué ne l'est pas. Depuis SEC-G-1 (CH-86), une extension qui déclare l'accès au réseau ne peut plus
 * appliquer sans confirmation : l'extension de ce scénario est donc locale (sans `network.hosts`).
 *
 * Dans le Cloud (root, `--no-sandbox`), l'application assemblée n'exécute aucun code d'extension : l'espace est donc
 * préparé AVANT le lancement par le backend réel avec le DOUBLE DE TEST de l'hôte (`FakeHost`, aucune isolation), puis
 * ouvert dans l'application. Le bandeau affiché juste après « Exécuter » ou une action de panneau est vérifié plus bas,
 * par le harnais d'interface (`CodePanel` et `PanelFrame` rendus dans Electron, pont simulé).
 */
import { _electron as electron, expect, test } from '@playwright/test';
import { build } from 'esbuild';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { registerExtensionHost } from '../../src/backend/modules/extensions/host-port';
import { runScheduledTick } from '../../src/backend/modules/extensions/scheduler';
import { buildCodeExtension } from '../fixtures/extensions/builder';
import { FakeHost } from '../fixtures/extensions/fake-host';
import { testEnv } from '../helpers/backend';
import { launch, sandbox, shot } from './app';

test('activité : écritures appliquées sans confirmation signalées ; rien pour une exécution sans application', async () => {
  const s = sandbox();
  const directory = join(s.workspaces, 'Appliquées');
  // Préparation par le helper commun (MC18-N-2) ; réglages et espace dans le bac à sable `s` du parcours.
  const env = testEnv();
  const backend = env.makeApp({ settingsDir: join(s.root, 'preparation'), defaultWorkspacesDir: s.workspaces, defaultUserName: 'Préparation' });
  const host = new FakeHost();
  registerExtensionHost(backend, host);
  await backend.call('workspace.create', { directory, name: 'Appliquées' });
  const p1 = (await backend.call('projects.create', { name: 'Projet appliqué', methodKey: 'builtin.simple' })).id;
  const action = (await backend.call('items.create', { projectId: p1, typeKey: 'action', title: 'Action à reformuler' })).id;
  const ext = buildCodeExtension(join(s.root, 'appliquer.posext'), 'return 1;', {
    id: 'exemple.appliquer',
    name: 'Application locale',
    permissions: ['data.write', 'data.apply', 'data.read', 'schedule'],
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
      { permission: 'schedule', scope: { kind: 'workspace' }, schedule: { everyMinutes: 60 } },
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
  // Exécution planifiée qui applique (LN6-2) : la personne n'est pas devant l'écran au moment de l'écriture.
  host.program = async (ctx) => {
    await ctx.call('items.get', { id: action });
    return ctx.call('proposals.create', { kind: 'update', itemId: action, baseRev: 2, title: 'Action replanifiée par l’extension' });
  };
  const granted = (await backend.call('extensions.get', { id: 'exemple.appliquer' })).grants.find((g) => g.permission === 'schedule')!;
  expect((await runScheduledTick(backend, new Date(Date.parse(granted.grantedAt) + 60 * 60_000).toISOString())).started).toEqual(['exemple.appliquer']);
  const scheduled = (await backend.call('extensions.activity', { id: 'exemple.appliquer' })).runs[0]!;
  expect(scheduled).toMatchObject({ trigger: 'schedule', appliedWrites: { count: 1 } });
  env.cleanup();

  const { app, page } = await launch(s);
  await page.getByLabel('Chemin d’un espace existant').fill(directory);
  await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Extensions', exact: true }).click();
  await page.getByRole('button', { name: 'Détails de Application locale' }).click();
  const activity = page.getByRole('table', { name: 'Activité de l’extension' });
  const rows = activity.getByRole('row');
  // En-tête, puis la planifiée (la plus récente), celle qui n'a rien appliqué et la manuelle qui a appliqué.
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(2)).not.toContainText('sans confirmation');
  await expect(rows.nth(3)).toContainText('1 appliquée(s) sans confirmation');
  // Dans l'activité, conteneur non vivant (LN6-4) : aucune région `status`.
  await expect(activity.getByRole('status')).toHaveCount(0);
  // Exécution planifiée (LN6-2) : compte rendu complet, daté, dans sa ligne.
  await expect(rows.nth(1)).toContainText('(planifiée)');
  const planned = rows.nth(1).getByRole('group', { name: 'Écritures appliquées sans confirmation' });
  await expect(planned).toContainText('1 écriture appliquée sans confirmation');
  await expect(planned).toContainText('par l’exécution du');
  await expect(planned).toContainText('Action replanifiée par l’extension');
  // Compte rendu complet dans la ligne de l'activité (LN5-1) : objet (référence et titre lus sous le compte), rappel avec
  // l'origine, lien vers l'historique du projet ; aucun pour l'exécution qui n'a rien appliqué.
  await expect(rows.nth(2).getByRole('group')).toHaveCount(0);
  const notice = rows.nth(3).getByRole('group', { name: 'Écritures appliquées sans confirmation' });
  await expect(notice).toContainText('1 écriture appliquée sans confirmation');
  // Titre lu sous le compte à l'ouverture : l'objet porte aujourd'hui le titre de la planifiée.
  await expect(notice).toContainText('Action replanifiée par l’extension');
  await expect(notice).toContainText('(modifié)');
  // SEC-G-1 : extension sans accord réseau — aucun rappel « accès au réseau ».
  await expect(notice).not.toContainText('accès au réseau');
  // MC17-S-2 : la capture montre le compte rendu (défilement jusqu'à la ligne de l'exécution manuelle qui a appliqué).
  // UI-12 : la ligne vit dans `.table-wrap`, cadre à défilement propre — un défilement « au besoin » peut la laisser
  // à quelques pixels du bord du cadre (ratio < 1) ; le centrage fait défiler cadre et page.
  await notice.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await expect(notice).toBeInViewport({ ratio: 1 });
  await shot(page, 'extensions-applied-01-activite');
  // Le lien de la planifiée mène à l'onglet « Historique » du projet, où figure la modification.
  await planned.getByRole('button', { name: 'Voir l’historique du projet' }).click();
  await expect(page.getByRole('heading', { name: 'Projet appliqué' }).first()).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Historique' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('Action replanifiée par l’extension').first()).toBeVisible();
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
    // Profil du poste isolé pour le harnais d'interface : sans ces variables, Electron écrit ses caches sous le
    // vrai `%APPDATA%\Electron` du poste (constat CH-93 — même règle que launch() de app.ts, CH-88).
    mkdirSync(join(dir, 'profil', 'AppData', 'Roaming'), { recursive: true });
    mkdirSync(join(dir, 'profil', 'AppData', 'Local'), { recursive: true });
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
      const browser = await electron.launch({
        args,
        env: {
          ...process.env,
          POS_UI_SCENARIO: `scenario=${scenario}`,
          USERPROFILE: join(dir, 'profil'),
          HOME: join(dir, 'profil'),
          APPDATA: join(dir, 'profil', 'AppData', 'Roaming'),
          LOCALAPPDATA: join(dir, 'profil', 'AppData', 'Local'),
        },
      });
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
          await expect(notice).toContainText('Rappel : l’accès au réseau de cette extension (https://api.exemple.org) était en vigueur pendant une partie de cette exécution');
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
