/**
 * Gestes réunis en menus sur l'écran « Documents » : la fiche et chaque ligne de la table « Versions » gardent leurs gestes courants,
 * les autres sont dans leur menu « … ». `portee` : la page, ou la fiche du document quand plusieurs sont à l'écran.
 */
import { expect, type Locator, type Page } from '@playwright/test';

const ouvrir = async (bouton: Locator): Promise<Locator> => {
  if ((await bouton.getAttribute('aria-expanded')) !== 'true') await bouton.click();
  await expect(bouton).toHaveAttribute('aria-expanded', 'true');
  const menu = bouton.locator('xpath=..').getByRole('menu');
  await expect(menu).toBeVisible();
  return menu;
};

/** Ligne d'une version dans la table « Versions ». */
export const ligneVersion = (portee: Page | Locator, version: number): Locator => portee.locator(`table.documents-versions tr[data-version="${version}"]`);

/** Ouvre le menu « … » d'une version et le rend. */
export const menuVersion = (portee: Page | Locator, version: number): Promise<Locator> => ouvrir(ligneVersion(portee, version).getByRole('button', { name: `Autres gestes de la version ${version}`, exact: true }));

/** Choisit un geste d'une version : `nom` visible de l'entrée. */
export async function gesteVersion(portee: Page | Locator, version: number, nom: string): Promise<void> {
  await (await menuVersion(portee, version)).getByRole('menuitem', { name: nom, exact: true }).click();
}

/** Ferme le menu ouvert : le focus revient à son bouton. */
export async function fermerMenu(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
}

/** Menu « … » de la fiche du document (régénérer, importer une version, archiver). */
export const menuDocument = (portee: Page | Locator): Promise<Locator> => ouvrir(portee.getByRole('button', { name: 'Autres gestes du document', exact: true }));

export async function gesteDocument(portee: Page | Locator, nom: string): Promise<void> {
  await (await menuDocument(portee)).getByRole('menuitem', { name: nom, exact: true }).click();
}

/** Menu « … » de la barre de l'onglet (dossier, liste, vérification des fichiers). */
export async function gesteDocuments(page: Page, nom: string): Promise<void> {
  await (await ouvrir(page.getByRole('button', { name: 'Autres gestes sur les documents', exact: true }))).getByRole('menuitem', { name: nom, exact: true }).click();
}

/** Menu « Exporter » de la version lue dans Project OS. */
export async function exporterVersionLue(lecteur: Locator, format: 'docx' | 'pdf' | 'odt' | 'html' | 'md' | 'txt'): Promise<void> {
  await (await ouvrir(lecteur.getByTestId('native-export'))).getByTestId(`native-export-${format}`).click();
}

/** D-902 : tout se crée par le seul bouton « Ajouter » de l'en-tête, puis un choix de sa liste. */
export type GesteDocument = 'Générer un document' | 'Écrire une page' | 'Ajouter un document…' | 'Créer un livrable (note de cadrage…)';

export async function ajouterDocument(page: Page, geste: GesteDocument): Promise<void> {
  await page.getByTestId('documents-add').click();
  await page.getByRole('menuitem', { name: geste, exact: true }).click();
}
