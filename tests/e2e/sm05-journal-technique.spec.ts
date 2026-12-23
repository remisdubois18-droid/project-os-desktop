/**
 * SM-05 — « Exporter le journal technique » dans l'Aide rend un fichier (application assemblée, boîte d'enregistrement simulée).
 */
import { expect, test } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TECH_LOG_FIELDS } from '../../src/backend/app/tech-log';
import { launch, sandbox } from './app';
import { autresGestes } from './helpers/autres-gestes';

test('Aide : « Exporter le journal technique » écrit un fichier de lignes JSON sans donnée sensible', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace journal');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace journal'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace journal');

  const destination = join(s.root, 'journal-technique.jsonl');
  await app.evaluate(({ dialog }, filePath) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath });
  }, destination);

  await page.getByRole('button', { name: 'Aide', exact: true }).first().click();
  await autresGestes(page);
  await page.getByRole('button', { name: 'Exporter le journal technique' }).click();
  await expect(page.getByText('Journal technique exporté')).toBeVisible();

  expect(existsSync(destination)).toBe(true);
  const text = readFileSync(destination, 'utf8');
  for (const line of text.split('\n').filter(Boolean)) {
    const o = JSON.parse(line) as Record<string, unknown>;
    // Liste fermée de champs (OPS-N02 y ajoute version, construction, processus, cause et code de sortie).
    expect(Object.keys(o).every((k) => (TECH_LOG_FIELDS as readonly string[]).includes(k))).toBe(true);
  }
  expect(text).not.toContain('Camille');
  expect(text).not.toContain('Espace journal');
  expect(text).not.toContain(s.root);
  // OPS-N02 : le démarrage dit quelle version tournait.
  const started = text.split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>).filter((o) => o.code === 'APP_STARTED');
  expect(started.map((o) => o.process).sort()).toEqual(['backend', 'main']);
  for (const o of started) expect(o.version).toMatch(/^\d+\.\d+\.\d+$/);
  await app.close();
});
