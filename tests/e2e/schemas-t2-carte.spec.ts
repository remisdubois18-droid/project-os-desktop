/**
 * SCHEMAS T2a (UC-16, UC-21) — carte d'idées sur le produit construit : onglet « Schémas », création, édition **au clavier
 * seul** (ajouter, renommer, relier, déplacer, supprimer), plan lisible, enregistrement en nouvelle version, réouverture,
 * export SVG par le service, thème sombre, mention de la bibliothèque sans effet au clic, collage et dépôt d'image ou de HTML
 * refusés, **aucune requête hors du poste** et **aucune violation de la politique de contenu**.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot, type Sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';
import { exporterSchema, menuExporter } from './helpers/schemas';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${r.error.code} ${r.error.message}`);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}
type Model = { schemaVersion: number; kind: string; nodes: { id: string; label: string; x: number; y: number; parent?: string; itemId?: string; color?: string }[]; edges: { from: string; to: string; label?: string }[] };
type Reading = { version: number; latestVersion: number; content: Model; outline: string };

/** Relève toute requête de la fenêtre, toute violation de la politique de contenu et toute erreur de console. */
async function watch(page: Page): Promise<{ requests: string[]; errors: string[]; violations(): Promise<string[]> }> {
  const requests: string[] = [];
  const errors: string[] = [];
  page.context().on('request', (r) => requests.push(r.url()));
  page.on('request', (r) => requests.push(r.url()));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.evaluate(() => {
    const g = globalThis as unknown as { __csp: string[]; document: { addEventListener(t: string, f: (e: { blockedURI: string; violatedDirective: string }) => void): void } };
    g.__csp = [];
    g.document.addEventListener('securitypolicyviolation', (e) => g.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  return { requests, errors, violations: () => page.evaluate(() => (globalThis as unknown as { __csp: string[] }).__csp) };
}

async function openProject(page: Page, s: Sandbox, name: string): Promise<string> {
  await page.getByLabel('Nom de l’Espace de travail').fill('Schémas');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Schemas'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(name);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  return (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === name)!.id;
}

const saveDialogTo = (app: ElectronApplication, filePath: string) =>
  app.evaluate(({ dialog }, target) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: target });
  }, filePath);

