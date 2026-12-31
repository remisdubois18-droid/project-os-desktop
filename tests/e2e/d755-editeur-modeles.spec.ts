/**
 * D-755 et D-756 — l'éditeur à trois zones, dans l'application assemblée : blocs et données glissés dans Word, Excel et PowerPoint, réglages
 * à droite, puis le modèle Word rouvert tel quel et un vrai fichier produit dans un projet.
 */
import { expect, test, type Page } from '@playwright/test';
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readZipPart } from '../fixtures/formats/odf-builder';
import { makePng } from '../fixtures/visionneuse/image-builder';
import { launch, sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { rubrique } from './helpers/espaces';
import { ok } from './helpers/fin-b2-api';
import { cocher } from './helpers/cocher';

const fichiers = (dossier: string, fin: string): string[] => readdirSync(dossier, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? fichiers(join(dossier, e.name), fin) : e.name.endsWith(fin) ? [join(dossier, e.name)] : []));
const dernier = (dossier: string, fin: string) => fichiers(dossier, fin).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0]!;

async function creer(page: Page, carte: string, nom: string, depart: RegExp) {
  await rubrique(page, 'Modèles');
  await page.locator(`main [data-create="${carte}"]`).click();
  const fenetre = page.getByRole('dialog', { name: /^Créer un modèle/ });
  await fenetre.getByLabel(/^Nom du modèle/).fill(nom);
  await fenetre.getByRole('radio', { name: depart }).check();
  await expect(fenetre.getByLabel('Type de document')).not.toHaveValue('');
  await fenetre.getByRole('button', { name: 'Créer et écrire' }).click();
  await expect(page.getByTestId('template-editor').getByRole('heading', { name: nom, level: 1 })).toBeVisible();
}

