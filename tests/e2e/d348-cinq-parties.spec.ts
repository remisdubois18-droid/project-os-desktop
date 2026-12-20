/**
 * D-348 sur l'application assemblée : cinq parties choisies en haut de l'écran (Ma journée, Portefeuille, Projet, Studio,
 * Paramètres), un menu de gauche propre à chacune, le menu du projet ouvert rangé en huit espaces (S6, D-443), le
 * choix d'un projet, la reprise du dernier écran de chaque partie dans la session, « Aide » sans changer de partie,
 * arrivée sur « Mon travail » après relance. Lancé avec `depliages: false` (sans le script du harnais qui ouvre
 * « Autres façons de commencer ») : c'est aussi l'essai qui prouve le repliement réel de l'accueil. Captures :
 * `test-results/screens/d348-*`.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot, optionsCreation } from './app';
import { ongletProjet, ongletsProjet, rubriqueProjet } from './helpers/onglets-projet';
import { partie, rubrique, nouveauProjet } from './helpers/espaces';

const parties = (page: Page) => page.getByRole('navigation', { name: 'Parties de l’application' });
const menuPartie = (page: Page) => page.locator('[data-space-menu]');
const entrees = (page: Page) => menuPartie(page).locator('button.nav-item .nav-label');
const partieOuverte = (page: Page) => parties(page).locator('[aria-current="true"]');

/** Rubriques de chaque partie, dans l'ordre du menu (`src/core/ui/spaces.ts`). */
const MENUS: Record<'Ma journée' | 'Portefeuille' | 'Studio' | 'Paramètres', string[]> = {
  'Ma journée': ['Mon travail', 'Assistant IA'],
  Portefeuille: ['Projets', 'Demandes', 'Portefeuille', 'Registre des décisions', 'Liste des personnes', 'Réunions', 'Enregistrements'],
  Studio: ['Méthodes', 'Modèles de documents'],
  Paramètres: [
    'Sauvegarde et restauration',
    'Apparence',
    'Mes jours de travail',
    'Mots de passe',
    'Mises à jour',
    'Services d’IA',
    'Connecteurs',
    'Import',
    'Extensions',
    'Partage de projets',
    'Dossier des documents',
    'Dossiers à autoriser',
    'Types de fichiers lus',
    'Journal',
  ],
};

