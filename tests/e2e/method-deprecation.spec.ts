/**
 * Demande B-3, mots de SM-11 (Q-MOT) — archivage motivé et réversible d'une version de méthode depuis le Studio : la version n'est plus
 * proposée pour un nouveau projet, le motif est affiché et tracé au journal, puis la version est restaurée.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { rubrique, nouveauProjet } from './helpers/espaces';

async function openMethods(page: Page) {
  await rubrique(page, 'Méthodes');
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
}

async function wizardChoices(page: Page) {
  await rubrique(page, 'Projets');
  await nouveauProjet(page);
  return page.getByRole('dialog');
}

test('archiver puis restaurer une version de méthode', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Méthodes');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Méthodes'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();

  // Archiver la méthode vierge fournie (ses trois versions), avec un motif obligatoire.
  await openMethods(page);
  await page.getByRole('button', { name: 'Consulter « Méthode vierge » v1.0.0' }).click();
  await page.getByRole('button', { name: 'Archiver la version 1.0.0 de « Méthode vierge »' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('aucun projet ne l’utilise');
  await expect(dialog.getByRole('button', { name: 'Archiver la version', exact: true })).toBeDisabled();
  await dialog.getByLabel('Motif de l’archivage').fill('Méthode non retenue par le service');
  await dialog.getByRole('button', { name: 'Archiver la version', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('[data-deprecation]')).toContainText('Méthode non retenue par le service');
  await expect(page.locator('[data-deprecation]')).toContainText('Archivée le');
  await shot(page, 'studio-04-depreciation');
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
  await expect(page.locator('tr[data-method="builtin.blank@1.0.0"]')).toContainText('Archivée');
  // La méthode reste proposée tant que chacune de ses versions n'est pas archivée à son tour.
  for (const version of ['1.1.0', '1.2.0']) {
    await page.getByRole('button', { name: `Consulter « Méthode vierge » v${version}` }).click();
    await page.getByRole('button', { name: `Archiver la version ${version} de « Méthode vierge »` }).click();
    await dialog.getByLabel('Motif de l’archivage').fill('Méthode non retenue par le service');
    await dialog.getByRole('button', { name: 'Archiver la version', exact: true }).click();
    await expect(dialog).toBeHidden();
    await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
    await expect(page.locator(`tr[data-method="builtin.blank@${version}"]`)).toContainText('Archivée');
  }

  // Plus proposée pour un nouveau projet ; les autres méthodes le restent.
  let wizard = await wizardChoices(page);
  await expect(wizard.getByRole('radio', { name: /Méthode simple/ })).toBeVisible();
  await expect(wizard.getByRole('radio', { name: /Méthode vierge/ })).toHaveCount(0);
  await wizard.getByRole('button', { name: 'Annuler' }).click();

  // Journal : archivage tracé avec son motif.
  await rubrique(page, 'Journal');
  await expect(page.locator('.history-audit-table')).toContainText('Archivage');
  await app.close();

  // Après relance : toujours archivée ; restaurée, de nouveau proposée.
  ({ app, page } = await launch(s));
  await openMethods(page);
  await expect(page.locator('tr[data-method="builtin.blank@1.0.0"]')).toContainText('Archivée');
  await expect(page.locator('tr[data-method="builtin.blank@1.1.0"]')).toContainText('Archivée');
  await page.getByRole('button', { name: 'Consulter « Méthode vierge » v1.1.0' }).click();
  await expect(page.getByText('La version redevient proposée pour les nouveaux projets ; son contenu ne change pas.')).toBeVisible();
  await page.getByRole('button', { name: 'Restaurer la version 1.1.0 de « Méthode vierge »' }).click();
  await expect(page.locator('[data-deprecation]')).toHaveCount(0);
  // Absences réécrites avec les nouveaux noms (SM-11) : « Restaurer » a disparu, « Archiver la version… » est de retour.
  await expect(page.getByRole('button', { name: 'Restaurer la version 1.1.0 de « Méthode vierge »' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Archiver la version 1.1.0 de « Méthode vierge »' })).toBeVisible();
  wizard = await wizardChoices(page);
  await expect(wizard.getByRole('radio', { name: /Méthode vierge/ })).toBeVisible();
  await app.close();
});
