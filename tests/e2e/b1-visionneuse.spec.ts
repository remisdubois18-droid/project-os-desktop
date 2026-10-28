/**
 * B1-VISIONNEUSE-DOCUMENTS (UC-26, UC-27, UC-30 ; D-59) — visionneuse de l'onglet Documents dans l'application assemblée :
 * PDF (vignettes, saut direct, clavier), image (taille réelle), présentation, Word et Excel par LibreOffice **réel**
 * (se saute sans `soffice` : une preuve sautée n'en est pas une), sans LibreOffice, PDF abîmé, changement de version.
 * Fichiers fabriqués (`tests/fixtures/visionneuse/`) : jamais un vrai fichier de Microsoft Office (limite écrite).
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { DocumentDetail } from '../../src/core/contracts/api/documents';
import { noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { writeDeck } from '../fixtures/visionneuse/deck-builder';
import { makePng, QUADRANTS } from '../fixtures/visionneuse/image-builder';
import { makePdf, makeTruncatedPdf } from '../fixtures/visionneuse/pdf-builder';
import { launch, sandbox, shot, type Sandbox } from './app';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${m} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

function hasSoffice(): boolean {
  try {
    execFileSync('soffice', ['--version'], { stdio: 'ignore', timeout: 30_000 });
    return true;
  } catch {
    return false;
  }
}

async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

async function createWorkspace(page: Page, s: Sandbox): Promise<{ projectId: string }> {
  await page.getByLabel('Nom de l’espace').fill('Visionneuse');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Visionneuse'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await api(page, 'methods.importDefinition', { definition: noteMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Archives', code: 'ARC', methodKey: 'test.documents' });
  return { projectId: project.id };
}

async function importFiles(page: Page, projectId: string, files: Array<[string, string]>): Promise<Record<string, string>> {
  const ids: Record<string, string> = {};
  for (const [title, sourcePath] of files) {
    const d = await api<DocumentDetail>(page, 'documents.importFile', { projectId, typeKey: 'note', sourcePath, title });
    ids[title] = d.item.id;
  }
  return ids;
}

async function openDocumentsTab(page: Page): Promise<void> {
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Archives' }).first().click();
  await page.getByRole('tab', { name: 'Documents', exact: true }).click();
}

const row = (page: Page, title: string): Locator => page.locator('.documents-row').filter({ hasText: title }).first();
const documentArticle = (page: Page): Locator => page.locator('.documents-document').first();
const viewer = (page: Page): Locator => page.locator('[data-viewer]');
const voir = (page: Page, version = 1): Locator => documentArticle(page).locator(`tr[data-version="${version}"]`).getByRole('button', { name: `Voir la version ${version} dans l’application` });

// Le projet de types des essais n'a pas la bibliothèque DOM : formes minimales de ce que les fonctions évaluées dans la page touchent.
interface PageImage {
  naturalWidth: number;
  naturalHeight: number;
  clientWidth: number;
}
interface PageCanvas {
  width: number;
  height: number;
  getContext(kind: '2d'): { drawImage(i: PageImage, x: number, y: number): void; getImageData(x: number, y: number, w: number, h: number): { data: Uint8ClampedArray } };
}
interface PageGlobal {
  document: { createElement(tag: 'canvas'): PageCanvas };
}

/** Nombre de pixels sombres de l'image affichée (une page vide est blanche). */
async function darkPixels(img: Locator): Promise<number> {
  return img.evaluate((el) => {
    const i = el as unknown as PageImage;
    const c = (globalThis as unknown as PageGlobal).document.createElement('canvas');
    c.width = i.naturalWidth;
    c.height = i.naturalHeight;
    const g = c.getContext('2d')!;
    g.drawImage(i, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let k = 0; k < d.length; k += 4) if (d[k]! < 110 && d[k + 1]! < 110 && d[k + 2]! < 110) n += 1;
    return n;
  });
}

/** Pixel (x, y) de l'image affichée, en coordonnées naturelles. */
async function pixelAt(img: Locator, x: number, y: number): Promise<number[]> {
  return img.evaluate(
    (el, [px, py]) => {
      const i = el as unknown as PageImage;
      const c = (globalThis as unknown as PageGlobal).document.createElement('canvas');
      c.width = i.naturalWidth;
      c.height = i.naturalHeight;
      const g = c.getContext('2d')!;
      g.drawImage(i, 0, 0);
      return [...g.getImageData(px!, py!, 1, 1).data];
    },
    [x, y] as const,
  );
}

