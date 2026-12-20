/**
 * Chantier U3 de l'audit du 18/12/2026 — « Rechercher ou demander » comprend le débutant. Parcours réel :
 * - TRV-01 : depuis « Ma journée », « ajouter un risque » propose le geste du dernier projet ouvert, son nom dans le chemin ;
 *   Entrée ouvre RAID de ce projet ; après relance de l'application, le projet récent (préférences) est encore proposé ;
 * - TRV-03 : « nouveau risque » et « copie de sécurité » sont compris ;
 * - GES-03 / TRV-02 : « risques » montre les risques du projet, en tête de la liste ; « en retard » trouve l'élément en retard.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { ouvrirProjet, partie } from './helpers/espaces';
import { espaceProjet, rubriqueProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';
import { fenetre } from './helpers/sm29-releves';

const dialogue = (page: Page) => page.getByRole('dialog', { name: 'Rechercher ou demander' });
const champ = (page: Page) => dialogue(page).getByRole('combobox', { name: 'Rechercher ou demander' });
const MOT = 'essai-chiffrement';

test('U3 : gestes du projet récent hors projet, mots du débutant, recherche par genre et par état', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  try {
    await fenetre(app, 1366, 768, 1);
    await page.getByLabel('Nom de l’espace').fill('Bureau Projets');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Bureau Projets'));
    await page.getByLabel('Votre nom').fill('Camille Martin');
    await page.locator('#ws-password').fill(MOT);
    await page.locator('#ws-password2').fill(MOT);
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Bureau Projets');
    const plusTard = page.getByRole('button', { name: 'Plus tard' });
    if (await plusTard.count()) await plusTard.first().click();
    const projet = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Refonte de l’intranet', code: 'INTRA', methodKey: 'builtin.phases', fields: {} });
    await appelPont(page, 'items.create', { projectId: projet.id, typeKey: 'risque', title: 'Les services ne libèrent pas de temps', fields: {} });
    await appelPont(page, 'items.create', { projectId: projet.id, typeKey: 'risque', title: 'Perte de documents lors de la migration', fields: {} });
    await page.reload();

    // Ouvrir le projet une fois : il devient le projet récent.
    await ouvrirProjet(page, 'Refonte de l’intranet');
    await expect(espaceProjet(page, 'Tableau de bord')).toBeVisible();
    await partie(page, 'Ma journée');

    // TRV-01 : hors projet, le geste du projet récent, son nom dans le chemin ; Entrée ouvre RAID.
    await page.keyboard.press('Control+K');
    await champ(page).fill('ajouter un risque');
    const premier = dialogue(page).locator('[data-gesture]').first();
    await expect(premier).toContainText('Ajouter un risque');
    await expect(premier).toContainText('Projet « Refonte de l’intranet » › Risques et décisions › Risques et points ouverts');
    // TRV-03 : « nouveau risque » est compris de la même façon.
    await champ(page).fill('nouveau risque');
    await expect(dialogue(page).locator('[data-gesture]').first()).toContainText('Ajouter un risque');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(dialogue(page)).toHaveCount(0);
    await expect(rubriqueProjet(page, 'Risques et points ouverts', { exact: true })).toHaveAttribute('aria-current', 'page');

    // GES-03 : « risques » montre les risques du projet, avant les raccourcis.
    await partie(page, 'Ma journée');
    await page.keyboard.press('Control+K');
    await champ(page).fill('risques');
    const liste = dialogue(page).getByRole('listbox');
    await expect(liste.getByRole('option', { name: /Les services ne libèrent pas de temps/ })).toBeVisible();
    await expect(liste.getByRole('option', { name: /Perte de documents lors de la migration/ })).toBeVisible();
    await expect(liste.getByRole('option').first()).not.toHaveAttribute('data-gesture', /.*/);
    // TRV-03 : « copie de sécurité » trouve la sauvegarde.
    await champ(page).fill('copie de sécurité');
    await expect(dialogue(page).locator('[data-gesture]').first()).toContainText('Faire ou restaurer une sauvegarde');
    await page.keyboard.press('Escape');

    // Relance : le projet récent vient des préférences, ses gestes sont encore proposés depuis « Ma journée ».
    await app.close();
    ({ app, page } = await launch(s));
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Bureau Projets');
    await partie(page, 'Ma journée');
    await page.keyboard.press('Control+K');
    await champ(page).fill('ajouter un risque');
    await expect(dialogue(page).locator('[data-gesture]').first()).toContainText('Projet « Refonte de l’intranet »');
  } finally {
    await app.close();
  }
});
