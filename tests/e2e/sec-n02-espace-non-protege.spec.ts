/**
 * Constats SEC-N02 et SEC-N03 de l'audit du 2026-12-16, sur l'application construite.
 * 1. Création : l'écran dit ce que le mot de passe chiffre (données des projets) et ce qu'il ne chiffre pas (fichiers).
 * 2. Base de l'espace remplacée par une base en clair, fichier de clé retiré : le poste qui connaît l'espace refuse de le
 *    rouvrir, propose de restaurer une sauvegarde, ne recrée aucun fichier de clé et laisse la base telle quelle.
 * 3. Poste neuf : il ne peut pas savoir ; l'accueil dit que l'espace n'est pas protégé, avertit d'un remplacement possible
 *    et ne l'ouvre qu'avec un mot de passe choisi (deux saisies) ; la base est alors chiffrée.
 */
import { expect, test } from '@playwright/test';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { KEY_COPY_FILE, KEY_FILE, openKeyFile, readKeyFile } from '../../src/backend/workspace/keys';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';

const PW = 'mot-de-passe-de-claire';
const head = (dir: string) => readFileSync(join(dir, 'workspace.sqlite')).subarray(0, 15).toString('latin1');

test('base en clair refusée sur le poste qui connaît l’espace ; ancien espace protégé seulement avec accord', async () => {
  const s = sandbox();
  const dir = join(s.workspaces, 'protege');
  let { app, page } = await launch(s);
  // SEC-N03 : dit dès la phrase d'accueil (D-475) ; texte exact déplié par « Ce que protège ce mot de passe » (F1, D-384).
  await expect(page.getByText('Le mot de passe chiffre leurs données ; les fichiers joints restent lisibles.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Ce que protège ce mot de passe' }).click();
  await expect(page.getByText('Il ne chiffre pas tous les fichiers', { exact: false })).toBeVisible();
  await expect(page.getByText('chiffre les données de vos projets', { exact: false })).toBeVisible();
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace de Claire');
  await page.getByLabel('Dossier de l’Espace de travail').fill(dir);
  await page.locator('#ws-password').fill(PW);
  await page.locator('#ws-password2').fill(PW);
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace de Claire');
  await app.close();

  // Quelqu'un qui peut écrire dans le dossier remet la base en clair et retire le fichier de clé.
  const db = new SqliteDb(join(dir, 'workspace.sqlite'), { key: openKeyFile(readKeyFile(dir)!, PW)! });
  db.rekey(null);
  db.close();
  rmSync(join(dir, KEY_FILE));
  rmSync(join(dir, KEY_COPY_FILE)); // et sa copie de secours (D-385)
  expect(head(dir)).toBe('SQLite format 3');

  // Même poste : la réouverture du démarrage est refusée, la restauration est proposée.
  ({ app, page } = await launch(s));
  await expect(page.getByText('Le dernier Espace de travail utilisé n’a pas pu être rouvert.')).toBeVisible();
  await expect(page.getByText(/sa base de données ne l’est pas\s: elle a pu être remplacée/)).toBeVisible();
  await expect(page.locator('[data-workspace-protect-prompt]')).toHaveCount(0);
  await shot(page, 'sec-n02-base-remplacee-refusee');
  await page.getByPlaceholder('Chemin d’un Espace de travail existant').fill(dir);
  await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
  await expect(page.getByText(/Restaurez une sauvegarde de l’Espace de travail/).first()).toBeVisible();
  await expect(page.locator('.sidebar-ws-name')).toHaveCount(0);
  await app.close();
  expect(existsSync(join(dir, KEY_FILE))).toBe(false);
  expect(head(dir)).toBe('SQLite format 3');

  // Poste neuf : protection seulement avec accord, après l'avertissement.
  const neuf = sandbox();
  ({ app, page } = await launch(neuf));
  await page.getByPlaceholder('Chemin d’un Espace de travail existant').fill(dir);
  await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
  const prompt = page.locator('[data-workspace-protect-prompt]');
  await expect(prompt).toBeVisible();
  await expect(prompt).toContainText('Si vous aviez déjà protégé cet Espace de travail par un mot de passe, ne l’ouvrez pas');
  await expect(prompt).toContainText('Il ne chiffre pas tous les fichiers');
  await expect(prompt.getByLabel('Se souvenir sur ce poste')).not.toBeChecked();
  await shot(page, 'sec-n02-espace-non-protege');
  await prompt.getByLabel('Nouveau mot de passe de l’Espace de travail').fill('nouveau-mot-de-passe');
  await prompt.getByLabel('Confirmer le mot de passe').fill('autre-mot-de-passe');
  await prompt.getByRole('button', { name: 'Protéger et ouvrir l’Espace de travail' }).click();
  await expect(prompt.getByRole('alert')).toContainText('ne sont pas identiques');
  expect(head(dir)).toBe('SQLite format 3');
  await prompt.getByLabel('Confirmer le mot de passe').fill('nouveau-mot-de-passe');
  await prompt.getByRole('button', { name: 'Protéger et ouvrir l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace de Claire');
  expect(head(dir)).not.toBe('SQLite format 3');
  expect(readKeyFile(dir)?.password).not.toBeNull();
  if (await page.getByRole('button', { name: 'Choisir « Complet »' }).isVisible()) await page.getByRole('button', { name: 'Choisir « Complet »' }).click();
  await rubrique(page, 'Protection et mots de passe');
  await expect(page.locator('[data-encryption-panel]').getByText('Mot de passe choisi')).toBeVisible();
  await app.close();
});
