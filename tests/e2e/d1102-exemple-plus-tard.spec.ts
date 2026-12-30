/** D-1102 (UC-04), dans la vraie application : le projet d'exemple se retrouve une fois un projet créé, par la recherche ou « Projets », et ne se crée pas deux fois. */
import { expect, test } from '@playwright/test';
import { sandbox } from './app';
import { rubrique } from './helpers/espaces';
import { api, setupFree } from './helpers/t6-colonnes';

test('projet d’exemple : proposé après le premier projet, une seule fois', async () => {
  const { app, page } = await setupFree(sandbox(), 'Chantier', 0, false, /Méthode simple/, 'action');
  const projets = () => api<{ id: string }[]>(page, 'projects.list', {});
  await page.keyboard.press('Control+k');
  await page.keyboard.insertText('projet d’exemple');
  await page.getByRole('option', { name: /Ouvrir un projet d’exemple/ }).click();
  const autres = page.locator('main').getByText('Autres façons de créer', { exact: true });
  await autres.click();
  await page.getByRole('button', { name: 'Ouvrir un projet d’exemple' }).click();
  await expect(page.getByTestId('example-banner')).toBeVisible();
  expect(await projets()).toHaveLength(2);

  await rubrique(page, 'Projets');
  await autres.click();
  await page.getByRole('button', { name: 'Ouvrir le projet d’exemple' }).click();
  await expect(page.getByTestId('example-banner')).toBeVisible();
  expect(await projets()).toHaveLength(2);
  await app.close();
});
