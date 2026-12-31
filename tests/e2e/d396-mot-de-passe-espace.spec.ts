/**
 * D-396 (audit du 2026-12-16, lot D) sur l'application construite :
 * - SEC-N08 : à la création, un mot de passe courant est refusé avec une explication ; l'indicateur de robustesse passe au
 *   vert pour une phrase de quatre mots, et le conseil est affiché pour un mot de passe refusé ;
 * - SEC-N09 : « Renouveler aussi la clé (plus long) » au changement de mot de passe : la clé des données change ;
 * - SEC-N10 : sous Linux sans trousseau, la case « Se souvenir sur ce poste » est désactivée, avec l'explication.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { readKeyFile } from '../../src/backend/workspace/keys';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';

test('mot de passe courant refusé, indicateur, puis clé renouvelée au changement du mot de passe', async () => {
  const s = sandbox();
  const dir = join(s.workspaces, 'robuste');
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace robuste');
    await page.getByLabel('Dossier de l’Espace de travail').fill(dir);
    await page.getByLabel('Votre nom').fill('Claire');
    const strength = page.locator('#ws-password-strength');
    await expect(strength).toHaveAttribute('data-password-strength', 'vide');
    await page.locator('#ws-password').fill('azertyuiop12');
    await expect(strength).toHaveAttribute('data-password-strength', 'refuse');
    await expect(strength).toContainText('trop courant');
    await expect(strength).toContainText('phrase de quatre mots');
    await page.locator('#ws-password2').fill('azertyuiop12');
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    // D-1315 : lue une fois, avec le champ où le clavier est revenu.
    await expect(page.locator('#ws-password')).toBeFocused();
    await expect(page.locator('#ws-password-error')).toContainText('trop courant');
    await expect(page.locator('.sidebar-ws-name')).toHaveCount(0);
    await page.locator('#ws-password').fill('girafe cartable orage velours');
    await expect(strength).toHaveAttribute('data-password-strength', 'bon');
    await expect(strength).toContainText('Bon');
    await shot(page, 'd396-indicateur-robustesse');
    await page.locator('#ws-password2').fill('girafe cartable orage velours');
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace robuste');
    if (await page.getByRole('button', { name: 'Choisir « Complet »' }).isVisible()) await page.getByRole('button', { name: 'Choisir « Complet »' }).click();
    const before = readKeyFile(dir)!.keyId;

    await rubrique(page, 'Protection et mots de passe');
    const panel = page.locator('[data-encryption-panel]');
    await panel.getByLabel('Mot de passe actuel').fill('girafe cartable orage velours');
    await panel.getByLabel('Nouveau mot de passe').fill('marteau citron nuage piano');
    await panel.getByLabel('Confirmer le mot de passe').fill('marteau citron nuage piano');
    await expect(panel.locator('[data-renew-key]')).toContainText('une copie ancienne du fichier de clé ouvre encore');
    await panel.getByLabel('Renouveler aussi la clé (plus long)').check();
    await expect(panel.locator('[data-renew-key]')).toContainText('Une ancienne sauvegarde ou une ancienne copie du dossier reste ouvrable avec l’ancien mot de passe');
    await shot(page, 'd396-renouveler-cle');
    await panel.getByRole('button', { name: 'Changer le mot de passe' }).click();
    await expect(page.getByText('Mot de passe de l’Espace de travail changé et clé renouvelée.')).toBeVisible();
    expect(readKeyFile(dir)!.keyId).not.toBe(before);
    // L'espace continue de fonctionner sur la base réécrite.
    await rubrique(page, 'Projets');
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace robuste');
  } finally {
    await app.close();
  }
});

test('poste sans trousseau : « Se souvenir sur ce poste » désactivé, avec l’explication', async () => {
  test.skip(process.platform !== 'linux' || !!process.env.PROJECT_OS_E2E_EXECUTABLE, 'protection du système absente seulement sous Linux sans trousseau, sur les sources');
  const s = sandbox();
  const { app, page } = await launch(s, { env: { PROJECT_OS_REMEMBER_UNPROTECTED: '0' } });
  try {
    const remember = page.locator('#ws-remember');
    await expect(page.locator('[data-remember-refused]')).toContainText('Ce poste ne sait pas protéger la clé');
    await expect(remember).toBeDisabled();
    await expect(remember).not.toBeChecked();
    await shot(page, 'd396-souvenir-refuse');
  } finally {
    await app.close();
  }
});
