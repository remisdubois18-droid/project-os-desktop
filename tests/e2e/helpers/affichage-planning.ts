/** Réglages de la frise du Planning (échelle du temps, regroupement) : ils sont sous le bouton « Affichage ». */
import { expect, type Page } from '@playwright/test';

/** Ouvre les réglages de la frise s'ils sont fermés. */
export async function ouvrirAffichage(page: Page): Promise<void> {
  const bouton = page.getByTestId('timeline-display');
  if ((await bouton.getAttribute('aria-expanded')) !== 'true') await bouton.click();
  await expect(bouton).toHaveAttribute('aria-expanded', 'true');
}