/** Capture avec le panneau en haut de la fenêtre (la page du document est longue). */
async function shotViewer(page: Page, name: string): Promise<void> {
  await viewer(page).evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await page.waitForTimeout(300);
  await shot(page, name, { hideNotifications: true });
}

function fixtures(s: Sandbox) {
  const dir = join(s.root, 'fichiers');
  mkdirSync(dir, { recursive: true });
  const pdf = join(dir, 'rapport.pdf');
  const png = join(dir, 'schema.png');
  const deck = join(dir, 'comite.pptx');
  writeFileSync(pdf, makePdf(6));
  writeFileSync(png, makePng(64, 32));
  writeDeck(deck, 6);
  return { dir, pdf, png, deck, docx: join(CORPUS_DIR, 'texte', 'note.docx'), xlsx: join(CORPUS_DIR, 'tableur', 'note.xlsx') };
}

test('PDF et PNG entrés par l’assistant « Importer des documents… » : vignettes, saut direct, clavier, taille réelle', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const f = fixtures(s);
  const { app, page } = await launch(s);
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  const { projectId } = await createWorkspace(page, s);
  void projectId;
  // Le chemin complet (constat 8) : l'assistant de l'onglet Imports, un dossier contenant un PDF et un PNG.
  const only = join(s.root, 'a-importer');
  mkdirSync(only);
  copyFileSync(f.pdf, join(only, 'rapport.pdf'));
  copyFileSync(f.png, join(only, 'schema.png'));
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Archives' }).first().click();
  await page.getByRole('tab', { name: 'Imports', exact: true }).click();
  await page.getByRole('button', { name: 'Importer des documents…' }).click();
  await stubOpenDialog(app, only);
  await page.getByRole('button', { name: 'Parcourir…' }).click();
  await expect(page.getByLabel('Importer rapport.pdf')).toBeChecked();
  await expect(page.getByLabel('Importer schema.png')).toBeChecked();
  await page.getByRole('button', { name: 'Importer 2 documents' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'importés' })).toHaveText('2 documents importés, 0 ignoré, 0 en erreur.');
  await page.getByRole('button', { name: 'Voir les documents' }).click();

  // PDF.
  await row(page, 'rapport').click();
  await voir(page).click();
  await expect(viewer(page)).toBeVisible();
  await expect(viewer(page).getByRole('heading', { level: 3 })).toContainText('Visionneuse — rapport, version 1');
  await expect(viewer(page).locator('[data-viewer-number]')).toHaveText('Page 1 sur 6', { timeout: 30_000 });
  const image = viewer(page).locator('[data-viewer-page-image]');
  await expect(image).toHaveAttribute('data-page', '1', { timeout: 30_000 });
  expect(await darkPixels(image)).toBeGreaterThan(2000);
  await expect(viewer(page).getByRole('navigation', { name: 'Vignettes' }).getByRole('button')).toHaveCount(6);
  await expect(viewer(page).getByRole('button', { name: 'Page 1', exact: true })).toHaveAttribute('aria-current', 'true');
  await expect(viewer(page).locator('[data-thumb="1"] img')).toBeVisible({ timeout: 30_000 });
  await shotViewer(page, 'b1-pdf-vignettes');

  await viewer(page).getByRole('button', { name: 'Page suivante' }).click();
  await expect(viewer(page).locator('[data-viewer-number]')).toHaveText('Page 2 sur 6');
  await viewer(page).getByRole('button', { name: 'Page 4', exact: true }).click();
  await expect(viewer(page).locator('[data-viewer-number]')).toHaveText('Page 4 sur 6');
  await expect(viewer(page).getByRole('button', { name: 'Page 4', exact: true })).toHaveAttribute('aria-current', 'true');
  await expect(image).toHaveAttribute('data-page', '4', { timeout: 30_000 });
  const goto = viewer(page).getByLabel('Aller à la page');
  await goto.fill('6');
  await goto.press('Enter');
  await expect(viewer(page).locator('[data-viewer-number]')).toHaveText('Page 6 sur 6');
  await expect(viewer(page).getByRole('button', { name: 'Page suivante' })).toBeDisabled();
  await goto.fill('99');
  await goto.press('Enter');
  await expect(viewer(page).locator('[data-viewer-number]')).toHaveText('Page 6 sur 6');
  await goto.fill('0');
  await goto.press('Enter');
  await expect(viewer(page).locator('[data-viewer-number]')).toHaveText('Page 1 sur 6');
  // Clavier, quand le panneau a le focus.
  await viewer(page).locator('[data-viewer-pages]').focus();
  await page.keyboard.press('ArrowRight');
  await expect(viewer(page).locator('[data-viewer-number]')).toHaveText('Page 2 sur 6');
  await page.keyboard.press('PageDown');
  await expect(viewer(page).locator('[data-viewer-number]')).toHaveText('Page 3 sur 6');
  await page.keyboard.press('End');
  await expect(viewer(page).locator('[data-viewer-number]')).toHaveText('Page 6 sur 6');
  await page.keyboard.press('ArrowLeft');
  await expect(viewer(page).locator('[data-viewer-number]')).toHaveText('Page 5 sur 6');
  await page.keyboard.press('Home');
  await expect(viewer(page).locator('[data-viewer-number]')).toHaveText('Page 1 sur 6');
  await viewer(page).getByRole('button', { name: 'Fermer la visionneuse' }).click();
  await expect(viewer(page)).toHaveCount(0);

  // PNG : largeur naturelle, quadrants, taille réelle puis ajustée.
  await page.locator('.documents-row').filter({ hasText: 'schema' }).first().click();
  await voir(page).click();
  const img = viewer(page).locator('[data-viewer-image]');
  await expect(img).toBeVisible({ timeout: 30_000 });
  await expect(img).toHaveAttribute('alt', 'schema');
  expect(await img.evaluate((el) => (el as unknown as PageImage).naturalWidth)).toBe(64);
  expect(await pixelAt(img, 16, 8)).toEqual([...QUADRANTS.topLeft, 255]);
  expect(await pixelAt(img, 48, 8)).toEqual([...QUADRANTS.topRight, 255]);
  expect(await pixelAt(img, 16, 24)).toEqual([...QUADRANTS.bottomLeft, 255]);
  expect(await pixelAt(img, 48, 24)).toEqual([...QUADRANTS.bottomRight, 255]);
  await expect(img).toHaveAttribute('data-fit', 'true');
  await viewer(page).getByRole('button', { name: 'Taille réelle' }).click();
  await expect(img).toHaveAttribute('data-fit', 'false');
  expect(await img.evaluate((el) => (el as unknown as PageImage).clientWidth)).toBe(64);
  await viewer(page).getByRole('button', { name: 'Ajuster à la fenêtre' }).click();
  await expect(img).toHaveAttribute('data-fit', 'true');
  await shotViewer(page, 'b1-image');
  expect(problems).toEqual([]);
  await app.close();
});

