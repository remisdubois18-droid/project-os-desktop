/** Gestes de la page « Modèles » (D-735). */
import type { Page } from '@playwright/test';

/** Choisit un geste dans le menu « … » d'un modèle. */
export async function geste(page: Page, modele: string, nom: string): Promise<void> {
  await page.getByRole('button', { name: `Actions pour ${modele}`, exact: true }).click();
  await page.getByRole('menuitem', { name: nom, exact: true }).click();
}
