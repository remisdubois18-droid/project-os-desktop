/**
 * Essai R-12 de CF1a (fiche `connecteurs-familles` §3.2, point 11) dans l'application assemblée : sans entrée de source
 * activable au catalogue de la version, le formulaire « Nouvelle connexion » ne propose **aucun** choix « Depuis un
 * outil » ; les emplacements sont exactement ceux d'avant, pour un tableur et pour un agenda. CF1b, qui rend une source
 * activable, inverse cet essai pour le tableur.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';

test('R-12 : aucun choix « Depuis un outil » sans entrée de source activable', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace sources');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Sources'));
    await page.getByLabel('Votre nom').fill('Recette fictive');
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace sources');
    await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Connecteurs', exact: true }).click();
    await page.getByRole('button', { name: 'Nouvelle connexion' }).first().click();
    const where = page.getByRole('group', { name: 'Emplacement du fichier' });
    // Tableur (genre par défaut) : les deux emplacements d'avant, rien d'autre.
    await expect(page.getByRole('radio', { name: 'Tableur d’échange (CSV ou Excel)', exact: true })).toBeChecked();
    await expect(where.locator('label')).toHaveText(['Sur ce poste', 'Sur un serveur WebDAV (dont Nextcloud)']);
    await expect(page.getByText('Depuis un outil')).toHaveCount(0);
    // Agenda : les trois emplacements d'avant, rien d'autre.
    await page.getByRole('radio', { name: 'Agenda (ICS)', exact: true }).check();
    await expect(where.locator('label')).toHaveText(['Sur ce poste', 'Sur un serveur WebDAV (dont Nextcloud)', 'Dans un agenda CalDAV']);
    await expect(page.getByText('Depuis un outil')).toHaveCount(0);
  } finally {
    await app.close();
  }
});
