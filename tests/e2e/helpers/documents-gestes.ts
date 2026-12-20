/**
 * Audit du 18/12/2026, chantier C2 (REG-13, PAR-11) : sur la page Documents, « Ajouter un document… » est le bouton bleu ; les trois
 * gestes qui partent d'un modèle sont dans le menu « Créer à partir d'un modèle… », et les gestes secondaires d'une version sont
 * repliés dans « Plus… » sur sa ligne. Un essai qui les emploie passe par ces aides.
 */
import { expect, type Locator, type Page } from '@playwright/test';

export type GesteModele = 'Générer un document…' | 'Générer depuis une liste…' | 'Créer un livrable…';

/** Ouvre le menu « Créer à partir d'un modèle… » de la page Documents et choisit l'entrée. */
export async function creerDepuisModele(page: Page, entree: GesteModele): Promise<void> {
  const bouton = page.getByTestId('documents-from-model');
  await expect(bouton).toBeVisible();
  if ((await bouton.getAttribute('aria-expanded')) !== 'true') await bouton.click();
  await page.getByRole('menu').getByRole('menuitem', { name: entree, exact: true }).click();
}

/** Déplie « Plus… » sur la ligne de la version `version` (sans la refermer si elle est déjà ouverte). */
export async function plusVersion(portee: Page | Locator, version: number): Promise<Locator> {
  const repli = portee.locator(`[data-testid="version-more-${version}"]`).first();
  await expect(repli).toBeVisible();
  if ((await repli.getAttribute('open')) === null) await repli.locator('summary').click();
  await expect(repli).toHaveAttribute('open', '');
  return repli;
}
