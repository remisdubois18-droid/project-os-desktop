/**
 * Vues du portefeuille (D-447, D-1287) : la vue d'ensemble montre « Projets à surveiller » ; les autres vues (Dépendances, Charge partagée,
 * Feuille de route…) sont des rubriques, aussi rangées sous « Autres vues » en tête de chacune de ces pages.
 * `vuePortefeuille(page, nom)` ouvre une vue depuis une page du portefeuille déjà affichée.
 */
import { expect, type Page } from '@playwright/test';

export const VUE_PRINCIPALE = 'Projets à surveiller';

export async function vuePortefeuille(page: Page, nom: string): Promise<void> {
  const titre = page.locator('#portfolio-view-title');
  if ((await titre.textContent())?.trim() !== nom) {
    await page.getByTestId('portfolio-other-views').click();
    await page.getByRole('menuitem', { name: nom, exact: true }).click();
  }
  await expect(titre).toHaveText(nom);
}