test('composer à la souris un modèle Word, Excel et PowerPoint', async () => {
  test.setTimeout(150_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1500, height: 950 });
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace éditeur');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace editeur'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace éditeur');
  const projet = await ok<{ id: string }>(page, 'projects.create', { name: 'Accueil des nouveaux', code: 'ACC', methodKey: 'builtin.simple' });
  const image = join(s.root, 'plan.png');
  writeFileSync(image, makePng(400, 200));
  const blocs = page.getByTestId('template-palette');
  const donnee = page.getByTestId('template-data').getByRole('button', { name: 'Placer : Projet — Nom' });
  const enregistre = async () => {
    await page.keyboard.press('Control+s');
    await expect(page.locator('.template-editor-head')).toContainText('Tout est enregistré');
  };

  // Word : la page, son papier et sa couleur.
  await creer(page, 'docx', 'Fiche maison', /^Page vide/);
  const papier = page.getByTestId('template-page-settings');
  await papier.getByRole('button', { name: 'Paysage' }).click();
  await papier.getByLabel('Marges').selectOption({ label: 'Étroites' });
  await cocher(page.getByTestId('template-look-settings').getByRole('radio', { name: 'Vert' }));
  await page.locator('.page-input p').last().click();
  await page.keyboard.type('Premier paragraphe');
  // Un tableau et une donnée se glissent dans la page.
  await blocs.getByRole('button', { name: 'Tableau' }).dragTo(page.locator('.page-input p').last());
  await page.keyboard.type('Critère');
  const tableau = page.getByTestId('template-table-settings');
  // Par son étiquette : le clic attend que le panneau, qui vient de paraître, soit en place.
  await tableau.locator('label', { has: page.getByRole('radio', { name: 'Violet' }) }).click();
  await expect(tableau.getByRole('radio', { name: 'Violet' })).toBeChecked();
  await tableau.getByLabel('Largeur de la colonne 1').fill('60');
  await page.keyboard.press('Enter');
  await donnee.dragTo(page.locator('.page-input p', { hasText: 'Premier paragraphe' }).last());
  await expect(page.locator('.page-input')).toContainText('‹Projet — Nom›');
  // Une image : sa largeur, puis le texte autour.
  await page.locator('.page-input p').last().click();
  const [choix] = await Promise.all([page.waitForEvent('filechooser'), blocs.getByRole('button', { name: 'Image' }).click()]);
  await choix.setFiles(image);
  await page.locator('.page-input img').click();
  const reglages = page.getByTestId('template-image-settings');
  await reglages.getByLabel('Largeur').fill('5');
  await page.keyboard.press('Enter');
  await expect(reglages.getByLabel('Largeur')).toHaveValue('5');
  // Deux réglages faits sans attendre que l'écran se redessine : le second garde le premier.
  await page.evaluate(`(() => {
    const zone = document.querySelector('[data-testid="template-image-settings"]');
    const ecrire = (champ, valeur) => {
      champ.focus();
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(champ, valeur);
      champ.dispatchEvent(new Event('input', { bubbles: true }));
    };
    ecrire(zone.querySelector('input[type="number"]'), '6');
    ecrire(zone.querySelector('#template-image-alt'), 'Plan');
  })()`);
  await expect(reglages.getByLabel('Largeur')).toHaveValue('6');
  await reglages.getByLabel('Description').fill('Plan du hall');
  await reglages.getByRole('button', { name: 'Oui' }).click();
  // Deux lignes dans l'en-tête.
  await page.getByTestId('template-header-add').click();
  await page.getByTestId('template-header').getByLabel('En-tête, à gauche').fill('Service Projets\nDocument interne');
  await shot(page, 'd755-word');
  await lisibleClairEtSombre(page, 'Modèle Word');
  await enregistre();

  // Fermé puis rouvert : rien n'a bougé.
  await page.getByTestId('template-finish').click();
  await page.locator('button[data-template="Fiche maison"]').click();
  await page.getByTestId('template-write').click();
  await expect(papier.getByRole('button', { name: 'Paysage' })).toHaveAttribute('aria-pressed', 'true');
  await expect(papier.getByLabel('Marges').locator('option:checked')).toHaveText('Étroites');
  await expect(page.getByTestId('template-look-settings').getByRole('radio', { name: 'Vert' })).toBeChecked();
  await expect(page.getByTestId('template-header').getByLabel('En-tête, à gauche')).toHaveValue('Service Projets\nDocument interne');
  await page.locator('.page-input img').click();
  await expect(reglages.getByLabel('Largeur')).toHaveValue('6');
  await expect(reglages.getByRole('button', { name: 'Oui' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('template-publish').click();
  await expect(page.locator('button[data-template="Fiche maison"]')).toContainText('Publiée v1');
  const produit = async (nom: string) => {
    const modele = (await ok<{ id: string; name: string }[]>(page, 'documents.listTemplates', {})).find((m) => m.name === nom)!;
    return ok<{ document: { item: { id: string } } }>(page, 'documents.generate', { projectId: projet.id, templateId: modele.id, title: `${nom} de mars` });
  };
  const fait = await produit('Fiche maison');
  expect((await ok<{ paragraphs: string[] }>(page, 'documents.previewFile', { documentId: fait.document.item.id })).paragraphs.join('\n')).toContain('Accueil des nouveaux');
  const corps = readZipPart(dernier(s.workspaces, '.docx'), 'word/document.xml');
  expect(corps).toContain('w:orient="landscape"');
  expect(corps).toContain('<wp:wrapSquare');
  expect(corps).toContain('w:fill="6B3FA0"');

  // Excel : un graphique et un tableau lâchés sur une case, un fond, un logo.
  await creer(page, 'xlsx', 'Suivi maison', /^Tableau de suivi/);
  const cellule = (l: number, c: number) => page.locator(`.template-grid td[data-r="${l}"][data-c="${c}"]`);
  await blocs.getByRole('button', { name: 'Tableau' }).dragTo(cellule(3, 0));
  await expect(page.locator('.template-grid input[value="Colonne 1"]')).toBeVisible();
  await donnee.dragTo(cellule(3, 3));
  await expect(cellule(3, 3).locator('input')).toHaveValue('‹Projet — Nom›');
  await cocher(page.getByTestId('template-cell-settings').getByRole('radio', { name: 'Jaune pâle' }));
  await blocs.getByRole('button', { name: 'Graphique' }).dragTo(cellule(1, 4));
  const graphique = page.getByRole('group', { name: 'Graphique 1, posé en E2' });
  await expect(graphique).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('group', { name: 'Graphique 1, posé en G2' })).toBeVisible();
  await cellule(0, 2).click();
  const [logo] = await Promise.all([page.waitForEvent('filechooser'), blocs.getByRole('button', { name: 'Logo' }).click()]);
  await logo.setFiles(image);
  await expect(page.getByRole('group', { name: 'Logo, posé en C1' })).toBeVisible();
  await page.getByTestId('template-sheet-settings').getByRole('button', { name: 'Portrait' }).click();
  await shot(page, 'd756-excel');
  await lisibleClairEtSombre(page, 'Modèle Excel');
  await enregistre();
  await page.getByTestId('template-publish').click();
  await expect(page.locator('button[data-template="Suivi maison"]')).toContainText('Publiée v1');
  await produit('Suivi maison');
  const classeur = dernier(s.workspaces, '.xlsx');
  expect(readZipPart(classeur, 'xl/worksheets/sheet1.xml')).toContain('orientation="portrait"');
  expect(readZipPart(classeur, 'xl/drawings/drawing1.xml')).toContain('descr="Logo"');

  // PowerPoint : une forme lâchée sur une diapositive toute prête, qui devient libre, et un fond de couleur.
  await creer(page, 'pptx', 'Point maison', /^Point d’avancement/);
  await page.locator('.template-slides li > button').nth(1).click();
  await blocs.getByRole('button', { name: 'Forme' }).dragTo(page.locator('.template-stage .template-slide').first(), { targetPosition: { x: 500, y: 380 } });
  const forme = page.locator('.free-canvas [data-free-block][data-selected]');
  await expect(forme).toBeVisible();
  await donnee.dragTo(forme);
  await expect(forme).toContainText('‹Projet — Nom›');
  await page.getByRole('button', { name: 'Couleur', exact: true }).click();
  await blocs.getByRole('button', { name: 'Trait' }).click();
  await shot(page, 'd756-powerpoint');
  await lisibleClairEtSombre(page, 'Modèle PowerPoint');
  await enregistre();
  await page.getByTestId('template-publish').click();
  await expect(page.locator('button[data-template="Point maison"]')).toContainText('Publiée v1');
  await produit('Point maison');
  const diapositive = readZipPart(dernier(s.workspaces, '.pptx'), 'ppt/slides/slide2.xml');
  for (const attendu of ['prst="roundRect"', 'prst="line"', '<p:bg>']) expect(diapositive, attendu).toContain(attendu);
  await app.close();
});
