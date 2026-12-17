/**
 * Chantier U, lot U3 (R-50 Q2, Q3 ; ADR-U1 v3) ; D-348, sur l'application réelle : « Mon travail » (retards, décisions,
 * réunions de la semaine) à l'arrivée, dans « Ma journée » ; entrée « Réunions » du portefeuille vers la réunion choisie ;
 * « Mon travail » personnalisé ; tableau de bord personnalisé ; « Aide » toujours en bas ; disposition gardée après relance,
 * arrivée toujours sur « Mon travail ». Le menu n'est plus personnalisable (D-348 : cinq parties fixes). Captures :
 * `test-results/screens/u3-*`.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { addDays } from '../../src/core/domain/dates';
import { isoToday, launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';


test('personnalisation : Mon travail, réunions, tableau de bord, relance', async () => {
  const s = sandbox();
  const today = isoToday();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Personnalisation');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Perso'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();

  // D-348 : arrivée sur « Mon travail », dans « Ma journée » ; aucun choix de menu demandé.
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await expect(page.getByTestId('menu-model-choice')).toHaveCount(0);
  await expect(page.getByText('Aucun projet pour l’instant')).toBeVisible();
  await page.mouse.move(1200, 780);
  await shot(page, 'u3-01-mon-travail-vide', { hideNotifications: true });

  // Un projet avec une action en retard, une décision et une réunion dans la semaine.
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Continuer' }).click();
  await dialog.getByLabel('Nom du projet').fill('Projet de démonstration');
  await dialog.getByRole('button', { name: 'Créer le projet' }).click();
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill('Relancer le fournisseur');
  await dialog.getByLabel('Échéance').fill(addDays(today, -2));
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'Autre… : créer un autre type d’élément' }).click();
  await page.getByRole('menuitem', { name: 'Décision' }).click();
  await dialog.getByLabel('Titre').fill('Choisir le prestataire');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  await dialog.getByLabel('Objet').fill('Comité de suivi');
  await dialog.getByLabel('Date de la réunion').fill(addDays(today, 2));
  await dialog.getByRole('button', { name: 'Planifier' }).click();
  await expect(dialog).toBeHidden();

  await rubrique(page, 'Mon travail');
  await expect(page.locator('[data-cockpit="my-work-overdue"]')).toContainText('Relancer le fournisseur');
  await expect(page.locator('[data-cockpit="my-work-decisions"]')).toContainText('Choisir le prestataire');
  await expect(page.locator('[data-cockpit="my-work-meetings"]')).toContainText('Comité de suivi');
  await shot(page, 'u3-02-mon-travail', { hideNotifications: true });

  // Entrée « Réunions » : la réunion de la semaine ; elle ouvre la réunion dans son projet.
  await rubrique(page, 'Réunions');
  await expect(page.getByTestId('meetings-all')).toContainText('Comité de suivi');
  await page.getByTestId('meetings-all').getByRole('button', { name: /Comité de suivi/ }).click();
  await expect(page.locator('.meetings-meeting[data-meeting-ref="R-1"]')).toBeVisible();

  // « Mon travail » personnalisé : propositions masquées.
  await rubrique(page, 'Mon travail');
  await page.getByRole('button', { name: 'Personnaliser', exact: true }).click();
  await page.getByTestId('my-work-customize').getByRole('checkbox', { name: 'Propositions à valider' }).uncheck();
  await page.getByRole('button', { name: 'Enregistrer la disposition' }).click();
  await expect(page.locator('[data-cockpit="my-work-proposals"]')).toHaveCount(0);
  await expect(page.locator('[data-cockpit="my-work-overdue"]')).toBeVisible();

  // Tableau de bord personnalisé : « Dernières modifications » masqué.
  await rubrique(page, 'Projet de démonstration');
  await ongletProjet(page, 'Tableau de bord');
  await page.getByRole('button', { name: 'Personnaliser le tableau de bord' }).click();
  await page.getByTestId('dashboard-customize').getByRole('checkbox', { name: 'Dernières modifications' }).uncheck();
  await page.getByRole('button', { name: 'Enregistrer le tableau de bord' }).click();
  await expect(page.locator('[data-personal="true"]')).toBeVisible();
  await expect(page.locator('[data-cockpit="activite"]')).toHaveCount(0);
  await expect(page.locator('[data-cockpit="retards"]')).toContainText('A-1');
  await shot(page, 'u3-06-tableau-de-bord-personnalise', { hideNotifications: true });

  // Aide toujours accessible.
  await rubrique(page, 'Aide');
  await expect(page.getByRole('heading', { name: 'Aide', exact: true })).toBeVisible();
  // État de vérification : l'annexe du guide affichée telle quelle (U-14).
  await page.getByRole('tab', { name: 'État de vérification' }).click();
  await expect(page.getByTestId('help-etats').locator('tr', { hasText: 'UC-01' })).toContainText('vérifié (Linux)');
  // D-380 : la mention Windows est écrite une fois pour toutes les lignes, au-dessus du tableau.
  await expect(page.getByTestId('help-etats')).toContainText('« Windows non vérifié » vaut pour toutes les lignes');
  await shot(page, 'u3-07-aide-etat-verification', { hideNotifications: true });

  // Relance : la disposition est gardée (« Mon travail », tableau de bord) ; arrivée sur « Mon travail ».
  await app.close();
  ({ app, page } = await launch(s));
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await expect(page.locator('[data-cockpit="my-work-overdue"]')).toContainText('Relancer le fournisseur');
  await expect(page.locator('[data-cockpit="my-work-proposals"]')).toHaveCount(0);
  await rubrique(page, 'Projet de démonstration');
  await expect(page.locator('[data-cockpit="activite"]')).toHaveCount(0);
  await app.close();
});
