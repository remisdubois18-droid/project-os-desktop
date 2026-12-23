/**
 * D-461 (suite de D-420) — parcours réel de la page « Sauvegarde et restauration » : rien sous « Autres gestes » sans fichier mis de
 * côté ; avec des fichiers, une ligne dit combien et quelle taille, « Vider… » demande une confirmation qui dit « définitivement » et
 * « dans aucune sauvegarde » ; « Annuler » ne supprime rien ; la confirmation supprime les fichiers, laisse un lien piégé et sa cible
 * hors de l'espace intacts, la ligne disparaît et le Journal le dit.
 */
import { expect, test, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { appelPont } from './helpers/pont';
import { rubrique } from './helpers/espaces';
import { autresGestes } from './helpers/autres-gestes';

async function pageSauvegarde(page: Page): Promise<void> {
  await rubrique(page, 'Projets');
  await rubrique(page, 'Sauvegarde et restauration');
  await expect(page.getByRole('heading', { name: 'Sauvegarde et restauration', level: 1 })).toBeVisible();
  await autresGestes(page);
}

test('fichiers mis de côté : ligne, confirmation, vidage, lien piégé intact', async () => {
  const s = sandbox();
  const dossier = join(s.workspaces, 'Espace D461');
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace D461');
  await page.getByLabel('Dossier de l’Espace de travail').fill(dossier);
  await page.getByLabel('Votre nom').fill('Camille Essai');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace D461');

  // Aucun fichier mis de côté : rien n'est montré.
  await pageSauvegarde(page);
  await expect(page.getByTestId('backup-other-actions').getByRole('heading', { name: 'Vérifier une sauvegarde' })).toBeVisible();
  await expect(page.getByTestId('backup-set-aside')).toHaveCount(0);

  // Deux fichiers mis de côté (dossier daté comme à une ouverture), un lien vers un fichier hors de l'espace.
  const date = join(dossier, 'fichiers-mis-de-cote', '20261201-080000', 'files', 'documents');
  mkdirSync(date, { recursive: true });
  writeFileSync(join(date, 'v2-Compte rendu.docx'), 'x'.repeat(2048));
  writeFileSync(join(date, 'piece.txt'), 'y'.repeat(1024));
  const dehors = join(s.root, 'precieux.txt');
  writeFileSync(dehors, 'à garder');
  symlinkSync(dehors, join(date, 'lien-piege.txt'));

  await pageSauvegarde(page);
  const ligne = page.getByTestId('backup-set-aside');
  await expect(ligne.getByTestId('backup-set-aside-count')).toHaveText('2 fichiers (3 Ko) ont été mis de côté après un arrêt brutal : plus rien ne les cite et ils ne sont dans aucune sauvegarde.');
  await shot(page, 'd461-1-fichiers-mis-de-cote');

  // « Annuler » : rien n'est supprimé.
  await ligne.getByRole('button', { name: 'Vider…' }).click();
  const fenetre = page.getByRole('dialog', { name: 'Vider les fichiers mis de côté ?' });
  await expect(fenetre.getByTestId('backup-set-aside-confirm')).toHaveText('2 fichiers (3 Ko) du dossier « fichiers-mis-de-cote » de l’Espace de travail seront supprimés définitivement.');
  await expect(fenetre).toContainText('Ces fichiers ne sont dans aucune sauvegarde : ils ne pourront pas être récupérés.');
  await shot(page, 'd461-2-confirmation');
  await fenetre.getByRole('button', { name: 'Annuler' }).click();
  await expect(fenetre).toHaveCount(0);
  expect(existsSync(join(date, 'piece.txt'))).toBe(true);

  // Confirmation : les fichiers partent, le lien et sa cible restent, la ligne disparaît.
  await ligne.getByRole('button', { name: 'Vider…' }).click();
  await page.getByRole('dialog', { name: 'Vider les fichiers mis de côté ?' }).getByRole('button', { name: 'Supprimer définitivement' }).click();
  await expect(page.getByTestId('backup-set-aside')).toHaveCount(0);
  expect(existsSync(join(date, 'piece.txt'))).toBe(false);
  expect(existsSync(join(date, 'v2-Compte rendu.docx'))).toBe(false);
  expect(readFileSync(dehors, 'utf8')).toBe('à garder');
  const journal = await appelPont<{ action: string; data: { count: number; left: number } }[]>(page, 'history.list', {});
  expect(journal.filter((e) => e.action === 'set_aside_emptied').map((e) => e.data)).toEqual([expect.objectContaining({ count: 2, left: 1 })]);
  await app.close();
});