test('carte d’idées : créer, éditer au clavier seul, enregistrer, rouvrir, exporter en SVG ; thème sombre ; aucun réseau', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const seen = await watch(page);
  const projectId = await openProject(page, s, 'Refonte du site');

  // Onglet « Schémas » : vide, puis création.
  await ongletProjet(page, 'Schémas', { exact: true });
  await expect(page.getByTestId('diagrams-tab')).toContainText('Aucun schéma dans ce projet');
  await page.getByTestId('diagram-new').click();
  const dialog = page.getByRole('dialog', { name: 'Nouveau schéma' });
  await dialog.getByLabel('Titre du schéma').fill('Carte du projet');
  await expect(dialog.getByRole('radio', { name: /Carte d’idées/ })).toBeChecked();
  await page.keyboard.press('Enter');
  const editor = page.getByTestId('diagram-editor');
  await expect(editor).toBeVisible();
  await expect(editor).toHaveAttribute('data-diagram-kind', 'mindmap');
  await expect(page.getByTestId('diagram-version')).toContainText('version 1');
  const documentId = (await api<{ item: { id: string } }[]>(page, 'documents.listDiagrams', { projectId }))[0]!.item.id;

  // Le dessin est là (un nœud), le plan aussi ; les attributs d'accessibilité sont posés.
  const canvas = page.getByTestId('diagram-canvas');
  await expect(canvas.locator('[data-diagram-node]')).toHaveCount(1);
  await expect(canvas).toHaveAttribute('aria-label', 'Dessin du schéma « Carte du projet »');
  const plan = page.getByTestId('diagram-plan');
  await expect(plan).toHaveAttribute('role', 'listbox');
  await expect(plan).toHaveAttribute('aria-keyshortcuts', /Alt\+N.*F2.*Delete.*Alt\+ArrowRight/);
  await expect(plan.getByRole('option')).toHaveText(['Carte du projet']);
  const announce = page.getByTestId('diagram-announce');
  await expect(announce).toHaveAttribute('aria-live', 'polite');
  // Libellés de la brique en français, mention gardée avec un nom accessible français.
  await expect(canvas.getByRole('button', { name: 'Agrandir' })).toBeVisible();
  await expect(canvas.getByRole('button', { name: 'Tout afficher' })).toBeVisible();
  const mention = canvas.locator('.react-flow__attribution a');
  await expect(mention).toHaveText('React Flow');
  await expect(mention).toHaveAttribute('aria-label', 'Schéma dessiné avec la bibliothèque React Flow');

  // --- Clavier seul à partir d'ici (aucun clic de souris jusqu'à l'enregistrement).
  await plan.focus();
  // Créer : Alt + N ajoute une branche, le libellé est aussitôt modifiable, Entrée le valide.
  await page.keyboard.press('Alt+KeyN');
  await expect(announce).toHaveText('Branche « Nouvelle idée » ajoutée sous « Carte du projet ».');
  await expect(page.getByLabel('Libellé', { exact: true })).toBeFocused();
  await page.keyboard.type('Contenus');
  await page.keyboard.press('Enter');
  await expect(announce).toHaveText('« Nouvelle idée » renommé en « Contenus ».');
  await expect(plan).toBeFocused();
  // Deuxième branche sous la racine : flèche haut pour choisir la racine, puis Alt + N.
  await page.keyboard.press('ArrowUp');
  await expect(announce).toHaveText('Carte du projet : forme 1 sur 2.');
  await page.keyboard.press('Alt+KeyN');
  await page.keyboard.type('Technique');
  await page.keyboard.press('Enter');
  // Sous-branche de « Technique » (le nœud ajouté est choisi).
  await page.keyboard.press('Alt+KeyN');
  await page.keyboard.type('Hébergement');
  await page.keyboard.press('Enter');
  await expect(plan.getByRole('option')).toHaveText(['Carte du projet', 'Niveau 2 : Contenus', 'Niveau 2 : Technique', 'Niveau 3 : Hébergement']);
  await expect(plan.getByRole('option', { name: /Hébergement/ })).toHaveAttribute('aria-selected', 'true');
  await expect(canvas.locator('[data-diagram-node]')).toHaveCount(4);

  // Renommer : F2, saisie, Entrée.
  await page.keyboard.press('F2');
  await expect(page.getByLabel('Libellé', { exact: true })).toBeFocused();
  await page.keyboard.press('Control+A');
  await page.keyboard.type('Hébergement web');
  await page.keyboard.press('Enter');
  await expect(announce).toHaveText('« Hébergement » renommé en « Hébergement web ».');

  // Relier : Alt + L mène à la liste « Relier à » ; choix au clavier, puis le bouton « Relier » (Tab, Entrée).
  await page.keyboard.press('Alt+KeyL');
  const linkTo = page.getByLabel('Relier à');
  await expect(linkTo).toBeFocused();
  await linkTo.selectOption({ label: 'Contenus' });
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('diagram-link')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(announce).toHaveText('« Hébergement web » relié à « Contenus ».');
  await expect(page.getByTestId('diagram-plan-links')).toContainText('« Hébergement web » vers « Contenus »');

  // Déplacer : Alt + flèche droite, depuis le plan.
  await plan.focus();
  const before = (await canvas.locator('[data-diagram-node="n4"]').boundingBox())!;
  await page.keyboard.press('Alt+ArrowRight');
  await expect(announce).toHaveText('« Hébergement web » déplacé vers la droite.');
  await page.keyboard.press('Alt+Shift+ArrowDown');
  await expect(announce).toHaveText('« Hébergement web » déplacé vers le bas.');
  await expect.poll(async () => (await canvas.locator('[data-diagram-node="n4"]').boundingBox())!.y).toBeGreaterThan(before.y);

  // Supprimer : une feuille part sans question ; Ctrl + Z la ramène ; puis suppression pour de bon d'une autre feuille.
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(plan.getByRole('option', { name: /Contenus/ })).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Delete');
  await expect(announce).toHaveText('« Contenus » supprimé.');
  await expect(plan.getByRole('option')).toHaveText(['Carte du projet', 'Niveau 2 : Technique', 'Niveau 3 : Hébergement web']);
  await page.keyboard.press('Control+KeyZ');
  await expect(announce).toHaveText('Dernier changement annulé.');
  await expect(plan.getByRole('option')).toHaveCount(4);
  await page.keyboard.press('Alt+KeyN');
  await page.keyboard.type('À retirer');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Delete');
  await expect(announce).toHaveText('« À retirer » supprimé.');

  // Enregistrer : Ctrl + S fait la version 2.
  await expect(editor).toHaveAttribute('data-dirty', 'true');
  await page.keyboard.press('Control+KeyS');
  await expect(announce).toHaveText('Version 2 du schéma enregistrée.');
  await expect(editor).toHaveAttribute('data-dirty', 'false');
  await expect(page.getByTestId('diagram-version')).toContainText('version 2');
  // Relance 2 : un libellé saisi mais pas encore validé rend « Enregistrer » actif ; Échap l'abandonne et le rend inactif.
  const saveButton = page.getByTestId('diagram-save');
  await expect(saveButton).toBeDisabled();
  await page.getByLabel('Libellé', { exact: true }).fill('Saisie en cours');
  await expect(saveButton).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(saveButton).toBeDisabled();
  await expect(page.getByLabel('Libellé', { exact: true })).not.toHaveValue('Saisie en cours');
  await expect(plan.getByRole('option').filter({ hasText: 'Saisie en cours' })).toHaveCount(0);
  await expect(editor).toHaveAttribute('data-dirty', 'false');
  // --- Fin du parcours au clavier seul.

  const saved = await api<Reading>(page, 'documents.readDiagram', { documentId });
  expect(saved.version).toBe(2);
  expect(saved.content.nodes.map((n) => [n.label, n.parent ?? null])).toEqual([
    ['Carte du projet', null],
    ['Contenus', 'n1'],
    ['Technique', 'n1'],
    ['Hébergement web', 'n3'],
  ]);
  expect(saved.content.edges).toEqual([{ from: 'n4', to: 'n2' }]);
  expect(saved.outline).toBe(['- Carte du projet', '  - Contenus', '  - Technique', '    - Hébergement web', 'Liens entre les idées :', '  « Hébergement web » vers « Contenus »'].join('\n'));
  await shot(page, 'schemas-t2-carte');

  // Disposition automatique (dagre) : positions rangées, annulable ; la racine reste à gauche de ses branches.
  await page.getByTestId('diagram-layout').click();
  await expect(announce).toHaveText('Schéma disposé automatiquement, de gauche à droite.');
  const boxes = async (id: string) => (await canvas.locator(`[data-diagram-node="${id}"]`).boundingBox())!;
  await expect.poll(async () => (await boxes('n1')).x < (await boxes('n3')).x && (await boxes('n3')).x < (await boxes('n4')).x).toBe(true);
  await page.getByTestId('diagram-save').click();
  await expect(announce).toHaveText('Version 3 du schéma enregistrée.');

  // Export SVG : produit par le service depuis la version enregistrée.
  const svgPath = join(s.root, 'carte.svg');
  await saveDialogTo(app, svgPath);
  await exporterSchema(page, 'svg');
  await expect.poll(() => existsSync(svgPath)).toBe(true);
  const svg = readFileSync(svgPath, 'utf8');
  expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
  for (const label of ['Carte du projet', 'Contenus', 'Technique', 'Hébergement web']) expect(svg).toContain(`>${label}</tspan>`);
  expect(svg).not.toMatch(/<script|<foreignObject|href=|<image/i);
  // Tant que des changements ne sont pas enregistrés, l'export attend.
  await plan.focus();
  await page.keyboard.press('Alt+ArrowLeft');
  const bloque = await menuExporter(page);
  for (const f of ['svg', 'vsdx', 'pdf', 'png']) await expect(bloque.getByTestId(`diagram-export-${f}`)).toBeDisabled();
  await expect(bloque.getByText('Enregistrez d’abord : l’export part de la version enregistrée.')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+KeyZ');

  // Mention de la bibliothèque : un clic n'ouvre rien (ni fenêtre, ni requête, ni erreur).
  const windows = app.windows().length;
  await mention.click();
  await page.waitForTimeout(300); // attente voulue : vérification négative : le clic n'ouvre aucune fenêtre
  expect(app.windows().length).toBe(windows);

  // Fermer avec un changement en attente : question, puis retour à la liste ; rouvrir rend le schéma enregistré.
  await page.getByTestId('diagram-save').click();
  await expect(announce).toHaveText('Version 4 du schéma enregistrée.');
  await page.getByTestId('diagram-close').click();
  const row = page.locator('[data-diagram-row]');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('Carte du projet');
  await expect(row).toContainText('version 4');
  await row.click();
  await expect(page.getByTestId('diagram-plan').getByRole('option')).toHaveText(['Carte du projet', 'Niveau 2 : Contenus', 'Niveau 2 : Technique', 'Niveau 3 : Hébergement web']);
  await expect(page.getByTestId('diagram-canvas').locator('[data-diagram-node]')).toHaveCount(4);
  await expect(page.getByTestId('diagram-version')).toContainText('version 4');

  // Le schéma est un document du projet : il paraît dans l'onglet « Documents », avec ses quatre versions.
  const detail = await api<{ versions: { version: number; fileName: string }[] }>(page, 'documents.get', { documentId });
  expect(detail.versions.map((v) => v.version)).toEqual([1, 2, 3, 4]);
  expect(detail.versions.every((v) => v.fileName.endsWith('.posschema'))).toBe(true);

  // Depuis l'onglet « Documents », « Ouvrir dans Schémas » mène au même schéma.
  await page.getByTestId('diagram-close').click();
  await ongletProjet(page, 'Documents', { exact: true });
  await page.locator('.documents-row').filter({ hasText: 'Carte du projet' }).click();
  await page.getByTestId('document-open-diagram').click();
  await expect(page.getByTestId('diagram-editor')).toBeVisible();
  await expect(page.getByTestId('diagram-plan').getByRole('option')).toHaveCount(4);

  // Thème sombre : le canevas suit `data-theme`, les couleurs viennent des jetons.
  await page.evaluate(() => (globalThis as unknown as { document: { documentElement: { dataset: Record<string, string> } } }).document.documentElement.dataset.theme = 'dark');
  await expect(page.getByTestId('diagram-canvas')).toHaveAttribute('data-color-mode', 'dark');
  await expect(page.getByTestId('diagram-canvas').locator('.react-flow')).toHaveClass(/dark/);
  const ink = await page.getByTestId('diagram-canvas').locator('[data-diagram-node="n1"]').evaluate((el) => (globalThis as unknown as { getComputedStyle(e: unknown): { color: string } }).getComputedStyle(el).color);
  expect(ink).toBe('rgb(242, 244, 248)');
  await shot(page, 'schemas-t2-carte-sombre');
  await page.evaluate(() => (globalThis as unknown as { document: { documentElement: { dataset: Record<string, string> } } }).document.documentElement.dataset.theme = 'light');
  await expect(page.getByTestId('diagram-canvas')).toHaveAttribute('data-color-mode', 'light');

  // Relance 1 : un libellé en cours de saisie n'est jamais perdu. Alt + N, saisir, Alt + N, saisir, Ctrl + S — sans Entrée
  // entre les gestes : les deux libellés saisis sont dans la version enregistrée.
  await page.getByTestId('diagram-plan').focus();
  await expect(page.getByTestId('diagram-plan').getByRole('option', { name: 'Carte du projet' })).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Alt+KeyN');
  await expect(page.getByLabel('Libellé', { exact: true })).toBeFocused();
  await page.keyboard.type('Budget');
  await page.keyboard.press('Alt+KeyN');
  await expect(page.getByLabel('Libellé', { exact: true })).toBeFocused();
  await page.keyboard.type('Devis');
  await page.keyboard.press('Control+KeyS');
  await expect(announce).toHaveText('Version 5 du schéma enregistrée.');
  const typed = await api<Reading>(page, 'documents.readDiagram', { documentId });
  expect(typed.version).toBe(5);
  expect(typed.content.nodes.slice(4).map((n) => [n.id, n.label, n.parent ?? null])).toEqual([
    ['n5', 'Budget', 'n1'],
    ['n6', 'Devis', 'n5'],
  ]);
  await expect(page.getByTestId('diagram-plan').getByRole('option')).toHaveText(['Carte du projet', 'Niveau 2 : Contenus', 'Niveau 2 : Technique', 'Niveau 3 : Hébergement web', 'Niveau 2 : Budget', 'Niveau 3 : Devis']);

  // Relance 1 : le libellé d'un lien est un champ tenu par le modèle — Ctrl + Z le ramène à l'écran ; Ctrl + S pendant la
  // saisie l'enregistre.
  await page.getByTestId('diagram-plan').locator('[data-plan-node="n4"]').click();
  const linkLabel = page.getByLabel('Libellé du lien vers Contenus');
  await linkLabel.fill('Hébergeur');
  await page.keyboard.press('Tab');
  await expect(announce).toHaveText('Libellé du lien : « Hébergeur ».');
  await page.getByTestId('diagram-plan').focus();
  await page.keyboard.press('Control+KeyZ');
  await expect(announce).toHaveText('Dernier changement annulé.');
  await expect(linkLabel).toHaveValue('');
  await linkLabel.focus();
  await page.keyboard.type('Fournisseur');
  await page.keyboard.press('Control+KeyS');
  await expect(announce).toHaveText('Version 6 du schéma enregistrée.');
  expect((await api<Reading>(page, 'documents.readDiagram', { documentId })).content.edges).toEqual([{ from: 'n4', to: 'n2', label: 'Fournisseur' }]);

  // Relance 1 : « Disposer automatiquement » s'applique au modèle à jour. Un nœud ajouté pendant le chargement de la disposition
  // (chargée à la demande) n'est pas perdu.
  await page.evaluate(() => {
    const d = (globalThis as unknown as { document: { querySelector(s: string): { click(): void; dispatchEvent(e: unknown): void } } }).document;
    const K = (globalThis as unknown as { KeyboardEvent: new (t: string, i: object) => unknown }).KeyboardEvent;
    d.querySelector('[data-testid="diagram-layout"]').click();
    d.querySelector('[data-testid="diagram-plan"]').dispatchEvent(new K('keydown', { key: 'n', code: 'KeyN', altKey: true, bubbles: true }));
  });
  await expect(announce).toHaveText('Schéma disposé automatiquement, de gauche à droite.');
  await expect(page.getByTestId('diagram-plan').getByRole('option')).toHaveCount(7);
  await page.keyboard.press('Control+KeyS');
  await expect(announce).toHaveText('Version 7 du schéma enregistrée.');
  expect((await api<Reading>(page, 'documents.readDiagram', { documentId })).content.nodes).toHaveLength(7);

  // Aucune requête hors du poste, aucune violation de la politique de contenu, aucune erreur de console.
  const outside = seen.requests.filter((u) => !/^(app|data|blob|devtools|chrome-extension|about):/i.test(u));
  expect(outside).toEqual([]);
  expect(await seen.violations()).toEqual([]);
  expect(seen.errors).toEqual([]);
  await app.close();
});

