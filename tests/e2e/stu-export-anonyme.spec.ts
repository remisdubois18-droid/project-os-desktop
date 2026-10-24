/**
 * stu-T2a — Export d'un pack de méthode sans mon nom (REV-ST-3 g, UC-13) : à l'écran, la case « Exporter sans mon nom »
 * produit un fichier sans auteur ; sans la case, le nom de la personne y figure (témoin).
 */
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox } from './app';

test('export d’un pack avec puis sans mon nom', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Export');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Export'));
  await page.getByLabel('Votre nom').fill('Camille Martin');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Export');
  const dialog = page.getByRole('dialog');
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Méthodes', exact: true }).click();
  await page.locator('tr[data-method="builtin.simple@1.3.0"]').getByRole('button', { name: /^Consulter/ }).click();

  const exportTo = async (file: string, anonymous: boolean) => {
    await page.getByRole('button', { name: 'Exporter…' }).click();
    await expect(dialog.getByLabel('Exporter sans mon nom')).not.toBeChecked();
    if (anonymous) await dialog.getByLabel('Exporter sans mon nom').check();
    await dialog.getByLabel('Fichier de destination').fill(file);
    await dialog.getByRole('button', { name: 'Exporter' }).click();
    await expect(dialog).toBeHidden();
    return readFileSync(file, 'utf8');
  };
  const named = await exportTo(join(s.root, 'avec-nom.json'), false);
  expect(JSON.parse(named).author).toBe('Camille Martin');
  const anonymous = await exportTo(join(s.root, 'sans-nom.json'), true);
  expect(JSON.parse(anonymous).author).toBe('');
  expect(anonymous).not.toContain('Camille Martin');
  await app.close();
});
