/**
 * CH-53 — invitation à une réunion : la section « Participants » ne propose aucun sélecteur de compte (V1 locale, un seul
 * utilisateur) ; le nom libre suffit. Le cas d'équipe (inviter un compte actif, badge « Membre », retrait de l'invitation) a
 * été retiré avec le travail en équipe (D-313).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique, nouveauProjet } from './helpers/espaces';

const nav = (page: Page, name: string) => rubrique(page, name);

async function createWorkspace(page: Page, workspaces: string) {
  await page.getByLabel('Nom de l’Espace de travail').fill('Équipe');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(workspaces, 'Equipe'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
}

async function createProject(page: Page, name: string) {
  await nav(page, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(name);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: new RegExp(name) })).toBeVisible();
}

async function planMeeting(page: Page, title: string) {
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Objet').fill(title);
  await dialog.getByRole('button', { name: 'Planifier' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.meetings-meeting', { hasText: title })).toBeVisible();
}

test('aucun sélecteur de compte, le nom libre suffit', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await createWorkspace(page, s.workspaces);
    await createProject(page, 'Alpha');
    await planMeeting(page, 'Comité de suivi');
    await page.locator('.meetings-row', { hasText: 'Comité de suivi' }).click();
    await expect(page.getByLabel('Inviter un membre de l’équipe')).toHaveCount(0);
    await page.getByLabel('Nom du participant').fill('Michel');
    await page.getByRole('button', { name: 'Ajouter le participant' }).click();
    await expect(page.locator('tr[data-participant="Michel"]')).toBeVisible();
  } finally {
    await app.close();
  }
});
