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
import { _electron as electron, expect, test, type Locator } from '@playwright/test';
import { build } from 'esbuild';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { registerExtensionHost } from '../../src/backend/modules/extensions/host-port';
import { runScheduledTick } from '../../src/backend/modules/extensions/scheduler';
import { buildCodeExtension } from '../fixtures/extensions/builder';
import { FakeHost } from '../fixtures/extensions/fake-host';
import { codeExtensionsDisabledMessage } from '../../src/core/extensions/platform';
import { testEnv } from '../helpers/backend';
import { launch, sandbox, shot } from './app';
import { rubriqueProjet } from './helpers/onglets-projet';
import { montrerMenu, rubrique } from './helpers/espaces';

/** Refus de la règle du produit pour ce poste, ou `null` là où le code est admis (Linux). */
const codeRefusal = codeExtensionsDisabledMessage(process.platform);

/**
 * Amène le compte rendu au milieu de son cadre `.table-wrap` et de la page, sur les DEUX axes. Le tableau de l'activité
 * ne descend pas sous ≈ 800 px (pastille et boutons insécables) : sous ~1 260 px de fenêtre, il défile aussi
 * horizontalement dans son cadre (UI-12). Un défilement « au plus près » sur cet axe (`inline: 'nearest'`, valeur par
 * défaut de `scrollIntoView`) cale le bord droit du compte rendu, fractionnaire, sur celui du cadre, et le décalage
 * entier du défilement en laisse moins d'un pixel au-delà : constat Windows du 2026-10-15 « viewport ratio 0.9984 »,
 * reproduit sous Linux sur un écran de 1 024 × 768 (fenêtre ramenée à 1 023 px, cadre de 637 px, 0,09 px coupé :
 * 0.9997). Centré, le compte rendu garde une marge des deux côtés (au moins celle de sa cellule, 12 px, en butée).
 */
const centerInView = (notice: Locator) => notice.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'center' }));

/**
 * Cadres qui ont dû défiler pour montrer l'élément mais que la personne ne peut pas faire défiler (`overflow: hidden` ou
 * `clip`) : un défilement par programme les atteint quand même, la souris et le clavier non. Attendu : aucun.
 */
const unreachableScrollers = (notice: Locator) => notice.evaluate((el) => {
  const blocked: string[] = [], doc = el.ownerDocument;
  for (let p = el.parentElement; p; p = p.parentElement) {
    const style = doc.defaultView!.getComputedStyle(p), allowed = p === doc.scrollingElement ? ['auto', 'scroll', 'visible'] : ['auto', 'scroll'];
    if (p.scrollLeft > 0 && !allowed.includes(style.overflowX)) blocked.push(`${p.tagName.toLowerCase()}.${p.className} (horizontal : ${style.overflowX})`);
    if (p.scrollTop > 0 && !allowed.includes(style.overflowY)) blocked.push(`${p.tagName.toLowerCase()}.${p.className} (vertical : ${style.overflowY})`);
  }
  return blocked;
});

/**
 * Points du compte rendu (centre et coins, à 12 px des bords, au-delà de l'arrondi) que recouvre un autre élément :
 * colonne ou en-tête fixes du tableau (UI-12), barre de défilement. Le ratio de visibilité ne voit que les découpes,
 * pas ce qui passe par-dessus. Les notifications éphémères (`.toasts`) sont hors mise en page. Attendu : aucun.
 */
const coveredPoints = (notice: Locator) => notice.evaluate((el) => {
  const r = el.getBoundingClientRect(), inset = 12;
  const points = [[(r.left + r.right) / 2, (r.top + r.bottom) / 2], [r.left + inset, r.top + inset], [r.right - inset, r.top + inset], [r.left + inset, r.bottom - inset], [r.right - inset, r.bottom - inset]] as const;
  return points.flatMap(([x, y]) => {
    const hit = el.ownerDocument.elementFromPoint(x, y);
    return hit && (el.contains(hit) || hit.closest('.toasts')) ? [] : [`(${Math.round(x)}, ${Math.round(y)}) : ${hit ? `${hit.tagName.toLowerCase()}.${hit.className}` : 'hors de la fenêtre'}`];
  });
});

