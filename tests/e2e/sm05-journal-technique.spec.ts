/**
 * SM-05 — « Exporter le journal technique » dans l'Aide rend un fichier (application assemblée, boîte d'enregistrement simulée).
 */
import { expect, test } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox } from './app';

test('Aide : « Exporter le journal technique » écrit un fichier de lignes JSON sans donnée sensible', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Espace journal');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace journal'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace journal');

  const destination = join(s.root, 'journal-technique.jsonl');
  await app.evaluate(({ dialog }, filePath) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath });
  }, destination);

  await page.getByRole('button', { name: 'Aide', exact: true }).first().click();
  await page.getByRole('button', { name: 'Exporter le journal technique' }).click();
  await expect(page.getByText('Journal technique exporté')).toBeVisible();

  expect(existsSync(destination)).toBe(true);
  const text = readFileSync(destination, 'utf8');
  for (const line of text.split('\n').filter(Boolean)) {
    const o = JSON.parse(line) as Record<string, unknown>;
    expect(Object.keys(o).every((k) => ['at', 'code', 'method', 'ref', 'ids', 'count', 'durationMs', 'systemCode'].includes(k))).toBe(true);
  }
  expect(text).not.toContain('Camille');
  expect(text).not.toContain('Espace journal');
  expect(text).not.toContain(s.root);
  await app.close();
});
