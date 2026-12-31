import { expect, type Locator } from '@playwright/test';

/**
 * Coche une case ou un choix dont le champ est caché sous son étiquette. Le clic se fait sur l'étiquette : il attend qu'elle soit en place et
 * que rien ne la couvre. Un `check({ force: true })` clique sans attendre, donc à côté tant que la page bouge encore.
 */
export async function cocher(champ: Locator): Promise<void> {
  if (await champ.isChecked()) return;
  await champ.locator('xpath=ancestor::label[1]').click();
  await expect(champ).toBeChecked();
}
