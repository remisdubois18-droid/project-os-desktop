/**
 * CH-53 — écran d'invitation d'un compte de l'équipe à une réunion (constat MC121 : la liaison
 * `meetings.addParticipant(accountId)` n'avait pas d'écran dédié, contournement par la console). En espace
 * d'équipe, la section « Participants » — en préparation comme en tenue — permet d'inviter un compte actif
 * (badge « Membre », copie remise à la prochaine synchronisation) et de retirer l'invitation (la ligne
 * reste comme nom libre). Hors équipe : aucun sélecteur de compte.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();

async function createWorkspace(page: Page, workspaces: string) {
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(workspaces, 'Equipe'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
}

async function createProject(page: Page, name: string) {
  await nav(page, 'Projets');
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(name);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: new RegExp(name) })).toBeVisible();
}

async function planMeeting(page: Page, title: string) {
  await page.getByRole('tab', { name: 'Réunions', exact: true }).click();
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Objet').fill(title);
  await dialog.getByRole('button', { name: 'Planifier' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.meetings-meeting', { hasText: title })).toBeVisible();
}

async function enableTeam(page: Page) {
  await nav(page, 'Membres et rôles');
  await page.getByRole('button', { name: 'Passer en espace d’équipe…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Passer en équipe' }).click();
  await expect(page.getByRole('heading', { name: 'Espace d’équipe' })).toBeVisible();
}

async function createAccount(page: Page, name: string) {
  await page.getByRole('tab', { name: 'Comptes' }).click();
  await page.getByLabel('Nouveau compte').fill(name);
  await page.getByRole('button', { name: 'Créer le compte' }).click();
  await expect(page.getByRole('table', { name: 'Comptes' })).toContainText(name);
}

async function openMeeting(page: Page, projectName: string, meetingTitle: string) {
  await nav(page, 'Projets');
  await page.locator('button.project-card', { hasText: projectName }).click();
  await page.getByRole('tab', { name: 'Réunions', exact: true }).click();
  await page.locator('.meetings-row', { hasText: meetingTitle }).click();
  await expect(page.getByRole('heading', { name: new RegExp(meetingTitle) })).toBeVisible();
}

test('inviter un membre de l’équipe à une réunion depuis « Préparation » et retirer l’invitation', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await createWorkspace(page, s.workspaces);
    await createProject(page, 'Alpha');
    await planMeeting(page, 'Comité de suivi');
    await enableTeam(page);
    await createAccount(page, 'Léa');

    await openMeeting(page, 'Alpha', 'Comité de suivi');
    // Étape « Préparation » ouverte par défaut : le sélecteur de compte y est proposé en espace d'équipe.
    await expect(page.getByLabel('Inviter un membre de l’équipe')).toBeVisible();
    await page.getByLabel('Inviter un membre de l’équipe').selectOption({ label: 'Léa' });
    await page.getByRole('button', { name: 'Inviter le membre' }).click();
    const row = page.locator('tr[data-participant="Léa"]');
    await expect(row).toBeVisible();
    await expect(row.getByText('Membre')).toBeVisible();

    // Même section en « Tenue » : l'invité y figure aussi (participants tenus pendant la réunion).
    await page.getByRole('tab', { name: 'Tenue', exact: true }).click();
    await expect(page.locator('tr[data-participant="Léa"]').getByText('Membre')).toBeVisible();

    // Retrait de l'invitation : la ligne reste comme participant au nom libre (badge retiré).
    await row.getByRole('button', { name: 'Retirer l’invitation de Léa' }).click();
    await expect(row).toBeVisible();
    await expect(row.getByText('Membre')).toHaveCount(0);
  } finally {
    await app.close();
  }
});

test('hors espace d’équipe : aucun sélecteur de compte, le nom libre suffit', async () => {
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
