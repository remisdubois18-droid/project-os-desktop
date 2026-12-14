/**
 * D-328 (audit US-012, suites de D-319) sur l'application assemblée : la « Liste des personnes » a sa rubrique dans le menu (« Travail ») ; la capacité
 * d'une personne s'y saisit une fois, et l'onglet « Charge » du projet comme la charge partagée du portefeuille montrent la même. Données fictives.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { launch, sandbox, shot } from './app';
import { api } from './helpers/t6-colonnes';
import { ongletProjet } from './helpers/onglets-projet';

test('rubrique « Liste des personnes » : capacité saisie une fois, la même dans le projet et au portefeuille', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Personnes');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Personnes'));
  // Espace chiffré (D-315) : mot de passe d'essai, retenu sur ce poste.
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier', methodKey: 'exemple.simple_pilotage', fields: {} });
  await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Câbler', fields: { responsable: 'Claire', charge: 2, echeance: '2031-03-04' } });

  // La rubrique du menu ouvre la liste ; la colonne « Capacité » dit « Aucune », puis la saisie vaut pour tous les projets.
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await nav.getByRole('button', { name: 'Liste des personnes', exact: true }).click();
  const claire = page.locator('[data-people="page"] tr[data-person="Claire"]');
  const cell = claire.locator('[data-people="capacite"]');
  await expect(cell.locator('summary')).toHaveText('Aucune');
  await cell.locator('summary').click();
  await cell.getByLabel('Capacité de Claire').fill('4');
  await cell.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(cell.locator('summary')).toHaveText('4 j par semaine');
  await shot(page, 'd328-liste-personnes-capacite');

  // Onglet « Charge » du projet : la même capacité.
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Chantier' }).first().click();
  await ongletProjet(page, 'Charge', { exact: true });
  await expect(page.locator('tr[data-resource="Claire"]').getByLabel('Capacité de Claire (j par semaine, pour tous les projets)')).toHaveValue('4');

  // Charge partagée du portefeuille : la même encore.
  await nav.getByRole('button', { name: 'Portefeuille', exact: true }).click();
  await page.getByRole('tab', { name: 'Charge partagée' }).click();
  await expect(page.locator('tr[data-resource="Claire"]').getByLabel('Capacité de Claire (j par semaine, pour tous les projets)')).toHaveValue('4');
  await app.close();
});
