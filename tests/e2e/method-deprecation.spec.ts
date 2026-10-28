/**
 * Demande B-3 — dépréciation motivée et réversible d'une version de méthode depuis le Studio : la version n'est plus
 * proposée pour un nouveau projet, le motif est affiché et tracé au journal, puis la version est remise en service.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';

async function openMethods(page: Page) {
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Méthodes', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
}

async function wizardChoices(page: Page) {
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  return page.getByRole('dialog');
}

test('déprécier puis remettre en service une version de méthode', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Méthodes');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Méthodes'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();

  // Déprécier la méthode vierge fournie (ses deux versions), avec un motif obligatoire.
  await openMethods(page);
  await page.getByRole('button', { name: 'Consulter « Méthode vierge » v1.0.0' }).click();
  await page.getByRole('button', { name: 'Déprécier…' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('aucun projet ne l’utilise');
  await expect(dialog.getByRole('button', { name: 'Déprécier la version' })).toBeDisabled();
  await dialog.getByLabel('Motif de la dépréciation').fill('Méthode non retenue par le service');
  await dialog.getByRole('button', { name: 'Déprécier la version' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('[data-deprecation]')).toContainText('motif : « Méthode non retenue par le service »');
  await shot(page, 'studio-04-depreciation');
  await page.getByRole('button', { name: 'Retour au catalogue' }).click();
  await expect(page.locator('tr[data-method="builtin.blank@1.0.0"]')).toContainText('Dépréciée');
  // La version 1.1.0 reste proposée tant qu'elle n'est pas dépréciée à son tour.
  await page.getByRole('button', { name: 'Consulter « Méthode vierge » v1.1.0' }).click();
  await page.getByRole('button', { name: 'Déprécier…' }).click();
  await dialog.getByLabel('Motif de la dépréciation').fill('Méthode non retenue par le service');
  await dialog.getByRole('button', { name: 'Déprécier la version' }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'Retour au catalogue' }).click();
  await expect(page.locator('tr[data-method="builtin.blank@1.1.0"]')).toContainText('Dépréciée');

  // Plus proposée pour un nouveau projet ; les autres méthodes le restent.
  let wizard = await wizardChoices(page);
  await expect(wizard.getByRole('radio', { name: /Méthode simple/ })).toBeVisible();
  await expect(wizard.getByRole('radio', { name: /Méthode vierge/ })).toHaveCount(0);
  await wizard.getByRole('button', { name: 'Annuler' }).click();

  // Journal : dépréciation tracée avec son motif.
  await page.getByRole('button', { name: 'Journal', exact: true }).click();
  await expect(page.locator('.history-audit-table')).toContainText('Dépréciation');
  await app.close();

  // Après relance : toujours dépréciée ; remise en service, de nouveau proposée.
  ({ app, page } = await launch(s));
  await openMethods(page);
  await expect(page.locator('tr[data-method="builtin.blank@1.0.0"]')).toContainText('Dépréciée');
  await expect(page.locator('tr[data-method="builtin.blank@1.1.0"]')).toContainText('Dépréciée');
  await page.getByRole('button', { name: 'Consulter « Méthode vierge » v1.1.0' }).click();
  await page.getByRole('button', { name: 'Remettre en service' }).click();
  await expect(page.locator('[data-deprecation]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Déprécier…' })).toBeVisible();
  wizard = await wizardChoices(page);
  await expect(wizard.getByRole('radio', { name: /Méthode vierge/ })).toBeVisible();
  await app.close();
});
