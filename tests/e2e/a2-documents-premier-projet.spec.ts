/**
 * A2-METHODES-DOCUMENT (UC-04, UC-14, UC-23, UC-24, UC-25, UC-27 ; D-59) — une personne seule, dans l'application assemblée :
 * le premier projet (méthode simple proposée par l'assistant « Nouveau projet ») a l'onglet « Documents », elle y ajoute un
 * fichier qu'elle a déjà et le voit dans la visionneuse de B1. Fichiers fabriqués par le dépôt (jamais un vrai fichier de
 * Microsoft Office) ; LibreOffice réel seulement s'il est présent.
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { makePng } from '../fixtures/visionneuse/image-builder';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { launch, sandbox, shot, type Sandbox } from './app';

/** Fenêtre « Ouvrir » du système remplacée (modèle : `stubOpenDialog` de `b1-visionneuse.spec.ts`). */
async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

async function firstProject(page: Page, s: Sandbox): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill('Espace seul');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace seul'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace seul');
  // « Nouveau projet » par l'assistant réel : la méthode simple est présélectionnée, on continue sans la changer.
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await expect(page.getByRole('radio', { name: /Méthode simple/ })).toBeChecked();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Premier projet');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Premier projet/ })).toBeVisible();
}

const viewer = (page: Page): Locator => page.locator('[data-viewer]');
const row = (page: Page, title: string): Locator => page.locator('.documents-row').filter({ hasText: title }).first();

function files(s: Sandbox) {
  const dir = join(s.root, 'fichiers');
  mkdirSync(dir, { recursive: true });
  const pdf = join(dir, 'Plan de projet.pdf');
  const png = join(dir, 'schema.png');
  writeFileSync(pdf, makePdf(3));
  writeFileSync(png, makePng(64, 32));
  return { dir, pdf, png };
}

test('premier projet : onglet « Documents », ajout d’un PDF et d’une image, « Voir », relance', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const f = files(s);
  let { app, page } = await launch(s);
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await firstProject(page, s);

  await page.getByRole('tab', { name: 'Documents', exact: true }).click();
  await expect(page.getByText('Aucun document pour l’instant').first()).toBeVisible();
  await shot(page, 'a2-01-onglet-vide');

  // PDF : fichier désigné par le champ ; le titre est proposé d'après le nom du fichier.
  await page.getByRole('button', { name: 'Ajouter un document…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Ajouter un document' });
  await expect(dialog.getByRole('button', { name: 'Ajouter', exact: true })).toBeDisabled();
  await expect(dialog.getByText('Le fichier est copié dans l’espace ; l’original n’est pas modifié.')).toBeVisible();
  await expect(dialog.getByLabel('Type de document')).toHaveCount(0);
  await dialog.getByLabel('Fichier').fill(f.pdf);
  await expect(dialog.getByLabel('Titre du document')).toHaveValue('Plan de projet');
  await shot(page, 'a2-02-fenetre-ajout');
  // Un double clic ne crée qu'un document.
  await dialog.getByRole('button', { name: 'Ajouter', exact: true }).dblclick();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.documents-row')).toHaveCount(1);
  await expect(row(page, 'Plan de projet')).toHaveAttribute('aria-current', 'true');

  // « Voir » affiche la première page du PDF dans la visionneuse de B1.
  await page.getByRole('button', { name: 'Voir la version 1 dans l’application' }).click();
  await expect(viewer(page).locator('[data-viewer-number]')).toHaveText('Page 1 sur 3', { timeout: 30_000 });
  const image = viewer(page).locator('[data-viewer-page-image]');
  await expect(image).toHaveAttribute('data-page', '1', { timeout: 30_000 });
  await shot(page, 'a2-03-visionneuse-pdf');
  await viewer(page).getByRole('button', { name: 'Fermer la visionneuse' }).click();

  // Image : fichier désigné par « Parcourir… » (fenêtre du système remplacée).
  await page.getByRole('button', { name: 'Ajouter un document…' }).click();
  await stubOpenDialog(app, f.png);
  await dialog.getByRole('button', { name: 'Parcourir…' }).click();
  await expect(dialog.getByLabel('Fichier')).toHaveValue(f.png);
  await expect(dialog.getByLabel('Titre du document')).toHaveValue('schema');
  await dialog.getByLabel('Titre du document').fill('Schéma du réseau');
  await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.documents-row')).toHaveCount(2);
  await page.getByRole('button', { name: 'Voir la version 1 dans l’application' }).click();
  await expect(viewer(page).locator('[data-viewer-image]')).toBeVisible({ timeout: 30_000 });
  await viewer(page).getByRole('button', { name: 'Fermer la visionneuse' }).click();

  // Garde d'écran : un programme est refusé dans la fenêtre.
  await page.getByRole('button', { name: 'Ajouter un document…' }).click();
  await dialog.getByLabel('Fichier').fill(join(f.dir, 'lance.bat'));
  await expect(dialog.getByText('Ce fichier est un programme : l’ouvrir le lancerait. Il ne peut pas être ajouté comme document.')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Ajouter', exact: true })).toBeDisabled();
  // Ancien format : la phrase de conversion apparaît.
  await dialog.getByLabel('Fichier').fill(join(f.dir, 'ancien.doc'));
  await expect(dialog.getByText('Ce fichier est dans un ancien format : il est converti avant d’être rangé, ce qui demande LibreOffice.')).toBeVisible();
  // Fichier absent : la phrase du service s'affiche, la fenêtre reste ouverte, la saisie est conservée, rien n'est créé.
  await dialog.getByLabel('Fichier').fill(join(f.dir, 'absent.pdf'));
  await dialog.getByLabel('Titre du document').fill('Absent');
  await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(dialog.getByLabel('Fichier')).toHaveValue(join(f.dir, 'absent.pdf'));
  await expect(dialog.getByLabel('Titre du document')).toHaveValue('Absent');
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(page.locator('.documents-row')).toHaveCount(2);

  // Après relance de l'application, les documents sont là et « Voir » marche encore.
  await app.close();
  ({ app, page } = await launch(s));
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Premier projet' }).first().click();
  await page.getByRole('tab', { name: 'Documents', exact: true }).click();
  await expect(page.locator('.documents-row')).toHaveCount(2);
  await row(page, 'Plan de projet').click();
  await page.getByRole('button', { name: 'Voir la version 1 dans l’application' }).click();
  await expect(viewer(page).locator('[data-viewer-number]')).toHaveText('Page 1 sur 3', { timeout: 30_000 });
  expect(problems).toEqual([]);
  await app.close();
});