test('présentation, Word et Excel par LibreOffice réel : diapositives, vignettes, notes, pages non blanches', async () => {
  test.skip(!hasSoffice(), 'LibreOffice (soffice) absent : pas de conversion réelle.');
  test.setTimeout(300_000);
  const s = sandbox();
  const f = fixtures(s);
  const { app, page } = await launch(s);
  const { projectId } = await createWorkspace(page, s);
  await importFiles(page, projectId, [['comite', f.deck], ['courrier', f.docx], ['budget', f.xlsx]]);
  await openDocumentsTab(page);

  await row(page, 'comite').click();
  await voir(page).click();
  await expect(viewer(page).getByText('Préparation de l’aperçu…')).toBeVisible();
  await expect(viewer(page).getByText('La première fois, cela peut prendre quelques secondes.')).toBeVisible();
  await expect(viewer(page).locator('[data-viewer-number]')).toHaveText('Diapositive 1 sur 6', { timeout: 90_000 });
  const slide = viewer(page).locator('[data-viewer-page-image]');
  await expect(slide).toHaveAttribute('data-page', '1', { timeout: 30_000 });
  expect(await darkPixels(slide)).toBeGreaterThan(300);
  await expect(viewer(page).locator('[data-viewer-notes]')).toContainText('Référence {{reference}}');
  await expect(viewer(page).getByRole('button', { name: 'Diapositive 5', exact: true })).toBeVisible();
  await viewer(page).getByRole('button', { name: 'Diapositive 5', exact: true }).click();
  await expect(viewer(page).locator('[data-viewer-number]')).toHaveText('Diapositive 5 sur 6');
  await expect(slide).toHaveAttribute('data-page', '5', { timeout: 30_000 });
  await expect(viewer(page).locator('[data-viewer-notes]')).toContainText('Aucune note pour cette diapositive.');
  await viewer(page).getByLabel('Aller à la diapositive').fill('2');
  await viewer(page).getByLabel('Aller à la diapositive').press('Enter');
  await expect(viewer(page).locator('[data-viewer-number]')).toHaveText('Diapositive 2 sur 6');
  await viewer(page).getByRole('button', { name: 'Diapositive suivante' }).click();
  await expect(viewer(page).locator('[data-viewer-number]')).toHaveText('Diapositive 3 sur 6');
  await viewer(page).getByRole('button', { name: 'Diapositive 1', exact: true }).click();
  await expect(slide).toHaveAttribute('data-page', '1', { timeout: 30_000 });
  await shotViewer(page, 'b1-presentation-notes');

  for (const [title, shotName] of [['courrier', 'b1-word'], ['budget', 'b1-excel']] as const) {
    await row(page, title).click();
    await expect(viewer(page)).toHaveCount(0); // changer de document ferme proprement la visionneuse
    await voir(page).click();
    await expect(viewer(page).locator('[data-viewer-number]')).toHaveText(/^Page 1 sur \d+$/, { timeout: 90_000 });
    const pageImage = viewer(page).locator('[data-viewer-page-image]');
    await expect(pageImage).toHaveAttribute('data-page', '1', { timeout: 30_000 });
    expect(await darkPixels(pageImage)).toBeGreaterThan(300);
    await expect(viewer(page).locator('[data-viewer-notes]')).toHaveCount(0);
    await shotViewer(page, shotName);
  }
  await app.close();
});

