/**
 * D-711 à D-713 — composer un classeur Excel qui calcule, se colore et porte un graphique, dans l'application assemblée : tableau collé,
 * total choisi au menu, écart écrit à la main, couleur sur un dépassement, graphique, publication, puis fichier produit dans un projet.
 */
import { expect, test, type Page } from '@playwright/test';
import { copyFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { readZipPart } from '../fixtures/formats/odf-builder';
import { launch, sandbox } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { nouveauProjet, partie, rubrique } from './helpers/espaces';
import { ok } from './helpers/fin-b2-api';

const photos = process.env.D711_PHOTOS;
const photo = async (page: Page, nom: string) => {
  if (!photos) return;
  mkdirSync(photos, { recursive: true });
  await page.screenshot({ path: join(photos, `${nom}.png`), fullPage: true });
};
const classeurs = (dossier: string): string[] =>
  readdirSync(dossier, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? classeurs(join(dossier, e.name)) : e.name.endsWith('.xlsx') ? [join(dossier, e.name)] : []));

test('Studio : un classeur avec calculs, couleurs et graphique', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace classeurs');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace classeurs'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Accueil des nouveaux');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await page.locator('[data-cockpit="retards"]').waitFor();

  await partie(page, 'Studio');
  await rubrique(page, 'Modèles');
  await page.locator('main [data-create="xlsx"]').click();
  const fenetre = page.getByRole('dialog', { name: /^Créer un modèle/ });
  await fenetre.getByLabel(/^Nom du modèle/).fill('Budget maison');
  await fenetre.getByRole('radio', { name: /^Classeur vide/ }).check();
  await expect(fenetre.getByLabel('Type de document')).not.toHaveValue('');
  await fenetre.getByRole('button', { name: 'Créer et écrire' }).click();
  const editeur = page.getByTestId('template-editor');
  await expect(editeur.getByRole('heading', { name: 'Budget maison', level: 1 })).toBeVisible();

  // Un tableau collé depuis un tableur.
  const cellule = (nom: string) => editeur.getByLabel(`Case ${nom}`, { exact: true });
  await cellule('A1').evaluate((el) => {
    const w = globalThis as unknown as { DataTransfer: new () => { setData(type: string, value: string): void }; ClipboardEvent: new (type: string, init: object) => Event };
    const dt = new w.DataTransfer();
    dt.setData('text/plain', 'Poste\tPrévu\tRéel\tÉcart\nMatériel\t1000\t1200\t=B2-C2\nPrestations\t800\t650\t=B3-C3\nFormation\t300\t300\t=B4-C4\nTotal\t\t\t');
    el.dispatchEvent(new w.ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await expect(cellule('D4')).toHaveValue('=B4-C4');

  // Le menu écrit le calcul de la colonne.
  await cellule('B5').click();
  await page.getByTestId('template-calc').click();
  await page.getByRole('menuitem', { name: 'Total de la colonne' }).click();
  await expect(cellule('B5')).toHaveValue('=SOMME(B2:B4)');
  await page.getByTestId('template-cell-settings').getByLabel('Écriture').selectOption({ label: 'Montant en euros' });
  // Une faute se dit sous la grille, sans bloquer.
  await cellule('C5').fill('=RECHERCHEV(A1;B1:C2;2)');
  await expect(editeur.getByText(/^Case C5\s: Ce calcul restera du texte/)).toBeVisible();
  await cellule('C5').fill('=SOMME(C2:C4)');
  await expect(editeur.getByText(/^Case C5/)).toHaveCount(0);

  // Couleur : le réel dépasse le prévu, sur toute la ligne.
  await cellule('C2').click();
  await page.getByTestId('template-palette').getByRole('button', { name: 'Couleurs' }).click();
  const couleur = page.getByTestId('template-rules').getByRole('group', { name: 'Couleur 1' });
  await expect(couleur.getByLabel('Cases')).toHaveValue('C2:C4');
  await couleur.getByLabel('Valeur', { exact: true }).fill('=B2');
  await couleur.getByLabel('Toute la ligne').check();
  await expect(couleur.getByRole('note')).toHaveCount(0);

  // Graphique : les deux colonnes côte à côte.
  await cellule('B2').click();
  await page.getByTestId('template-palette').getByRole('button', { name: 'Graphique' }).click();
  const graphique = page.getByTestId('template-charts').getByRole('group', { name: 'Graphique 1' });
  await graphique.getByLabel('Titre').fill('Prévu et réel');
  await expect(graphique.getByLabel('Cases des noms')).toHaveValue('A2:A4');
  await graphique.getByLabel('Cases des valeurs').fill('B2:C4');
  await expect(graphique.getByRole('note')).toHaveCount(0);
  await photo(page, 'clair');
  if (photos) {
    await page.evaluate(`document.documentElement.setAttribute('data-theme', 'dark')`);
    await photo(page, 'sombre');
  }
  await lisibleClairEtSombre(page, 'Classeur composé');

  // Une ligne ajoutée au-dessus : calcul, couleur et graphique suivent.
  await cellule('A1').click();
  await page.getByTestId('template-row').click();
  await page.getByRole('menuitem', { name: 'Ajouter une ligne au-dessus' }).click();
  await expect(cellule('B6')).toHaveValue('=SOMME(B3:B5)');
  await expect(couleur.getByLabel('Cases')).toHaveValue('C3:C5');
  await expect(couleur.getByLabel('Valeur', { exact: true })).toHaveValue('=B3');
  await expect(graphique.getByLabel('Cases des valeurs')).toHaveValue('B3:C5');

  // Enregistré, fermé, rouvert : les réglages sont là. Puis publié.
  await page.getByTestId('template-finish').click();
  const ligne = page.locator('button[data-template="Budget maison"]');
  await ligne.click();
  await page.getByTestId('template-write').click();
  await expect(cellule('D3')).toHaveValue('=B3-C3');
  await expect(couleur.getByLabel('Toute la ligne')).toBeChecked();
  await expect(graphique.getByLabel('Titre')).toHaveValue('Prévu et réel');
  await cellule('B6').click();
  await expect(page.getByTestId('template-cell-settings').getByLabel('Écriture').locator('option:checked')).toHaveText('Montant en euros');
  await page.getByTestId('template-publish').click();
  await expect(ligne).toContainText('Publiée v1');

  // Dans le projet : le fichier porte résultats, couleur et graphique.
  const [projet] = await ok<{ id: string }[]>(page, 'projects.list', {});
  const modele = (await ok<{ id: string; name: string }[]>(page, 'documents.listTemplates', {})).find((m) => m.name === 'Budget maison')!;
  const fait = await ok<{ document: { item: { id: string } } }>(page, 'documents.generate', { projectId: projet!.id, templateId: modele.id, title: 'Budget de mars' });
  const lu = (await ok<{ paragraphs: string[] }>(page, 'documents.previewFile', { documentId: fait.document.item.id })).paragraphs.join('\n');
  expect(lu).toMatch(/2\s?100/);
  await app.close();
  const recent = classeurs(s.workspaces).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0]!;
  if (photos) copyFileSync(recent, join(photos, 'budget.xlsx'));
  const texte = (nom: string) => readZipPart(recent, nom);
  expect(texte('xl/worksheets/sheet1.xml')).toContain('<conditionalFormatting');
  expect(texte('xl/charts/chart1.xml')).toContain('Prévu et réel');
  expect(texte('xl/charts/chart1.xml')).toContain('<c:v>1200</c:v>');
});
