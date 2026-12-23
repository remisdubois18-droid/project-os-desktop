/**
 * D-378, constat SEC-N16 de l'audit du 16/12 : dans un espace neuf (signature exigée par défaut), une extension signée par
 * une clé jamais approuvée, sous un nom d'éditeur usurpé, est présentée comme « éditeur non reconnu » ; « Installer » reste
 * grisé tant que la personne n'a pas approuvé l'empreinte affichée ; ensuite l'extension s'installe et sa clé, approuvée,
 * vaut « éditeur vérifié » sous le nom approuvé. Extension de contenu seul : le parcours est le même sur tous les postes.
 */
import { expect, test, type ElectronApplication } from '@playwright/test';
import { join } from 'node:path';
import { formatFingerprint } from '../../src/core/extensions/signature';
import { buildExtension, publisherKey } from '../fixtures/extensions/builder';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';

async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

test('extension signée par une clé inconnue : « éditeur non reconnu », installation après approbation de l’empreinte', async () => {
  const s = sandbox();
  const usurpee = buildExtension(join(s.root, 'usurpee.posext'), { sign: { key: publisherKey(), publisher: 'Project OS (éditeur officiel)' } });
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Extensions');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Extensions'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();

  await rubrique(page, 'Extensions');
  await stubOpenDialog(app, usurpee);
  await page.getByRole('button', { name: 'Installer une extension…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Parcourir…' }).click();
  const report = dialog.getByLabel('Rapport d’inspection');
  await expect(report).toContainText('éditeur non reconnu (nom déclaré par le paquet, non prouvé : « Project OS (éditeur officiel) »)');
  await expect(report).not.toContainText('Éditeur vérifié');
  const approval = dialog.getByLabel('Approbation de la clé de l’éditeur');
  await expect(approval).toBeVisible();
  const fingerprint = (await approval.locator('code').textContent())!;
  expect(fingerprint).toMatch(/^([0-9A-F]{4} ){15}[0-9A-F]{4}$/);
  const install = dialog.getByRole('button', { name: 'Installer l’extension' });
  await expect(install).toBeDisabled();
  await shot(page, 'd378-editeur-non-reconnu-01-approbation');
  await approval.getByRole('checkbox').check();
  await expect(install).toBeEnabled();
  await install.click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // La clé approuvée vaut désormais « éditeur vérifié », sous le nom approuvé ; elle figure dans la politique de l'espace.
  await expect(page.getByText(`Éditeur vérifié : « Project OS (éditeur officiel) » — clé approuvée ${fingerprint}`).first()).toBeVisible();
  expect(formatFingerprint(fingerprint.replace(/ /g, '').toLowerCase())).toBe(fingerprint);
  await app.close();
});
