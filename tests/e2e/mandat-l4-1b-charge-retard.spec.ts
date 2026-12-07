/**
 * Mandat D-288, tranche l4-1b (EXT-C-a) sur l'application assemblée — le chef de projet ouvre l'onglet « Charge » de son projet : le reste **en retard**
 * (fin passée) est listé à part, sous « En retard, à replanifier », et mène à l'onglet « Temps », section « À replanifier » ; la charge **sans date**
 * reste sous « Charge non planifiée (sans date) ». La colonne « Non planifiée » dit la part en retard de chaque personne, et la fiche ressource dit
 * le reste en retard de la personne dans le projet.
 * Accès limité et panne, en espace d'équipe : un compte qui lit tout l'espace voit la même séparation ; un compte qui ne lit que ce projet (la charge
 * partagée du portefeuille ne lui est pas permise) voit une seule liste « en retard ou sans date » qui dit la part en retard — jamais un titre faux —
 * et ne voit rien de l'autre projet ; aucun refus n'est inscrit par l'écran.
 * Le jour du serveur est le vrai jour : la fin passée est écrite loin derrière (janvier 2020).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { launch, sandbox, sansCodeSurCePoste, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';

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
  await page.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Chantier' }).first().click();
  await ongletProjet(page, tab, { exact: true });
}

test('onglet « Charge » : « En retard, à replanifier » séparé de la charge sans date, lien vers « À replanifier » ; fiche ressource ; accès limité sans titre faux', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Nom de l’espace').fill('Charge retard');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'ChargeRetard'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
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
  await expect(page.locator('[data-finance="explications-charge"]')).toContainText('Voir l’onglet « Temps », section « À replanifier ».');
  await late.scrollIntoViewIfNeeded();
  await shot(page, 'mandat-l4-1b-01-charge-retard-separe', { hideNotifications: true });

  // La ligne en retard ouvre l'onglet « Temps », où la section « À replanifier » liste le même élément.
  await late.getByRole('button', { name: `${migration.ref} Migration : 10 j en retard — ouvrir « À replanifier » (onglet « Temps »)` }).click();
  const replan = page.locator('[data-timesheets="a-replanifier"]');
  await expect(replan.getByRole('heading', { name: 'À replanifier' })).toBeVisible();
  await expect(replan.locator(`li[data-item="${migration.ref}"]`)).toContainText('reste 10 j');
  // Le bouton de la section mène au même endroit.
  await ongletProjet(page, 'Charge', { exact: true });
  await late.getByRole('button', { name: 'Ouvrir « À replanifier » (onglet « Temps »)', exact: true }).click();
  await expect(replan.locator(`li[data-item="${migration.ref}"]`)).toBeVisible();

  // Fiche ressource de Claire (onglet « Ressources ») : son reste en retard dans ce projet.
  await ongletProjet(page, 'Ressources', { exact: true });
  await page.getByRole('button', { name: 'Ouvrir la fiche ressource de Claire' }).first().click();
  await expect(page.locator('[data-resources="reste-retard"]')).toContainText('10 j à replanifier');
  await expect(page.locator('[data-resources="reste-retard"]')).toContainText('onglet « Temps » du projet, section « À replanifier »');
  await shot(page, 'mandat-l4-1b-02-fiche-ressource-retard', { hideNotifications: true });
  await page.getByRole('button', { name: 'Fermer' }).click();
  // Fiche de Paul : le retard dit est celui de la personne, pas celui du projet (Claire en a, Paul non).
  await page.getByRole('button', { name: 'Ouvrir la fiche ressource de Paul' }).first().click();
  await expect(page.locator('[data-resources="reste-retard"]')).toHaveText('aucun reste en retard dans ce projet');
  await page.getByRole('button', { name: 'Fermer' }).click();

  // Espace d'équipe : Olga lit tout l'espace ; Lou ne lit que le « Chantier » (la charge partagée du portefeuille ne lui est pas permise).
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const lecture = await api<{ id: string }>(page, 'access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  const olga = await api<{ id: string }>(page, 'access.createAccount', { name: 'Olga' });
  await api(page, 'access.assign', { accountId: olga.id, roleId: lecture.id, scope: { kind: 'workspace' } });
  const lou = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  await api(page, 'access.assign', { accountId: lou.id, roleId: lecture.id, scope: { kind: 'project', projectId: project.id } });
  const denials = async () => (await api<{ entityKind: string }[]>(page, 'history.list', { limit: 500 })).filter((e) => e.entityKind === 'access_denial').length;
  const before = await denials();

  await api(page, 'access.selectAccount', { accountId: olga.id });
  await expect(page.getByTestId('current-account')).toContainText('Olga');
  await openChantier(page, 'Charge');
  await expect(late.locator('li').filter({ hasText: 'Migration' })).toContainText(': 10 j');
  await expect(undated.locator('li')).toHaveCount(2);

  await api(page, 'access.selectAccount', { accountId: lou.id });
  await expect(page.getByTestId('current-account')).toContainText('Lou');
  await openChantier(page, 'Charge');
  // Panne de la séparation (lecture non permise) : une seule liste, au titre juste, qui dit la part en retard et mène à « À replanifier ».
  const mixed = page.locator('[data-finance="non-planifiee-melee"]');
  await expect(mixed.getByRole('heading', { name: 'Charge non planifiée (en retard ou sans date)' })).toBeVisible();
  await expect(mixed.locator('[data-finance="non-planifiee-melee-phrase"]')).toContainText('dont 10 j en retard (fin passée), à replanifier');
  await expect(mixed.locator('li')).toHaveCount(3);
  await expect(late).toHaveCount(0);
  await expect(undated).toHaveCount(0);
  await expect(row('Claire').locator('[data-finance="dont-retard"]')).toHaveText('dont 10 j en retard');
  await expect(page.locator('div.finance')).not.toContainText('Confidentiel');
  await mixed.scrollIntoViewIfNeeded();
  await shot(page, 'mandat-l4-1b-03-lecture-limitee', { hideNotifications: true });
  await mixed.getByRole('button', { name: 'Ouvrir « À replanifier » (onglet « Temps »)', exact: true }).click();
  await expect(replan.locator(`li[data-item="${migration.ref}"]`)).toBeVisible();
  // Aucun refus inscrit par l'écran (la charge partagée n'est demandée que si le droit est acquis), relu par le propriétaire.
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  expect(await denials()).toBe(before);
  await app.close();
});