test('sans LibreOffice : présentation, Word et Excel disent quoi faire ; le PDF et l’image s’affichent quand même', async () => {
  test.setTimeout(180_000);
  const saved = process.env['PROJECT_OS_CONVERTER'];
  process.env['PROJECT_OS_CONVERTER'] = 'none';
  const s = sandbox();
  const f = fixtures(s);
  try {
    const { app, page } = await launch(s);
    const { projectId } = await createWorkspace(page, s);
    await importFiles(page, projectId, [['comite', f.deck], ['courrier', f.docx], ['budget', f.xlsx], ['rapport', f.pdf], ['schema', f.png]]);
    await openDocumentsTab(page);
    for (const title of ['comite', 'courrier', 'budget']) {
      await row(page, title).click();
      await voir(page).click();
      const error = viewer(page).locator('[data-viewer-error]');
      await expect(error).toBeVisible({ timeout: 30_000 });
      await expect(error).toContainText('Pour voir ce fichier dans l’application, installez LibreOffice (gratuit).');
      await expect(error.getByRole('button', { name: 'Ouvrir dans l’éditeur du poste' })).toBeVisible();
      await expect(viewer(page).locator('[data-viewer-pages]')).toHaveCount(0);
      await viewer(page).getByRole('button', { name: 'Fermer la visionneuse' }).click();
    }
    await row(page, 'rapport').click();
    await voir(page).click();
    await expect(viewer(page).locator('[data-viewer-number]')).toHaveText('Page 1 sur 6', { timeout: 30_000 });
    await row(page, 'schema').click();
    await voir(page).click();
    await expect(viewer(page).locator('[data-viewer-image]')).toBeVisible({ timeout: 30_000 });
    await app.close();
  } finally {
    if (saved === undefined) delete process.env['PROJECT_OS_CONVERTER'];
    else process.env['PROJECT_OS_CONVERTER'] = saved;
  }
});