test('cinq parties, menu de chaque partie, menu du projet, reprise du dernier écran, relance', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  let { app, page } = await launch(s, { depliages: false });

  // Accueil : « Autres façons de commencer » est fermé, avec sa ligne d'explication ; ouvert au clic.
  // S1 (D-431) : elles sont rangées sous « J’ai déjà un espace ou une sauvegarde », replié lui aussi.
  await expect(page.getByRole('heading', { name: 'Autres façons de commencer' })).toBeHidden();
  await page.getByText('J’ai déjà un espace ou une sauvegarde').click();
  const accueil = page.locator('details[data-welcome-actions]');
  await expect(page.getByRole('heading', { name: 'Autres façons de commencer' })).toBeVisible();
  await expect(accueil).not.toHaveAttribute('open', /.*/);
  await expect(accueil.locator('.welcome-more-hint')).toBeVisible();
  await page.getByRole('heading', { name: 'Autres façons de commencer' }).click();
  await expect(accueil).toHaveAttribute('open', '');

  await page.getByLabel('Nom de l’espace').fill('Cinq parties');
  await optionsCreation(page);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'CinqParties'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();

  // Arrivée : « Mon travail », dans « Ma journée » ; aucun choix de menu demandé.
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await expect(page.getByTestId('menu-model-choice')).toHaveCount(0);
  await expect(parties(page).getByRole('listitem').getByRole('button')).toHaveText(['Ma journée', 'Portefeuille', 'Projet', 'Studio', 'Paramètres']);
  await expect(partieOuverte(page)).toHaveText('Ma journée');
  await expect(page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Personnaliser le menu' })).toHaveCount(0);
  await shot(page, 'd348-01-ma-journee', { hideNotifications: true });

  // Chaque partie : exactement ses rubriques ; « Aide » toujours en bas.
  for (const [nom, attendu] of Object.entries(MENUS) as [keyof typeof MENUS, string[]][]) {
    await partie(page, nom);
    if (nom === 'Paramètres') {
      // Audit du 18/12/2026 (C3, PAR-T02) : « Avancé » est replié ; huit rubriques visibles, les six autres au clic.
      const avance = menuPartie(page).getByRole('button', { name: 'Avancé' });
      await expect(avance).toHaveAttribute('aria-expanded', 'false');
      await expect(menuPartie(page).locator('button.nav-item:visible .nav-label')).toHaveText(attendu.slice(0, 8));
      await avance.click();
      await expect(avance).toHaveAttribute('aria-expanded', 'true');
    }
    await expect(entrees(page)).toHaveText(attendu);
    await expect(page.locator('.sidebar-bottom').getByRole('button', { name: 'Aide', exact: true })).toBeVisible();
    if (nom === 'Studio') await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
    if (nom !== 'Ma journée') await shot(page, `d348-02-${nom === 'Paramètres' ? 'parametres' : nom.toLowerCase()}`, { hideNotifications: true });
  }

  // Le thème (ancien réglage de « Personnaliser le menu ») : rubrique « Apparence » des paramètres, appliqué tout de suite.
  await rubrique(page, 'Apparence');
  await page.getByTestId('appearance-page').getByRole('radio', { name: 'Sombre', exact: true }).check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByTestId('appearance-page').getByRole('radio', { name: 'Clair', exact: true }).check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  // « Projet » sans projet : le choix d'un projet (aucun projet actif).
  await partie(page, 'Projet');
  await expect(page.getByRole('heading', { name: 'Choisir un projet', exact: true })).toBeVisible();
  await expect(page.getByText('Aucun projet actif.', { exact: false }).first()).toBeVisible();

  // Création depuis « Tous les projets » (portefeuille) : le projet s'ouvre dans « Projet », avec son menu.
  await page.getByRole('button', { name: 'Tous les projets' }).click();
  await expect(partieOuverte(page)).toHaveText('Portefeuille');
  await nouveauProjet(page);
  const assistant = page.getByRole('dialog', { name: /Nouveau projet/ });
  await assistant.getByRole('button', { name: 'Continuer' }).click();
  await assistant.getByLabel('Nom du projet').fill('Refonte du portail');
  await assistant.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Refonte du portail/ })).toBeVisible();
  await expect(partieOuverte(page)).toHaveText('Projet');
  await expect(page.locator('.project-menu-head')).toContainText('Refonte du portail');
  // S6 (D-443) : le menu du projet montre huit espaces (remplace Piloter / Gouverner / Produire).
  await expect.poll(async () => (await ongletsProjet(page)).map((f) => f.famille)).toEqual(['Tableau de bord', 'Tâches', 'Planning', 'Risques et décisions', 'Réunions et communication', 'Budget et achats', 'Documents', 'Fiche projet']);
  await expect(rubriqueProjet(page, 'Tableau de bord')).toHaveAttribute('aria-current', 'page');
  // Plus de barre d'onglets ni de menu « Plus » dans la page du projet.
  await expect(page.getByRole('tablist', { name: 'Rubriques du projet' })).toHaveCount(0);
  await shot(page, 'd348-03-projet-menu', { hideNotifications: true });

  // Reprise du dernier écran de chaque partie : RAID du projet, puis Studio, puis retour au projet sur RAID.
  await ongletProjet(page, 'Risques et points ouverts', { exact: true });
  await expect(page).toHaveTitle(/^Refonte du portail — Cinq parties — Project OS$/);
  await rubrique(page, 'Modèles de documents');
  await expect(partieOuverte(page)).toHaveText('Studio');
  await partie(page, 'Projet');
  await expect(page.getByRole('heading', { name: /Refonte du portail/ })).toBeVisible();
  await expect(rubriqueProjet(page, 'Risques et points ouverts', { exact: true })).toHaveAttribute('aria-current', 'page');
  await partie(page, 'Studio');
  await expect(page.getByRole('heading', { name: 'Modèles de documents', exact: true })).toBeVisible();

  // « Aide » ne change pas de partie.
  await rubrique(page, 'Aide');
  await expect(page.getByRole('heading', { name: 'Aide', exact: true })).toBeVisible();
  await expect(partieOuverte(page)).toHaveText('Studio');

  // « Changer de projet » : le choix d'un projet, qui liste le projet actif.
  await partie(page, 'Projet');
  await page.locator('.project-menu-head').getByRole('button', { name: 'Changer de projet' }).click();
  await expect(page.getByRole('heading', { name: 'Choisir un projet', exact: true })).toBeVisible();
  await page.locator('.project-choice-list').getByRole('button', { name: /Refonte du portail/ }).click();
  await expect(page.getByRole('heading', { name: /Refonte du portail/ })).toBeVisible();

  // Projets en cours, depuis « Ma journée ».
  await partie(page, 'Ma journée');
  await expect(page.locator('[data-space-menu] .sidebar-sub').getByRole('button', { name: 'Refonte du portail' })).toBeVisible();

  // Relance : arrivée sur « Mon travail », dans « Ma journée ».
  await app.close();
  ({ app, page } = await launch(s, { depliages: false }));
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await expect(partieOuverte(page)).toHaveText('Ma journée');
  await app.close();
});
