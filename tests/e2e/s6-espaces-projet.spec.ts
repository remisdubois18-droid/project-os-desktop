/**
 * S6 de l'audit de simplicité (D-443, choix de rémis du 17/12/2026) — le menu du projet montre huit espaces bien distincts ; dans un
 * espace, on ne voit que ses rubriques. Parcours réel (méthode par phases) :
 * - le menu montre les huit espaces dans l'ordre, et seulement les rubriques de l'espace ouvert ;
 * - dans « Planning » : Planning, Étapes et jalons, Références, Dépendances ; aucune rubrique d'un autre sujet, pas de bouton de
 *   création dans l'en-tête (on y ajuste les dates) ;
 * - revenir dans un espace rouvre la dernière rubrique qu'on y avait ouverte ;
 * - un espace d'une seule rubrique (méthode simple : « Budget et achats ») s'ouvre directement, sans sous-liste.
 */
import { expect, test } from '@playwright/test';
import { launch, sandbox } from './app';
import { ouvrirProjet, partie } from './helpers/espaces';
import { espaceProjet, ongletProjet, ongletsProjet, rubriqueProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';
import { fenetre } from './helpers/sm29-releves';

const CAPTURES = process.env.S6_CAPTURES;

test('S6 : huit espaces, seules les rubriques de l’espace ouvert', async () => {
  test.setTimeout(240_000);
  const { app, page } = await launch(sandbox());
  await fenetre(app, 1366, 768, 1);
  await page.getByLabel('Nom de l’Espace de travail').fill('Bureau Projets');
  await page.getByLabel('Votre nom').fill('Camille Martin');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Bureau Projets');
  const plusTard = page.getByRole('button', { name: 'Plus tard' });
  if (await plusTard.count()) await plusTard.first().click();
  const projet = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Refonte de l’intranet', code: 'INTRA', methodKey: 'builtin.phases', fields: {} });
  await appelPont(page, 'projects.create', { name: 'Migration de la messagerie', code: 'MSG', methodKey: 'builtin.simple', fields: {} });
  await appelPont(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Rédiger le cahier des charges', fields: {} }).catch(() => undefined);
  await page.reload();
  await partie(page, 'Ma journée');
  await ouvrirProjet(page, 'Refonte de l’intranet');

  const menu = page.getByRole('navigation', { name: 'Menu du projet' });
  await expect
    .poll(async () => (await ongletsProjet(page)).map((e) => e.famille))
    .toEqual(['Tableau de bord', 'Tâches', 'Planning', 'Risques et décisions', 'Réunions et communication', 'Budget et achats', 'Documents', 'Fiche projet']);
  const espaces = await ongletsProjet(page);
  expect(espaces.find((e) => e.famille === 'Planning')!.onglets).toEqual(['Planning', 'Étapes et jalons', 'Références du planning', 'Dépendances', 'Charge', 'Ressources', 'Lissage']);
  // Arrivée : le tableau de bord ; seules ses rubriques sont montrées.
  await expect(rubriqueProjet(page, 'Tableau de bord', { exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(menu.locator('[data-tab]')).toHaveText(['Tableau de bord', 'Points d’avancement']);
  if (CAPTURES) await page.screenshot({ path: `${CAPTURES}/s6-arrivee.png` });

  // Planning : seulement ce qui touche au planning ; dans l'en-tête, le seul « + Action » (ERG-06, choix du propriétaire du 21/12),
  // sans menu « Autre élément… ».
  await espaceProjet(page, 'Planning').click();
  await expect(espaceProjet(page, 'Planning')).toHaveAttribute('aria-current', 'true');
  await expect(menu.locator('[data-tab]')).toHaveText(['Planning', 'Étapes et jalons', 'Références du planning', 'Dépendances', 'Charge', 'Ressources', 'Lissage']);
  await expect(rubriqueProjet(page, 'Planning', { exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('[data-project-panel="view:planning"]')).toBeVisible();
  await expect(page.locator('.project-header .create-group').getByRole('button', { name: '+ Action' })).toBeVisible();
  await expect(page.locator('.project-header .create-group').getByTestId('create-other')).toHaveCount(0);
  await expect(rubriqueProjet(page, 'RAID', { exact: true })).toHaveCount(0);
  if (CAPTURES) await page.screenshot({ path: `${CAPTURES}/s6-planning.png` });

  // La dernière rubrique ouverte dans un espace est reprise en y revenant.
  await ongletProjet(page, 'Étapes et jalons');
  await ongletProjet(page, 'Registre des décisions');
  await expect(menu.locator('[data-tab]')).toHaveText(['RAID', 'Registre des décisions', 'Suivi des changements', 'Changements']);
  await espaceProjet(page, 'Planning').click();
  await expect(rubriqueProjet(page, 'Étapes et jalons')).toHaveAttribute('aria-current', 'page');

  // Méthode simple : « Budget et achats » n'a qu'une rubrique, ouverte directement, sans sous-liste.
  await partie(page, 'Ma journée');
  await ouvrirProjet(page, 'Migration de la messagerie');
  await espaceProjet(page, 'Budget et achats').click();
  await expect(espaceProjet(page, 'Budget et achats')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('[data-project-panel="tab:finance"]')).toBeVisible();
  await expect(menu.locator('.project-space-tabs')).toHaveCount(0);
  await app.close();
});
