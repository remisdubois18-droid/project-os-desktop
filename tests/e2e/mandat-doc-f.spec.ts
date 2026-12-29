/**
 * D-288, tranche Doc-F (S14-b, L2.3-m, T-DOCX partie fictive) — parcours d'écran du chef de projet sur l'application construite
 * (fichiers fabriqués, données fictives) :
 * 1. Claire ajoute un `.doc` reçu (écrit par LibreOffice, converti à l'import, D-305) : la ligne de la version 1 dit « Fichier
 *    d'origine gardé : « cadrage.doc » » ; « Exporter l'original (.doc)… » écrit le fichier d'origine à l'octet.
 * 2. Elle importe une version 2 (`.doc` dont seul l'en-tête change) par « Importer une version… » ; « Ce qui a changé depuis la
 *    version 1 » montre « En-têtes et pieds de page : modifiée » et le texte, les styles, les médias… « identique », sans contenu.
 * 3. Panne (paquet hostile) : un DOCX dont la version 2 se décompresse démesurément : le relevé dit « Relevé impossible… »
 *    aussitôt, sans geler la fenêtre ; le document reste intact.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { writeWordLikeDocx } from '../fixtures/documents/docx-builder';
import { noteMethod, NOTE_METHOD_KEY } from '../fixtures/documents/method';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { exigerLibreOffice } from '../helpers/exigence-composants.mjs';
import { pathToFileURL } from 'node:url';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { versionLue } from './helpers/magasin';
import { gesteDocument, gesteVersion, menuVersion } from './helpers/documents';
import { ajouterDocument } from './helpers/documents';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${r.error.code} : ${r.error.message}`);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}

async function stubSaveDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, path);
}

const sha = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
type Detail = { item: { id: string; ref: string }; versions: { id: string; version: number; absolutePath: string; sha256: string }[] };

async function addDocument(page: Page, projectId: string, path: string, title: string): Promise<Detail> {
  await ajouterDocument(page, 'Ajouter un document…');
  const dialog = page.getByRole('dialog', { name: 'Ajouter un document' });
  await dialog.getByLabel('Fichier').fill(path);
  await dialog.getByLabel('Titre du document').fill(title);
  await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(dialog).toBeHidden({ timeout: 120_000 });
  const list = await api<{ item: { id: string; title: string } }[]>(page, 'documents.list', { projectId });
  const found = list.find((d) => d.item.title === title)!;
  return api<Detail>(page, 'documents.get', { documentId: found.item.id });
}

async function importVersion(page: Page, docView: ReturnType<Page['locator']>, path: string): Promise<void> {
  await gesteDocument(docView, 'Importer une version…');
  const dialog = page.getByRole('dialog', { name: 'Importer une nouvelle version' });
  await dialog.getByLabel('Fichier').fill(path);
  await dialog.getByRole('button', { name: 'Importer', exact: true }).click();
  await expect(dialog).toBeHidden({ timeout: 120_000 });
}

/** `.doc` réel écrit par LibreOffice depuis un DOCX « façon Word » (D-305 : LibreOffice pour les fichiers reçus). */
function realDoc(root: string, name: string, o: Parameters<typeof writeWordLikeDocx>[1] = {}): string {
  const work = mkdtempSync(join(root, 'lo-'));
  const docx = writeWordLikeDocx(join(work, `${name}.docx`), o);
  const out = spawnSync('soffice', ['--headless', `-env:UserInstallation=${pathToFileURL(join(work, 'profil')).href}`, '--convert-to', 'doc', '--outdir', work, docx], { encoding: 'utf8', timeout: 120_000 });
  const doc = join(work, `${name}.doc`);
  if (!existsSync(doc)) throw new Error(`LibreOffice n'a pas produit ${doc} : ${out.stderr}`);
  const dir = mkdtempSync(join(root, 'recu-'));
  copyFileSync(doc, join(dir, `${name}.doc`));
  return join(dir, `${name}.doc`);
}

/**
 * LibreOffice du poste (`soffice` du PATH) : il fabrique les `.doc` de l'essai et le produit l'emploie pour les convertir (D-305).
 * Absent, le parcours est **sauté avec son motif** (jamais un faux vert) ; exigé par la seconde passe de la recette Windows
 * (PROJECT_OS_REQUIRE_LIBREOFFICE=1) : il échoue alors au lieu de s'ignorer (`tests/helpers/exigence-composants.mts`).
 */
function hasSoffice(): boolean {
  let present = true;
  try {
    execFileSync('soffice', ['--version'], { stdio: 'ignore', timeout: 120_000 });
  } catch {
    present = false;
  }
  return annoterLibreOffice(exigerLibreOffice(present, 'soffice --version en échec ou introuvable dans le PATH'));
}

/** LibreOffice trouvé pendant un parcours : annotation « libreoffice » relue par la seconde passe de la recette Windows. */
function annoterLibreOffice(present: boolean): boolean {
  if (present) test.info().annotations.push({ type: 'libreoffice', description: 'LibreOffice trouvé par hasSoffice()' });
  return present;
}

