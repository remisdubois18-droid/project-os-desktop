/** D-895 : l'export du Journal se dit en cours et s'annule depuis l'écran. L'export lui-même : `backup-export-stream.test.ts`. */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, optionsCreation, sandbox } from './app';
import { rubrique } from './helpers/espaces';

test('Journal : export en cours, puis annulé', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await optionsCreation(page);
  await page.getByLabel('Nom de l’espace').fill('Mon espace');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Mon espace'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Mon espace');
  await rubrique(page, 'Journal');
  const target = join(s.root, 'journal.posexport');
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = () => Promise.resolve({ canceled: false, filePath });
  }, target);
  // Un export assez long pour être annulé : il attend l'annulation, puis rend la même erreur que le vrai.
  await app.evaluate(({ ipcMain }) => {
    const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, (...a: unknown[]) => unknown> })._invokeHandlers;
    const real = handlers.get('pos:invoke')!;
    let stop: () => void = () => undefined;
    handlers.set('pos:invoke', (event, payload) => {
      const { method } = payload as { method: string };
      if (method === 'backup.auditExportCsv') return new Promise((ok) => (stop = () => ok({ ok: false, error: { code: 'CANCELLED', message: 'Opération annulée.' } })));
      if (method === 'backup.cancel') stop();
      return real(event, payload);
    });
  });
  await page.getByRole('button', { name: 'Exporter en CSV…' }).click();
  await page.getByLabel('Mot de passe de l’export', { exact: true }).fill('essai-chiffrement');
  await page.getByLabel('Confirmation', { exact: true }).fill('essai-chiffrement');
  const send = page.getByRole('button', { name: 'Exporter', exact: true });
  await send.click();
  await expect(page.getByText('Export du Journal en cours…')).toBeVisible();
  await expect(send).toBeDisabled();
  await page.getByRole('button', { name: 'Annuler l’export' }).click();
  await expect(page.getByText('Export annulé : aucun fichier n’a été gardé.')).toBeVisible();
  await expect(page.getByText('Export du Journal en cours…')).toHaveCount(0);
  await expect(send).toBeEnabled();
  await app.close();
});
