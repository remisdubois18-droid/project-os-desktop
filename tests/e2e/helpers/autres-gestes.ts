/**
 * Audit de simplicité (17/12/2026, lots S3 et S5) : une page garde son geste principal en tête et replie les autres sous
 * « Autres gestes » (composant `OtherActions`). Un essai qui emploie un geste replié déplie d'abord la partie (sans la
 * refermer si elle est déjà ouverte).
 */
import { expect, type Page } from '@playwright/test';

export async function autresGestes(page: Page, libelle = 'Autres gestes'): Promise<void> {
  const bouton = page.locator('#contenu .other-actions-toggle').filter({ hasText: libelle }).first();
  await expect(bouton).toBeVisible();
  if ((await bouton.getAttribute('aria-expanded')) !== 'true') await bouton.click();
  await expect(bouton).toHaveAttribute('aria-expanded', 'true');
}