test('original d’un .doc gardé et exporté à l’octet ; relevé partie par partie sur la ligne de version ; paquet hostile refusé', async () => {
  test.setTimeout(400_000);
  test.skip(!hasSoffice(), 'LibreOffice (soffice) absent de ce poste : les .doc de l’essai ne peuvent être ni fabriqués ni convertis. Parcours non joué.');
  const s = sandbox();
  const dir = join(s.root, 'recus');
  mkdirSync(dir, { recursive: true });
  const doc1 = realDoc(dir, 'cadrage');
  const doc2 = realDoc(dir, 'cadrage', { header: 'Portail agents — relu par Marie Martin' });
  const plain = writeWordLikeDocx(join(dir, 'planning.docx'));
  const bombDir = mkdtempSync(join(dir, 'bombe-'));
  const bomb = writeWordLikeDocx(join(bombDir, 'planning.docx'), { extra: { 'word/media/remplissage.bin': '\u0000'.repeat(70 * 1024 * 1024) } });
  const { app, page } = await launch(s);
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await page.getByLabel('Nom de l’Espace de travail').fill('Portail');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Portail'));
  await page.getByLabel('Votre nom').fill('Claire');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Portail');
  await api(page, 'methods.importDefinition', { definition: noteMethod() });
  const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Portail agents', code: 'POR', methodKey: NOTE_METHOD_KEY })).id;
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  await rubrique(nav, 'Projets');
  await ouvrirProjet(page, 'Portail agents');
  await ongletProjet(page, 'Documents', { exact: true });

  // 1. `.doc` reçu ajouté : converti, original gardé et montré sur la ligne de la version 1 ; export à l'octet.
  const d = await addDocument(page, projectId, doc1, 'Note de cadrage');
  await page.locator(`.documents-row[data-item-ref="${d.item.ref}"]`).click();
  const docView = page.locator(`.documents-document[data-document-ref="${d.item.ref}"]`);
  const row1 = docView.locator('tr[data-version="1"]');
  await expect(row1.getByTestId('version-original')).toHaveText(/^Fichier d’origine gardé\s: «\scadrage\.doc\s» \(/);
  await expect(row1).toContainText('Converti depuis « cadrage.doc »');
  // Première version : pas de relevé (rien à comparer).
  await expect((await menuVersion(docView, 1)).getByTestId('document-export-original')).toBeVisible();
  await expect(page.getByTestId('version-changes-open')).toHaveCount(0);
  const exported = join(s.root, 'sortie', 'cadrage original.doc');
  mkdirSync(join(s.root, 'sortie'), { recursive: true });
  await stubSaveDialog(app, exported);
  await (await menuVersion(docView, 1)).getByTestId('document-export-original').click();
  await expect(page.getByText(/Fichier d’origine «\scadrage\.doc\s» de la version 1 exporté à l’identique/)).toBeVisible({ timeout: 30_000 });
  expect(sha(exported)).toBe(sha(doc1));
  await row1.scrollIntoViewIfNeeded();
  await shot(page, 'doc-f-01-original-garde');

  // 2. Version 2 importée (en-tête changé) : relevé partie par partie, aucun contenu montré.
  await importVersion(page, docView, doc2);
  const row2 = docView.locator('tr[data-version="2"]');
  await expect(row2.getByTestId('version-original')).toContainText('cadrage.doc');
  await gesteVersion(docView, 2, 'Ce qui a changé depuis la version 1');
  const modal = page.getByRole('dialog', { name: 'Version 2 : ce qui a changé depuis la version 1' });
  const table = modal.getByTestId('version-changes-table');
  await expect(table.locator('tr[data-category="headersFooters"]')).toHaveAttribute('data-status', 'modified');
  await expect(table.locator('tr[data-category="headersFooters"]')).toContainText('En-têtes et pieds de page');
  await expect(table.locator('tr[data-category="headersFooters"]')).toContainText('modifiée');
  // LibreOffice écrit un en-tête ; Word en écrit trois (pages paires, courant, première page).
  await expect(table.locator('tr[data-category="headersFooters"]')).toContainText(/word\/header\d+\.xml\s: modifiée/);
  for (const c of ['text', 'styles', 'comments', 'media']) await expect(table.locator(`tr[data-category="${c}"]`)).toHaveAttribute('data-status', 'identical');
  await expect(modal.getByTestId('version-changes-original')).toContainText('« cadrage.doc »');
  await expect(modal).not.toContainText('Marie Martin');
  await shot(page, 'doc-f-02-releve');
  await modal.getByRole('button', { name: 'Fermer' }).last().click();
  await expect(modal).toBeHidden();

  // 3. Panne : version au paquet hostile, refus nommé sans attendre ; la fenêtre répond toujours.
  const p = await addDocument(page, projectId, plain, 'Planning');
  await page.locator(`.documents-row[data-item-ref="${p.item.ref}"]`).click();
  const pView = page.locator(`.documents-document[data-document-ref="${p.item.ref}"]`);
  await importVersion(page, pView, bomb);
  const before = await api<Detail>(page, 'documents.get', { documentId: p.item.id });
  await gesteVersion(pView, 2, 'Ce qui a changé depuis la version 1');
  const bad = page.getByRole('dialog', { name: 'Version 2 : ce qui a changé depuis la version 1' });
  await expect(bad.getByTestId('version-changes-reason')).toContainText('Relevé impossible : version 2 : son contenu décompressé dépasse 64 Mio', { timeout: 5_000 });
  await expect(bad.getByTestId('version-changes-table')).toHaveCount(0);
  await shot(page, 'doc-f-03-panne');
  await bad.getByRole('button', { name: 'Fermer' }).last().click();
  const after = await api<Detail>(page, 'documents.get', { documentId: p.item.id });
  expect(after.versions.map((v) => v.sha256)).toEqual(before.versions.map((v) => v.sha256));
  expect(sha(await versionLue(page, after.versions[1]!))).toBe(after.versions[1]!.sha256);
  expect(problems).toEqual([]);
  await app.close();
});
