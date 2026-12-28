/**
 * Mandat D-288, tranche l4-1b (EXT-C-a) sur l'application assemblée — le chef de projet ouvre l'onglet « Charge » de son projet : le reste **en retard**
 * (fin passée) est listé à part, sous « En retard, à replanifier », et mène à l'onglet « Temps », section « À replanifier » ; la charge **sans date**
 * reste sous « Charge non planifiée (sans date) ». La colonne « Non planifiée » dit la part en retard de chaque personne, et la fiche ressource dit
 * le reste en retard de la personne dans le projet.
 * (Le cas des comptes d'équipe à lecture limitée a été retiré avec le travail en équipe, D-313.) La liste unique « en retard ou sans date » (marques incohérentes) est vérifiée en unit-web.
 * Le jour du serveur est le vrai jour : la fin passée est écrite loin derrière (janvier 2020).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

async function openChantier(page: Page, tab: string) {
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Chantier');
  await ongletProjet(page, tab, { exact: true });
}

test('onglet « Charge » : « En retard, à replanifier » séparé de la charge sans date, lien vers « À replanifier » ; fiche ressource ; accès limité sans titre faux', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Nom de l’Espace de travail').fill('Charge retard');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'ChargeRetard'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier', methodKey: 'exemple.simple_pilotage', fields: {} });
  const other = await api<{ id: string }>(page, 'projects.create', { name: 'Voisin', methodKey: 'exemple.simple_pilotage', fields: {} });
  const action = (projectId: string, title: string, fields: Record<string, string | number>) => api<{ id: string; ref: string }>(page, 'items.create', { projectId, typeKey: 'action', title, fields });
  // « Migration » : 10 j du 6 au 17 janvier 2020, sans aucun temps — en retard. « Bilan » (Claire) et « Recette » (Paul) : sans date.
  const migration = await action(project.id, 'Migration', { responsable: 'Claire', charge: 10, debut: '2020-01-06', echeance: '2020-01-17' });
  await action(project.id, 'Bilan', { responsable: 'Claire', charge: 1 });
  await action(project.id, 'Recette', { responsable: 'Paul', charge: 3 });
  // Un autre projet, en retard lui aussi : jamais listé dans la charge du « Chantier ».
  await action(other.id, 'Confidentiel', { responsable: 'Claire', charge: 4, echeance: '2020-02-14' });
  await api(page, 'people.add', { name: 'Claire' });
  await api(page, 'people.add', { name: 'Paul' });

  // Le geste : ouvrir l'onglet « Charge » du projet.
  await openChantier(page, 'Charge');
  const late = page.locator('[data-finance="a-replanifier"]');
  const undated = page.locator('[data-finance="non-planifiee"]');
  await expect(late.getByRole('heading', { name: 'En retard, à replanifier' })).toBeVisible();
  await expect(late.locator('li')).toHaveCount(1);
  await expect(late.locator('li').filter({ hasText: 'Migration' })).toContainText(': 10 j');
  await expect(undated.getByRole('heading', { name: 'Charge non planifiée (sans date)' })).toBeVisible();
  await expect(undated.locator('li')).toHaveCount(2);
  await expect(undated.locator('li').filter({ hasText: 'Bilan' })).toContainText(': 1 j');
  await expect(undated.locator('li').filter({ hasText: 'Recette' })).toContainText(': 3 j');
  await expect(page.locator('[data-finance="non-planifiee-melee"]')).toHaveCount(0);
  await expect(page.locator('div.finance')).not.toContainText('Confidentiel');
  // Colonne « Non planifiée » : 11 j pour Claire, dont 10 j en retard ; Paul n'a rien en retard.
  const row = (name: string) => page.locator(`table.finance-workload tr[data-resource="${name}"]`);
  await expect(row('Claire').locator('[data-finance="dont-retard"]')).toHaveText('dont 10 j en retard');
  await expect(row('Paul').locator('[data-finance="dont-retard"]')).toHaveCount(0);
  await expect(page.locator('[data-finance="explications-charge"]')).toContainText('Voir la rubrique « Temps », section « À replanifier ».');
  await late.scrollIntoViewIfNeeded();
  await shot(page, 'mandat-l4-1b-01-charge-retard-separe', { hideNotifications: true });

  // La ligne en retard ouvre l'onglet « Temps », où la section « À replanifier » liste le même élément.
  await late.getByRole('button', { name: `${migration.ref} Migration : 10 j en retard — ouvrir « À replanifier » (rubrique « Temps »)` }).click();
  const replan = page.locator('[data-timesheets="a-replanifier"]');
  await expect(replan.getByRole('heading', { name: 'À replanifier' })).toBeVisible();
  await expect(replan.locator(`li[data-item="${migration.ref}"]`)).toContainText('reste 10 j');
  // Le bouton de la section mène au même endroit.
  await ongletProjet(page, 'Charge', { exact: true });
  await late.getByRole('button', { name: 'Ouvrir « À replanifier » (rubrique « Temps »)', exact: true }).click();
  await expect(replan.locator(`li[data-item="${migration.ref}"]`)).toBeVisible();

  // Fiche ressource de Claire (onglet « Ressources ») : son reste en retard dans ce projet.
  await ongletProjet(page, 'Ressources', { exact: true });
  await page.getByRole('button', { name: 'Ouvrir la fiche ressource de Claire' }).first().click();
  await expect(page.locator('[data-resources="reste-retard"]')).toContainText('10 j à replanifier');
  await expect(page.locator('[data-resources="reste-retard"]')).toContainText('rubrique « Temps » du projet, section « À replanifier »');
  await shot(page, 'mandat-l4-1b-02-fiche-ressource-retard', { hideNotifications: true });
  await page.getByRole('button', { name: 'Fermer', exact: true }).click();
  // Fiche de Paul : le retard dit est celui de la personne, pas celui du projet (Claire en a, Paul non).
  await page.getByRole('button', { name: 'Ouvrir la fiche ressource de Paul' }).first().click();
  await expect(page.locator('[data-resources="reste-retard"]')).toHaveText('aucun reste en retard dans ce projet');
  await page.getByRole('button', { name: 'Fermer', exact: true }).click();

  await app.close();
});
