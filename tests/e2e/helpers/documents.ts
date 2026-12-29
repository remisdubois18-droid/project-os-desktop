/** D-902 : dans « Documents » d'un projet, tout se crée par le seul bouton « Ajouter » de l'en-tête, puis un choix de sa liste. */
import type { Page } from '@playwright/test';

export type GesteDocument = 'Générer un document' | 'Écrire une page' | 'Ajouter un document…' | 'Créer un livrable (note de cadrage…)';

export async function ajouterDocument(page: Page, geste: GesteDocument): Promise<void> {
  await page.getByTestId('documents-add').click();
  await page.getByRole('menuitem', { name: geste, exact: true }).click();
}
