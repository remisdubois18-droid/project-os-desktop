/**
 * RCI-05 (audit du 21/12/2026, chantier Fiabilité des données) — application assemblée. Rejoue la sonde de l'audit (« Points
 * d'avancement › Nouveau point, commentaire tapé, clic sur Tableau de bord : aucune fenêtre, texte perdu ») et l'étend à la feuille
 * de temps (« Semaine suivante » effaçait les heures non enregistrées) : chaque départ avec une saisie non enregistrée demande
 * confirmation dans la fenêtre de l'application ; « Continuer la saisie » garde le texte ; sans saisie, aucune question.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { appelPont as api } from './helpers/pont';

const garde = (page: Page) => page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });
/** Clic sur une rubrique du menu du projet, sans attendre d'y arriver (la garde peut retenir le départ). */
const cliquerRubrique = (page: Page, cle: string) => page.locator(`[data-tab="${cle}"]`).first().click();

test('RCI-05 : point d’avancement et feuille de temps non enregistrés : départ confirmé, saisie gardée', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  page.setDefaultTimeout(8_000);
  const natives: string[] = [];
  page.on('dialog', (d) => {
    natives.push(d.message());
    void d.dismiss();
  });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByLabel('Nom de l’Espace de travail').fill('Saisies gardées');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Saisies'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
    await api(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier', methodKey: 'exemple.simple_pilotage', fields: {} });
    await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Migration', fields: { responsable: 'Claire', charge: 10 } });
    await api(page, 'people.add', { name: 'Claire' });
    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'Chantier');

    // 1. Sonde de l'audit : commentaire tapé dans un nouveau point, départ vers le tableau de bord.
    await ongletProjet(page, 'Points d’avancement');
    const tab = page.getByTestId('reports-tab');
    await page.getByRole('button', { name: '+ Point d’avancement' }).click();
    const form = page.getByRole('form', { name: 'Enregistrer le point' });
    await form.getByLabel('Commentaire').fill('Livraison du lot 2 décalée');
    await cliquerRubrique(page, 'cockpit');
    await expect(garde(page)).toBeVisible();
    await garde(page).getByRole('button', { name: 'Continuer la saisie' }).click();
    await expect(garde(page)).toBeHidden();
    await expect(form.getByLabel('Commentaire')).toHaveValue('Livraison du lot 2 décalée');
    // Quitter sans enregistrer : le départ se fait.
    await cliquerRubrique(page, 'cockpit');
    await garde(page).getByRole('button', { name: 'Quitter sans enregistrer' }).click();
    await expect(tab).toBeHidden();

    // 2. Feuille de temps : heures tapées, « Semaine suivante » : confirmation, heures gardées ; « Quitter » : semaine suivante.
    await ongletProjet(page, 'Temps', { exact: true });
    await page.getByLabel('Aller à la semaine du').fill('2026-11-18');
    await expect(page.locator('[data-timesheets="titre-semaine"]')).toContainText('Semaine du 16 au 22 novembre 2026');
    await page.getByLabel('Personne', { exact: true }).selectOption({ label: 'Claire' });
    const cellule = page.getByLabel('A-1 Migration, lundi 16 novembre, temps en j');
    await cellule.fill('1,5');
    await page.getByRole('button', { name: 'Semaine suivante' }).click();
    await expect(garde(page)).toBeVisible();
    await garde(page).getByRole('button', { name: 'Continuer la saisie' }).click();
    await expect(page.locator('[data-timesheets="titre-semaine"]')).toContainText('Semaine du 16 au 22 novembre 2026');
    await expect(cellule).toHaveValue('1,5');
    await page.getByRole('button', { name: 'Semaine suivante' }).click();
    await garde(page).getByRole('button', { name: 'Quitter sans enregistrer' }).click();
    await expect(page.locator('[data-timesheets="titre-semaine"]')).toContainText('Semaine du 23 au 29 novembre 2026');
    // Sans saisie en cours : aucune question.
    await page.getByRole('button', { name: 'Semaine précédente' }).click();
    await expect(page.locator('[data-timesheets="titre-semaine"]')).toContainText('Semaine du 16 au 22 novembre 2026');
    await expect(garde(page)).toBeHidden();
    expect(natives, 'aucune boîte du système').toEqual([]);
  } finally {
    await app.close();
  }
});
