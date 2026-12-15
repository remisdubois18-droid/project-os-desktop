/**
 * Chantier U, lot U3 (R-50 Q2, Q3 ; R-51 ; ADR-U1 v3), sur l'application réelle : « Mon travail » (retards,
 * décisions, réunions de la semaine) ; menu rangé par groupes (« Complet » par défaut) ; « Toutes les rubriques » et
 * « Aide » toujours en bas ; modèle « Essentiel » (rubriques retirées du menu mais dans « Toutes les rubriques ») ;
 * rubrique retirée puis remise ; retour au modèle ; « Mon travail » personnalisé ; tableau de bord personnalisé ;
 * disposition gardée après relance, avec l'écran d'arrivée choisi (« Projets », autre que le défaut « Mon travail », pour
 * prouver que l'arrivée personnelle est appliquée, MC75-UA-1) ; entrée « Réunions » vers la réunion choisie. Captures : `test-results/screens/u3-*`.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { addDays } from '../../src/core/domain/dates';
import { isoToday, launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';

const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });
const entry = (page: Page, name: string) => nav(page).getByRole('button', { name, exact: true });

test('personnalisation : Mon travail, menu rangé, modèles, Toutes les rubriques, tableau de bord, relance', async () => {
  const s = sandbox();
  const today = isoToday();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Personnalisation');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Perso'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();

  // UI-08 : sans disposition de menu enregistrée, le choix du modèle est proposé — trois modèles (A1 : « Personne
  // seule » conseillé pour débuter dans un espace individuel), aperçu des rubriques réelles de chaque modèle ; jamais
  // bloquant. « Complet » est choisi ici : le reste du parcours suppose le menu complet.
  const choix = page.getByTestId('menu-model-choice');
  await expect(choix).toBeVisible();
  await expect(choix.getByRole('button', { name: 'Choisir « Personne seule »' })).toBeVisible();
  await expect(choix.locator('[data-model]')).toHaveCount(3);
  await expect(choix.getByRole('button', { name: 'Choisir « Essentiel »' })).toBeVisible();
  await expect(choix.getByRole('button', { name: 'Choisir « Complet »' })).toBeVisible();
  await expect(choix.getByRole('button', { name: 'Décider plus tard' })).toBeVisible();
  await expect(choix).toContainText('Conseillé pour débuter');
  await expect(choix.locator('[data-model="personne-seule"]')).toContainText('Conseillé pour débuter');
  await expect(choix.locator('[data-model="essentiel"]')).toContainText('Mon travail');
  await expect(choix.locator('[data-model="complet"]')).toContainText('Méthodes');
  await shot(page, 'u3-00-choix-modele-menu', { hideNotifications: true });
  await choix.getByRole('button', { name: 'Choisir « Complet »' }).click();
  await expect(choix).toHaveCount(0);

  // Modèle « Complet » choisi : arrivée sur « Mon travail » (R-50 Q2, U-15), en tête du menu.
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await expect(page.getByText('Aucun projet pour l’instant')).toBeVisible();
  await expect(nav(page).locator('.sidebar-group-label', { hasText: 'Réglages' })).toBeVisible();
  for (const name of ['Mon travail', 'Projets', 'Réunions', 'Portefeuille', 'Méthodes', 'Journal', 'Toutes les rubriques', 'Aide']) await expect(entry(page, name)).toBeVisible();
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
  await page.getByRole('button', { name: 'Créer un autre type d’élément' }).click();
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

  await entry(page, 'Mon travail').click();
  await expect(page.locator('[data-cockpit="my-work-overdue"]')).toContainText('Relancer le fournisseur');
  await expect(page.locator('[data-cockpit="my-work-decisions"]')).toContainText('Choisir le prestataire');
  await expect(page.locator('[data-cockpit="my-work-meetings"]')).toContainText('Comité de suivi');
  await shot(page, 'u3-02-mon-travail', { hideNotifications: true });

  // Entrée « Réunions » : la réunion de la semaine ; elle ouvre la réunion dans son projet.
  await entry(page, 'Réunions').click();
  await expect(page.getByTestId('meetings-all')).toContainText('Comité de suivi');
  await page.getByTestId('meetings-all').getByRole('button', { name: /Comité de suivi/ }).click();
  await expect(page.locator('.meetings-meeting[data-meeting-ref="R-1"]')).toBeVisible();

  // Modèle « Essentiel » : « Méthodes » quitte le menu, reste dans « Toutes les rubriques ».
  await nav(page).getByRole('button', { name: 'Personnaliser le menu' }).click();
  await dialog.getByRole('button', { name: 'Essentiel', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(entry(page, 'Méthodes')).toHaveCount(0);
  await expect(entry(page, 'Toutes les rubriques')).toBeVisible();
  await expect(entry(page, 'Aide')).toBeVisible();
  await shot(page, 'u3-03-menu-essentiel', { hideNotifications: true });
  await entry(page, 'Toutes les rubriques').click();
  await page.getByLabel('Rechercher une rubrique').fill('Méth');
  const row = page.locator('.all-sections-row[data-section="studio"]');
  await expect(row).toContainText('Retirée de votre menu.');
  await shot(page, 'u3-04-toutes-les-rubriques', { hideNotifications: true });
  await row.getByRole('button', { name: 'Ouvrir' }).click();
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
  await entry(page, 'Toutes les rubriques').click();
  await page.locator('.all-sections-row[data-section="studio"]').getByRole('button', { name: 'Remettre dans mon menu' }).click();
  await expect(entry(page, 'Méthodes')).toBeVisible();

  // Retour au modèle par défaut (« Personne seule », A1) : « Journal » revient, sous « Réglages et outils » (ouvert par le harnais).
  await nav(page).getByRole('button', { name: 'Personnaliser le menu' }).click();
  await dialog.getByRole('button', { name: 'Revenir au modèle' }).click();
  await expect(entry(page, 'Journal')).toBeVisible();

  // Menu personnalisé : « Journal » retiré, groupe « Réglages et outils » renommé, arrivée sur « Projets » (autre que le défaut).
  await nav(page).getByRole('button', { name: 'Personnaliser le menu' }).click();
  await dialog.locator('li[data-entry="journal"]').getByLabel('Retirer du menu').check();
  await dialog.locator('fieldset[data-group="plus"]').getByLabel('Nom du groupe').fill('Outils');
  await dialog.locator('#menu-landing').selectOption({ label: 'Projets' });
  await shot(page, 'u3-05-personnaliser-le-menu', { hideNotifications: true });
  await dialog.getByRole('button', { name: 'Enregistrer le menu' }).click();
  await expect(dialog).toBeHidden();
  await expect(entry(page, 'Journal')).toHaveCount(0);
  await expect(nav(page).locator('.sidebar-group-label', { hasText: 'Outils' })).toBeVisible();

  // « Mon travail » personnalisé (après les modèles, qui remplacent aussi « Mon travail ») : propositions masquées.
  await entry(page, 'Mon travail').click();
  await page.getByRole('button', { name: 'Personnaliser', exact: true }).click();
  await page.getByTestId('my-work-customize').getByRole('checkbox', { name: 'Propositions à valider' }).uncheck();
  await page.getByRole('button', { name: 'Enregistrer la disposition' }).click();
  await expect(page.locator('[data-cockpit="my-work-proposals"]')).toHaveCount(0);
  await expect(page.locator('[data-cockpit="my-work-overdue"]')).toBeVisible();

  // Tableau de bord personnalisé : « Dernières modifications » masqué.
  await nav(page).getByRole('button', { name: 'Projet de démonstration' }).click();
  await ongletProjet(page, 'Tableau de bord');
  await page.getByRole('button', { name: 'Personnaliser le tableau de bord' }).click();
  await page.getByTestId('dashboard-customize').getByRole('checkbox', { name: 'Dernières modifications' }).uncheck();
  await page.getByRole('button', { name: 'Enregistrer le tableau de bord' }).click();
  await expect(page.locator('[data-personal="true"]')).toBeVisible();
  await expect(page.locator('[data-cockpit="activite"]')).toHaveCount(0);
  await expect(page.locator('[data-cockpit="retards"]')).toContainText('A-1');
  await shot(page, 'u3-06-tableau-de-bord-personnalise', { hideNotifications: true });

  // Aide toujours accessible.
  await entry(page, 'Aide').click();
  await expect(page.getByRole('heading', { name: 'Aide', exact: true })).toBeVisible();
  // État de vérification : l'annexe du guide affichée telle quelle (U-14).
  await page.getByRole('tab', { name: 'État de vérification' }).click();
  await expect(page.getByTestId('help-etats').locator('tr', { hasText: 'UC-01' })).toContainText('Windows non vérifié');
  await shot(page, 'u3-07-aide-etat-verification', { hideNotifications: true });

  // Relance : la disposition est gardée (menu, « Mon travail », tableau de bord).
  await app.close();
  ({ app, page } = await launch(s));
  // Arrivée personnelle appliquée : « Projets » (le défaut serait « Mon travail »).
  await expect(page.getByRole('heading', { name: 'Projets', exact: true })).toBeVisible();
  await expect(page.locator('.project-card', { hasText: 'Projet de démonstration' })).toBeVisible();
  await entry(page, 'Mon travail').click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await expect(page.locator('[data-cockpit="my-work-overdue"]')).toContainText('Relancer le fournisseur');
  await expect(entry(page, 'Journal')).toHaveCount(0);
  await expect(nav(page).locator('.sidebar-group-label', { hasText: 'Outils' })).toBeVisible();
  await expect(page.locator('[data-cockpit="my-work-proposals"]')).toHaveCount(0);
  await nav(page).getByRole('button', { name: 'Projet de démonstration' }).click();
  await expect(page.locator('[data-cockpit="activite"]')).toHaveCount(0);
  await app.close();
});
