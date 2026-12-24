/** Question posée avant de perdre une saisie, la même dans toute l'application. */
import { expect, type Locator, type Page } from '@playwright/test';

export const questionDeSortie = (page: Page): Locator => page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });

/** Répond « Quitter sans enregistrer » à la question affichée. */
export async function quitterSansEnregistrer(page: Page): Promise<void> {
  await questionDeSortie(page).getByRole('button', { name: 'Quitter sans enregistrer' }).click();
  await expect(questionDeSortie(page)).toBeHidden();
}

/** Échap dans une fenêtre où l'on a tapé, puis « Quitter sans enregistrer ». */
export async function echapSansEnregistrer(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await quitterSansEnregistrer(page);
}