test('PDF abîmé, versions et copie de travail : message clair, aucune page de l’ancienne version, version altérée sans « Voir »', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const f = fixtures(s);
  const { app, page } = await launch(s);
  const { projectId } = await createWorkspace(page, s);
  const broken = join(f.dir, 'abime.pdf');
  writeFileSync(broken, makeTruncatedPdf(3));
  const copie = join(f.dir, 'copie.pdf');
  const altere = join(f.dir, 'altere.pdf');
  writeFileSync(copie, makePdf(2));
  writeFileSync(altere, makePdf(2));
  const ids = await importFiles(page, projectId, [['abime', broken], ['rapport', f.pdf], ['copie', copie], ['altere', altere]]);
  await openDocumentsTab(page);

  await row(page, 'abime').click();
  await voir(page).click();
  const error = viewer(page).locator('[data-viewer-error]');
  await expect(error).toBeVisible({ timeout: 30_000 });
  await expect(error).toContainText('Ce fichier n’a pas pu être lu : il est abîmé ou n’est pas du format annoncé.');
  await expect(error).not.toContainText('Aperçu du texte'); // un PDF n’a pas de texte à lire : pas de renvoi vers l’aperçu du texte
  await expect(error.getByRole('button', { name: 'Ouvrir dans l’éditeur du poste' })).toBeVisible();
  await shotViewer(page, 'b1-pdf-abime');
  await viewer(page).getByRole('button', { name: 'Fermer la visionneuse' }).click();

  // Deux versions : la visionneuse montre celle qu’on demande ; aucun résidu d’une version à l’autre.
  await api(page, 'documents.importVersion', { documentId: ids['rapport'], sourcePath: (() => { const p = join(f.dir, 'rapport2.pdf'); writeFileSync(p, makePdf(3)); return p; })() });
  await page.locator('.documents-row').filter({ hasText: 'rapport' }).first().click();
  await voir(page, 1).click();
  await expect(viewer(page).locator('[data-viewer-number]')).toHaveText('Page 1 sur 6', { timeout: 30_000 });
  await expect(viewer(page).getByRole('heading', { level: 3 })).toContainText('version 1');
  await voir(page, 2).click();
  await expect(viewer(page).getByRole('heading', { level: 3 })).toContainText('version 2');
  await expect(viewer(page).locator('[data-viewer-number]')).toHaveText('Page 1 sur 3', { timeout: 30_000 });
  await expect(viewer(page).getByRole('button', { name: 'Page 6', exact: true })).toHaveCount(0);
  // Changer de document ferme la visionneuse (aucune page de l’ancien ne reste).
  await row(page, 'abime').click();
  await expect(viewer(page)).toHaveCount(0);
  await row(page, 'rapport').click();
  await expect(viewer(page)).toHaveCount(0);

  // Copie de travail modifiée hors de l’application : la visionneuse montre la version enregistrée et le dit.
  const detail = await api<DocumentDetail>(page, 'documents.get', { documentId: ids['copie'] });
  const working = await api<{ path: string }>(page, 'documents.pathToOpen', { documentId: ids['copie'] });
  chmodSync(working.path, 0o644);
  writeFileSync(working.path, makePdf(5));
  expect(detail.versions).toHaveLength(1);
  await row(page, 'abime').click();
  await row(page, 'copie').click();
  await expect(documentArticle(page)).toContainText('modifié hors de l’application');
  await voir(page).click();
  await expect(viewer(page).locator('[data-viewer-saved-note]')).toContainText('Vous voyez la version 1 enregistrée');
  await expect(viewer(page).locator('[data-viewer-number]')).toHaveText('Page 1 sur 2', { timeout: 30_000 });
  await viewer(page).getByRole('button', { name: 'Fermer la visionneuse' }).click();

  // Version altérée sur le disque : badge « fichier altéré », « Voir » inactif (et « Voir dans l’application » absent).
  const altered = await api<DocumentDetail>(page, 'documents.get', { documentId: ids['altere'] });
  const abs = join(s.workspaces, 'Visionneuse', ...altered.versions[0]!.relativePath.split('/'));
  chmodSync(abs, 0o644);
  writeFileSync(abs, makePdf(4));
  await row(page, 'abime').click();
  await row(page, 'altere').click();
  await expect(documentArticle(page).locator('tr[data-version="1"]')).toContainText('fichier altéré');
  await expect(voir(page)).toBeDisabled();
  await expect(documentArticle(page).getByRole('button', { name: 'Voir dans l’application' })).toHaveCount(0);
  await shot(page, 'b1-version-alteree');
  await app.close();
});
