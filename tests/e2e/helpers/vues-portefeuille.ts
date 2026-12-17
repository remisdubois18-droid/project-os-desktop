/**
 * Audit de simplicité (17/12/2026, lot S4, D-447) : le Portefeuille s'ouvre sur « Projets à surveiller » ; les autres vues
 * (Dépendances, Charge partagée, Feuille de route, Priorités, Programmes, Arbitrages) se choisissent sous « Autres vues ».
 * `vuePortefeuille(page, nom)` ouvre une vue depuis la page Portefeuille déjà affichée.
 */
import { expect, type Page } from '@playwright/test';

export const VUE_PRINCIPALE = 'Projets à surveiller';

export async function vuePortefeuille(page: Page, nom: string): Promise<void> {
  const titre = page.locator('#portfolio-view-title');
  if (nom === VUE_PRINCIPALE) {
    if ((await titre.textContent())?.trim() !== nom) await page.getByRole('button', { name: `← ${VUE_PRINCIPALE}` }).click();
  } else {
    const bouton = page.locator('.portfolio-views-toggle');
    if ((await bouton.getAttribute('aria-expanded')) !== 'true') await bouton.click();
    await page.locator('#portfolio-other-views').getByRole('button', { name: nom, exact: true }).click();
  }
  await expect(titre).toHaveText(nom);
}
