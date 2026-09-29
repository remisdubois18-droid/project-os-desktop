/**
 * Chantier K, mission 3, point 5 (M2R2-K-6) — dans l'application assemblée : un compte en écriture seule sur un projet
 * voit, avec l'aperçu de ses permissions, la conséquence de la règle de liste (« (projet non visible) ») ; les règles
 * générales disent aussi la limite de l'extraction des actions.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();

test('conséquences pour un compte en écriture seule, affichées avec l’aperçu', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await nav(page, 'Projets');
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Alpha');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Alpha/ })).toBeVisible();

  await nav(page, 'Membres et rôles');
  await page.getByRole('button', { name: 'Passer en espace d’équipe…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Passer en équipe' }).click();
  await expect(page.getByRole('heading', { name: 'Espace d’équipe' })).toBeVisible();
  // Le propriétaire (toutes les capacités) n'a aucune conséquence particulière.
  await expect(page.getByRole('note', { name: 'Conséquences pour ce compte' })).toHaveCount(0);

  await page.getByRole('tab', { name: 'Comptes' }).click();
  await page.getByLabel('Nouveau compte').fill('Max');
  await page.getByRole('button', { name: 'Créer le compte' }).click();
  await page.getByRole('tab', { name: 'Rôles', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau rôle…' }).click();
  let dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nom du rôle').fill('Écriture seule');
  await dialog.getByRole('button', { name: 'Créer le rôle' }).click();
  dialog = page.getByRole('dialog', { name: 'Rôle « Écriture seule »' });
  await dialog.getByLabel('Ce qui est accordé').selectOption('nature');
  await dialog.getByLabel('Nature', { exact: true }).selectOption('write');
  await dialog.getByRole('button', { name: 'Ajouter la permission' }).click();
  await dialog.getByRole('button', { name: 'Enregistrer le rôle' }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('tab', { name: 'Attributions' }).click();
  await page.getByLabel('Compte', { exact: true }).selectOption({ label: 'Max' });
  await page.getByLabel('Rôle', { exact: true }).selectOption({ label: 'Écriture seule' });
  await page.getByLabel('Portée', { exact: true }).selectOption({ label: 'Projet « Alpha »' });
  await page.getByRole('button', { name: 'Attribuer' }).click();
  await expect(page.getByRole('table', { name: 'Attributions' })).toContainText('le projet « Alpha »');

  await page.getByLabel('Choisir mon compte').selectOption({ label: 'Max' });
  await page.getByRole('button', { name: 'Utiliser ce compte' }).click();
  await expect(page.getByTestId('access-current-account')).toHaveText('Max');
  const note = page.getByRole('note', { name: 'Conséquences pour ce compte' });
  await expect(note).toContainText('Aucun projet dans la liste de ce compte');
  await expect(note).toContainText('(projet non visible)');
  await page.getByText('Règles et limites du contrôle des droits').click();
  await expect(page.locator('.access-notices')).toContainText('extraction des actions');
  await shot(page, 'access-05-consequences');
  await app.close();
});
