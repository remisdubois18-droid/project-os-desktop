/**
 * FIN-D (UC-06) — `.mpp` binaire : non pris en charge, et l'écran le dit clairement (jamais une erreur muette ni un
 * tableau de caractères illisibles) avec la conduite à tenir (enregistrer en XML de projet ou en MPX depuis l'outil de
 * planification). Le fichier d'essai est un faux `.mpp` : l'en-tête d'un document composé OLE (`D0 CF 11 E0 A1 B1 1A E1`)
 * suivi d'octets quelconques ; aucun fichier Microsoft réel n'est utilisé.
 */
import { expect, test, type ElectronApplication } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';

async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

test('import d’un .mpp binaire : refus expliqué à l’écran, aucune table de colonnes proposée', async () => {
  const s = sandbox();
  const file = join(s.root, 'planning.mpp');
  writeFileSync(file, Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), Buffer.alloc(2048, 0x41)]));
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace MPP');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace MPP'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  await rubrique(nav, 'Import');
  await page.getByRole('radio', { name: /Nouveau projet/ }).check();
  await page.getByLabel('Nom du nouveau projet').fill('Reprise planning');
  await page.getByLabel('Méthode').selectOption('builtin.simple');
  await stubOpenDialog(app, file);
  await page.getByRole('button', { name: 'Parcourir…' }).click();
  await page.getByRole('button', { name: 'Analyser le fichier' }).click();

  const refusal = page.getByRole('alert');
  await expect(refusal).toContainText('.mpp');
  await expect(refusal).toContainText('n’est pas pris en charge');
  await expect(refusal).toContainText('XML de projet');
  await expect(page.getByRole('heading', { name: '2. Correspondances' })).toHaveCount(0);
  await app.close();
});
