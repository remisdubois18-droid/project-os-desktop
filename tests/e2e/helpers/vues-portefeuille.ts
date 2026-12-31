/**
 * Vues du portefeuille (D-447, D-1287) : la vue d'ensemble montre « Projets à surveiller » ; les autres vues (Dépendances, Charge partagée,
 * Feuille de route…) sont des rubriques, aussi rangées sous « Autres vues », en tête de la vue d'ensemble seulement (D-1514).
 * `vuePortefeuille(page, nom)` ouvre une vue depuis une page du portefeuille déjà affichée.
 */
import { expect, type Page } from '@playwright/test';
import { rubrique } from './espaces';

export const VUE_PRINCIPALE = 'Projets à surveiller';

export async function vuePortefeuille(page: Page, nom: string): Promise<void> {
  const titre = page.locator('#portfolio-view-title');
  const ici = (await titre.textContent())?.trim();
  if (ici !== nom && ici !== VUE_PRINCIPALE) {
    await rubrique(page, 'Vue d’ensemble');
    await expect(titre).toHaveText(VUE_PRINCIPALE);
  }
  if (nom !== VUE_PRINCIPALE && ici !== nom) {
    await page.getByTestId('portfolio-other-views').click();
    await page.getByRole('menuitem', { name: nom, exact: true }).click();
  }
  await expect(titre).toHaveText(nom);
}