test('produit construit : les morceaux qui portent React Flow et dagre n’évaluent aucun code, ne chargent rien ; politique de contenu inchangée ; avis de licence présents', async () => {
  const assets = join('dist', 'renderer', 'assets');
  const scripts = readdirSync(assets).filter((f) => /\.(js|mjs)$/.test(f));
  const carrying = scripts.filter((f) => /react-flow__|network-simplex/.test(readFileSync(join(assets, f), 'utf8')));
  // Le canevas et la disposition sont deux morceaux chargés à la demande, hors du morceau principal. TABLEAU-BLANC (TB-5,
  // passage CH-276) : le canevas du tableau blanc est un troisième morceau chargé à la demande (il réemploie celui des schémas).
  // Depuis D-630, dagre sert aussi au dessin des statuts d'une méthode : il a son propre morceau, commun aux deux dispositions.
  // Attentes anciennes : `['DiagramCanvas', 'layout']`, puis `'layout'` à la place de `'dagre.esm'`.
  // D-744 : le réseau des tâches du Planning les réemploie, dans deux morceaux chargés à la demande, sous la même règle.
  expect(carrying.map((f) => f.replace(/-[\w-]{8}\.js$/, '')).sort()).toEqual(['DiagramCanvas', 'PlanNetwork', 'dagre.esm', 'network-model', 'whiteboard-canvas']);
  for (const f of carrying) {
    const text = readFileSync(join(assets, f), 'utf8');
    expect(/\beval\(|new Function\(|WebAssembly|new Worker\(|new SharedWorker\(|importScripts|blob:|\bfetch\(|XMLHttpRequest|sendBeacon|new WebSocket|EventSource/.test(text), f).toBe(false);
  }
  const css = readdirSync(assets).filter((f) => /^DiagramCanvas.*\.css$/.test(f));
  expect(css).toHaveLength(1);
  expect(readFileSync(join(assets, css[0]!), 'utf8')).not.toMatch(/url\(|@font-face|@import|https?:/);
  // TABLEAU-BLANC (TB-5) : une feuille de plus, celle du canevas du tableau blanc, sous la même règle ; la feuille de la brique
  // reste dans celle du canevas des schémas (une seule copie).
  const whiteboardCss = readdirSync(assets).filter((f) => /^whiteboard-canvas.*\.css$/.test(f));
  expect(whiteboardCss).toHaveLength(1);
  expect(readFileSync(join(assets, whiteboardCss[0]!), 'utf8')).not.toMatch(/url\(|@font-face|@import|https?:/);
  // La politique de contenu de la fenêtre construite est celle d'avant le chantier.
  const html = readFileSync(join('dist', 'renderer', 'index.html'), 'utf8');
  expect(html).toContain("script-src 'self';");
  expect(html).not.toMatch(/unsafe-eval|wasm-unsafe-eval|script-src[^;]*blob:|worker-src/);
  // Avis de licence : React Flow, dagre et la famille d3 y sont, avec leur texte.
  const notices = readFileSync(join('dist', 'THIRD_PARTY_NOTICES.txt'), 'utf8');
  // `@dagrejs/graphlib` n'a pas d'entrée à lui : son code est déjà inclus dans le fichier de `@dagrejs/dagre` (même auteur, même texte MIT).
  // OPS-R02 : versions lues dans le verrou, jamais recopiées ici (montée corrective sans retouche) ; la licence reste exigée.
  const lockPkgs = (JSON.parse(readFileSync('package-lock.json', 'utf8')) as { packages: Record<string, { version: string }> }).packages;
  for (const [pkg, licence] of [['@xyflow/react', 'MIT'], ['@xyflow/system', 'MIT'], ['@dagrejs/dagre', 'MIT'], ['zustand', 'MIT'], ['use-sync-external-store', 'MIT'], ['classcat', 'MIT'], ['d3-zoom', 'ISC'], ['d3-ease', 'BSD-3-Clause']] as const) {
    const name = `${pkg}@${lockPkgs[`node_modules/${pkg}`]?.version} — ${licence}`;
    expect(notices, name).toContain(name);
  }
  expect(notices).toContain('webkid GmbH');
  expect(notices).toContain('Chris Pettitt');
  expect(notices).toContain('Mike Bostock');
});
