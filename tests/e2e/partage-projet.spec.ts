/**
 * Partage simple d'un projet (fiche P1a ; RC-4, RC-16, RC-17) dans l'application assemblée (Electron réel) : un compte
 * sans aucun rôle crée et ouvre son projet, en est le propriétaire, le partage seul en Lecture puis Modification depuis
 * l'onglet « Partage » ; le compte en Modification ne gère pas la liste ; la case « Lit tout l'espace » donne la lecture
 * du reste ; l'administrateur change le propriétaire (motif obligatoire). État conservé après relance.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();

async function createProject(page: Page, name: string) {
  await nav(page, 'Projets');
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(name);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: new RegExp(name) })).toBeVisible();
}

async function useAccount(page: Page, name: string) {
  await nav(page, 'Membres et rôles');
  await page.getByLabel('Choisir mon compte').selectOption({ label: name });
  await page.getByRole('button', { name: 'Utiliser ce compte' }).click();
  await expect(page.getByTestId('access-current-account')).toHaveText(name);
}

async function openProject(page: Page, name: string) {
  await nav(page, 'Projets');
  await page.getByRole('button', { name: new RegExp(name) }).first().click();
  await expect(page.getByRole('heading', { name: new RegExp(name) })).toBeVisible();
}

test('partage simple : création sans rôle, propriétaire, Lecture puis Modification, lit tout l’espace, transfert', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await createProject(page, 'Ancien projet');

  // En mode individuel, le projet n'a pas d'onglet « Partage ».
  await expect(page.getByRole('tab', { name: 'Partage' })).toHaveCount(0);

  // Passage en équipe : les projets existants ont l'administratrice pour propriétaire.
  await nav(page, 'Membres et rôles');
  await page.getByRole('button', { name: 'Passer en espace d’équipe…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Passer en équipe' }).click();
  await expect(page.getByRole('heading', { name: 'Espace d’équipe' })).toBeVisible();
  await page.getByRole('tab', { name: 'Comptes' }).click();
  for (const name of ['Nina', 'Max']) {
    await page.getByLabel('Nouveau compte').fill(name);
    await page.getByRole('button', { name: 'Créer le compte' }).click();
    await expect(page.getByRole('table', { name: 'Comptes' })).toContainText(name);
  }
  // Rôles système du partage : présents, non modifiables.
  await page.getByRole('tab', { name: 'Rôles', exact: true }).click();
  await expect(page.getByRole('table', { name: 'Rôles' })).toContainText('Partage : Propriétaire');
  await expect(page.getByRole('table', { name: 'Rôles' }).getByText('rôle système du partage')).toHaveCount(3);

  await openProject(page, 'Ancien projet');
  await page.getByRole('tab', { name: 'Partage' }).click();
  await expect(page.locator('[data-sharing="proprietaire"]')).toContainText('Camille Test');

  // Nina n'a aucun rôle : elle crée son projet et l'ouvre.
  await useAccount(page, 'Nina');
  await createProject(page, 'Projet de Nina');
  await nav(page, 'Projets');
  await expect(page.getByRole('button', { name: /Ancien projet/ })).toHaveCount(0);
  await page.getByRole('button', { name: /Projet de Nina/ }).first().click();
  await page.getByRole('tab', { name: 'Partage' }).click();
  await expect(page.locator('[data-sharing="proprietaire"]')).toContainText('Nina');

  // Elle partage seule : Max en Lecture, puis en Modification.
  await page.getByLabel('Personne', { exact: true }).selectOption({ label: 'Max' });
  await page.getByLabel('Accès', { exact: true }).selectOption('read');
  await page.getByRole('button', { name: 'Donner accès' }).click();
  const maxRow = page.locator('tr[data-account="Max"]');
  await expect(maxRow.getByLabel('Accès de Max', { exact: true })).toHaveValue('read');
  await maxRow.getByLabel('Accès de Max', { exact: true }).selectOption('write');
  await expect(maxRow.getByLabel('Accès de Max', { exact: true })).toHaveValue('write');
  await shot(page, 'partage-01-nina');

  // Max (Modification) travaille dans le projet, mais ne gère pas la liste.
  await useAccount(page, 'Max');
  await openProject(page, 'Projet de Nina');
  await page.getByRole('tab', { name: 'Partage' }).click();
  await expect(page.locator('[data-sharing="lecture-seule"]')).toContainText('géré');
  await expect(page.getByRole('button', { name: 'Donner accès' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Changer le propriétaire' })).toHaveCount(0);

  // L'administratrice : « Lit tout l'espace » pour Max, puis transfert avec motif obligatoire.
  await useAccount(page, 'Camille Test');
  await nav(page, 'Membres et rôles');
  await page.getByRole('tab', { name: 'Comptes' }).click();
  await page.getByLabel('Max lit tout l’espace').check();
  await expect(page.getByLabel('Max lit tout l’espace')).toBeChecked();
  await openProject(page, 'Projet de Nina');
  await page.getByRole('tab', { name: 'Partage' }).click();
  await page.getByLabel('Nouveau propriétaire').selectOption({ label: 'Max' });
  await expect(page.getByRole('button', { name: 'Changer le propriétaire' })).toBeDisabled();
  await page.getByLabel('L’ancien propriétaire garde').selectOption('read');
  await page.getByLabel('Motif').fill('Nina change d’équipe');
  await page.getByRole('button', { name: 'Changer le propriétaire' }).click();
  await expect(page.locator('[data-sharing="proprietaire"]')).toContainText('Max');
  await expect(page.locator('tr[data-account="Nina"]').getByLabel('Accès de Nina', { exact: true })).toHaveValue('read');
  await shot(page, 'partage-02-transfert');

  // Max lit maintenant l'Ancien projet (case cochée) et gère le projet transféré.
  await useAccount(page, 'Max');
  await openProject(page, 'Ancien projet');
  await openProject(page, 'Projet de Nina');
  await page.getByRole('tab', { name: 'Partage' }).click();
  await expect(page.getByRole('button', { name: 'Changer le propriétaire' })).toBeVisible();

  // Relance : espace rouvert, compte choisi, propriétaire et accès conservés.
  await app.close();
  ({ app, page } = await launch(s));
  await nav(page, 'Membres et rôles');
  await expect(page.getByTestId('access-current-account')).toHaveText('Max');
  await openProject(page, 'Projet de Nina');
  await page.getByRole('tab', { name: 'Partage' }).click();
  await expect(page.locator('[data-sharing="proprietaire"]')).toContainText('Max');
  await expect(page.locator('tr[data-account="Nina"]').getByLabel('Accès de Nina', { exact: true })).toHaveValue('read');
  await app.close();
});
