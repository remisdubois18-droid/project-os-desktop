/** Présentations au choix (D-757) : passe par Paramètres › Apparence, comme la personne. */
import { expect, type Page } from '@playwright/test';
import { rubrique } from './espaces';

export async function choisirPresentation(page: Page, ecran: string, presentation: string): Promise<void> {
  await rubrique(page, 'Apparence');
  const choix = page.getByRole('group', { name: ecran, exact: true }).getByRole('radio', { name: presentation, exact: true });
  await choix.check();
  await expect(choix).toBeChecked();
}
