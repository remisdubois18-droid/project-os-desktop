/**
 * Audit de simplicité (S4, D-450) : la page « Projets » n'affiche ses filtres d'état (Actifs, Clôturés, Tous, Supprimés)
 * que s'il existe un projet clôturé, archivé ou supprimé. Sans eux, « Actifs » montre déjà tous les projets. Cette aide
 * attend la liste chargée puis choisit « Tous » seulement si les filtres sont là.
 */
import { expect, type Page } from '@playwright/test';

export async function tousLesProjets(page: Page): Promise<void> {
  const contenu = page.locator('#contenu');
  await expect(contenu.locator('.project-card, .empty').first()).toBeVisible();
  const filtres = contenu.getByRole('group', { name: 'Filtrer les projets' });
  if (await filtres.isVisible()) await filtres.getByRole('button', { name: 'Tous', exact: true }).click();
}