test('activité : écritures appliquées sans confirmation signalées ; rien pour une exécution sans application', async () => {
  const s = sandbox();
  const directory = join(s.workspaces, 'Appliquées');
  // Préparation par le helper commun (MC18-N-2) ; réglages et espace dans le bac à sable `s` du parcours.
  const env = testEnv();
  const backend = env.makeApp({ settingsDir: join(s.root, 'preparation'), defaultWorkspacesDir: s.workspaces, defaultUserName: 'Préparation' });
  const host = new FakeHost();
  registerExtensionHost(backend, host);
  await backend.call('workspace.create', { directory, name: 'Appliquées', password: 'essai-chiffrement', rememberOnStation: true });
  await backend.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [] }); // extension de test non signée (D-350)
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

  // EFC-10 : l'espace porte une extension planifiée préparée avec un hôte simulé ; bac à sable coupé comme avant, pour qu'aucune
  // exécution réelle ne vienne s'ajouter à l'activité que ce parcours relit.
  const { app, page } = await launch(s, { noSandbox: true });
  await page.getByLabel('Chemin d’un Espace de travail existant').fill(directory);
  await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
  // Espace préparé sous d'autres réglages (D-315) : son mot de passe est demandé une fois sur ce poste.
  await page.locator('[data-workspace-key-prompt]').getByLabel('Mot de passe de l’Espace de travail').fill('essai-chiffrement');
  await page.locator('[data-workspace-key-prompt]').getByRole('button', { name: 'Ouvrir l’Espace de travail' }).click();
  await rubrique(page, 'Extensions');
  await page.getByRole('button', { name: 'Détails de Application locale' }).click();
  const activity = page.getByRole('table', { name: 'Activité de l’extension' });
  const rows = activity.getByRole('row');
  // En-tête, puis la planifiée (la plus récente), celle qui n'a rien appliqué et la manuelle qui a appliqué.
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(2)).not.toContainText('sans confirmation');
  await expect(rows.nth(3)).toContainText('1 appliquée sans confirmation');
  // Dans l'activité, conteneur non vivant (LN6-4) : aucune région `status`.
  await expect(activity.getByRole('status')).toHaveCount(0);
  // Exécution planifiée (LN6-2) : compte rendu complet, daté, dans sa ligne.
  await expect(rows.nth(1)).toContainText('(planifiée)');
  const planned = rows.nth(1).getByRole('group', { name: 'Écritures appliquées sans confirmation' });
  await expect(planned).toContainText('1 écriture appliquée sans confirmation');
  await expect(planned).toContainText('par l’exécution du');
  await expect(planned).toContainText('Action replanifiée par l’extension');
  // Compte rendu complet dans la ligne de l'activité (LN5-1) : objet (référence et titre lus à l’ouverture), rappel avec
  // l'origine, lien vers l'historique du projet ; aucun pour l'exécution qui n'a rien appliqué.
  await expect(rows.nth(2).getByRole('group')).toHaveCount(0);
  const notice = rows.nth(3).getByRole('group', { name: 'Écritures appliquées sans confirmation' });
  await expect(notice).toContainText('1 écriture appliquée sans confirmation');
  // Titre lu à l’ouverture : l'objet porte aujourd'hui le titre de la planifiée.
  await expect(notice).toContainText('Action replanifiée par l’extension');
  await expect(notice).toContainText('(modifié)');
  // SEC-G-1 : extension sans accord réseau — aucun rappel « accès au réseau ».
  await expect(notice).not.toContainText('accès au réseau');
  // MC17-S-2 : la capture montre le compte rendu (défilement jusqu'à la ligne de l'exécution manuelle qui a appliqué).
  // UI-12 : la ligne vit dans `.table-wrap`, cadre à défilement propre (vertical et horizontal) ; le centrage sur les
  // deux axes fait défiler cadre et page (`centerInView`).
  await centerInView(notice);
  await expect(notice).toBeInViewport({ ratio: 1 });
  expect(await unreachableScrollers(notice)).toEqual([]);
  expect(await coveredPoints(notice)).toEqual([]);
  await shot(page, 'extensions-applied-01-activite');
  // Fenêtres étroites, sur toute plateforme : largeur minimale de l'application (960 px), écran supposé du poste
  // Windows hébergé (1 024 px, non relevé), puis 1 024 px avec le zoom de l'application à 125 % (« Zoom avant »,
  // UI-12). Le tableau y défile horizontalement (contrôlé : sinon l'essai serait sans objet) et le compte rendu reste
  // entier et atteignable par la personne. Avec le seul centrage vertical d'avant, l'essai échoue aussi sous Linux :
  // 0.9997 sur un écran de 1 024 × 768 (fenêtre ramenée à l'écran), 0.9997 à 960 px et 0.9993 à 125 % dans cette
  // boucle ; l'écran de 1 440 px du passage Linux ne le montrait pas.
  // Écart de mise en page relevé, NON corrigé ici (arbitrage UI-12 à rendre) : à 125 %, le cadre (428 px) est plus
  // étroit que la colonne figée « Début » (93 px) et le compte rendu (346 px) réunis ; en butée du défilement, cette
  // colonne recouvre le début de chaque ligne de l'avertissement (sous Linux : 7,6 px de texte à 1 024 px, 58,8 px à
  // 960 px). Le recouvrement n'est donc exigé nul qu'à 100 % ; à 125 %, chaque partie reste atteignable par défilement.
  // Écran du poste trop étroit pour une largeur (la relecture du correctif cite 1 366 × 768 à 150 %, recette UI-12) :
  // cette largeur est sautée avec mention (`resize`) ; le contrôle à la taille du lancement, plus haut, reste fait.
  // Constat sous Linux (xvfb sans gestionnaire de fenêtres, écran de 960 × 720) : l'ancienne attente « la largeur
  // utile change » expirait dès 960 px, la fenêtre du lancement y étant déjà ramenée ; 1 024 px y est ensuite accordé
  // au-delà de l'écran. Le saut lui-même n'a été éprouvé qu'en bornant la fenêtre par l'essai (copie temporaire).
  const url = page.url();
  const frame = page.locator('.table-wrap').filter({ has: activity });
  /** Fenêtre principale (taille utile, cadre), zone de travail de son écran et largeur utile de la page (px CSS). */
  const geometry = async () => {
    const g = await app.evaluate(({ BrowserWindow, screen }, u) => {
      const win = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL() === u)!;
      const [cw, ch] = win.getContentSize(), [ow, oh] = win.getSize();
      const area = screen.getDisplayMatching(win.getBounds()).workAreaSize;
      return { content: [cw!, ch!] as const, frame: [ow! - cw!, oh! - ch!] as const, area: [area.width, area.height] as const };
    }, url);
    return { ...g, inner: await page.evaluate(() => (globalThis as unknown as { innerWidth: number }).innerWidth) };
  };
  /**
   * Fenêtre de `width` px utiles au zoom `zoom` (hauteur 700 par défaut, que l'écran peut borner sans conséquence ici),
   * puis attente de la nouvelle mise en page : largeur de la fenêtre et largeur utile de la page (≈ width / zoom). Rend
   * `true` quand elle est obtenue. Une largeur que l'écran contient (zone de travail moins le cadre de la fenêtre) et
   * qui n'est pas obtenue fait échouer l'essai en nommant l'étape. Une largeur plus grande que l'écran est quand même
   * demandée (le système peut l'accorder) ; refusée, l'étape est sautée avec mention — annotation `largeur-non-eprouvee`
   * et console — au lieu d'un délai opaque : c'est l'écran qui borne la fenêtre, pas l'application (`required` : jamais
   * sautée).
   */
  const resize = async (label: string, width: number, zoom: number, opts: { height?: number; required?: boolean } = {}): Promise<boolean> => {
    const start = await geometry();
    const strict = opts.required === true || width + start.frame[0] <= start.area[0];
    await app.evaluate(({ BrowserWindow }, [u, w, h, z]) => {
      const win = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL() === u)!;
      win.webContents.setZoomFactor(z);
      win.setContentSize(w, h);
    }, [url, width, opts.height ?? 700, zoom] as const);
    const deadline = Date.now() + (strict ? 10_000 : 3_000);
    for (;;) {
      const g = await geometry();
      const seen = `fenêtre obtenue de ${g.content[0]} px utiles, page de ${g.inner} px (attendu ≈ ${Math.round(width / zoom)}), ` +
        `zone de travail de l'écran ${g.area[0]}×${g.area[1]} px, cadre de la fenêtre ${g.frame[0]} px`;
      if (Math.abs(g.content[0] - width) <= 1 && Math.abs(g.inner - width / zoom) <= 1) {
        console.log(`[e2e] ${label} : ${seen}`);
        return true;
      }
      if (Date.now() > deadline) {
        if (strict) throw new Error(`${label} : la fenêtre n'a pas pris la largeur demandée en 10 s (${seen}).`);
        // Largeur accordée mais page à la mauvaise largeur utile : ce n'est pas l'écran qui borne (zoom non appliqué, mise
        // en page en retard) — échec nommé, jamais une étape sautée.
        if (Math.abs(g.content[0] - width) <= 1) throw new Error(`${label} : largeur accordée mais page à ${g.inner} px au lieu de ≈ ${Math.round(width / zoom)} (zoom ${zoom}) (${seen}).`);
        const why = `${label} non éprouvée : écran trop étroit pour cette largeur (${seen}).`;
        test.info().annotations.push({ type: 'largeur-non-eprouvee', description: why });
        console.warn(`[e2e] ${why}`);
        return false;
      }
      await page.waitForTimeout(100); // attente voulue : intervalle de la boucle de sondage de la largeur (bornée à 10 s)
    }
  };
  const initial = (await geometry()).content;
  for (const [width, zoom] of [[960, 1], [1024, 1], [1024, 1.25]] as const) {
    const label = `fenêtre de ${width} px à ${zoom * 100} %`;
    if (!(await resize(label, width, zoom))) continue;
    // Sous 1200 px, le menu se replie seul (ERG-04) et le tableau tient en entier : montré, il laisse le cas étroit à éprouver.
    await montrerMenu(page);
    expect(await frame.evaluate((el) => el.scrollWidth > el.clientWidth), `${label} : défilement horizontal du tableau`).toBe(true);
    await centerInView(notice);
    await expect(notice, label).toBeInViewport({ ratio: 1 });
    expect(await unreachableScrollers(notice), label).toEqual([]);
    if (zoom === 1) expect(await coveredPoints(notice), label).toEqual([]);
  }
  // Retour à la fenêtre du lancement, taille déjà accordée par le système : obligatoire.
  await resize('retour à la fenêtre du lancement', initial[0], 1, { height: initial[1], required: true });
  // Espace préparé sous d'autres réglages, donc par un autre poste : ses accords et ses exécutions sont montrés comme tels ici, et un accord
  // se redonne d'un geste (là où la règle du produit admet le code).
  await expect(rows.nth(3)).toContainText('sur un autre poste');
  const reading = page.getByRole('table', { name: 'Permissions accordées' }).getByRole('row').filter({ hasText: 'Lire des données' });
  await expect(reading).toContainText('Donné sur un autre poste : sans effet ici.');
  if (codeRefusal === null) {
    const listed = page.getByRole('row').filter({ has: page.getByRole('button', { name: 'Détails de Application locale' }) });
    await expect(listed).toContainText('4 accords à redonner');
    await reading.scrollIntoViewIfNeeded();
    await shot(page, 'extensions-applied-02-accords-a-redonner');
    await reading.getByRole('button', { name: 'Redonner sur ce poste' }).click();
    await expect(listed).toContainText('3 accords à redonner');
    await expect(reading).toHaveCount(2);
    await expect(reading.getByRole('button', { name: 'Redonner sur ce poste' })).toHaveCount(0);
  }
  // Le lien de la planifiée mène à l'onglet « Historique » du projet, où figure la modification.
  await planned.getByRole('button', { name: 'Voir l’historique du projet' }).click();
  await expect(page.getByRole('heading', { name: 'Projet appliqué' }).first()).toBeVisible();
  await expect(rubriqueProjet(page, 'Historique')).toHaveAttribute('aria-current', 'page');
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
