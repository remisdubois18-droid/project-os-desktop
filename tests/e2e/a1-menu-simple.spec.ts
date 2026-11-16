/**
 * A1-MENU-SIMPLE sur l'application assemblée (UC-01, UC-02, UC-05, UC-28, UC-36) : lancé avec `depliages: false`, donc
 * sans le script du harnais qui ouvre « Plus » et « Autres façons de commencer » : c'est le **seul** essai qui prouve le
 * repliement réel. Menu « Personne seule » par défaut d'un espace individuel neuf, « Plus » replié puis ouvert,
 * « Toutes les rubriques », « Personnaliser le menu » (Complet puis retour au modèle), menu gardé après relance,
 * accueil replié, espace d'équipe en « Complet ». Captures : `test-results/screens/a1-*`.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, passerEnEquipe, sandbox, shot } from './app';

const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });
const entry = (page: Page, name: string) => nav(page).getByRole('button', { name, exact: true });
const plus = (page: Page) => nav(page).locator('details.sidebar-more');

const DIRECTES = ['Mon travail', 'Projets', 'Réunions', 'Enregistrements', 'Modèles de documents', 'Méthodes', 'Sauvegarde et restauration'];
const SOUS_PLUS = [
  'Portefeuille',
  'Formats pris en charge',
  'Dossier des documents',
  'Disques montés dans un dossier', // D233 : rubrique rangée sous « Plus », juste après « Dossier des documents »
  'Partage de projets', // F2 : rubrique rangée sous « Plus », juste après « Disques montés dans un dossier »
  'Mes jours de travail', // CAL-c : rubrique rangée sous « Plus », juste après « Partage de projets »
  'Mise en place de l’équipe',
  'Membres et rôles',
  'Point de synchronisation',
  'Point sur ce poste',
  'Packs d’éléments',
  'Extensions',
  'Connecteurs',
  'Fournisseurs',
  'Import',
  'Journal',
  'Coffre des secrets',
];

async function creerEspace(page: Page, s: { workspaces: string }, nom: string): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill(nom);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, nom));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
}

test('menu « Personne seule », « Plus » replié, accueil replié, menu gardé après relance', async () => {
  const s = sandbox();
  let { app, page } = await launch(s, { depliages: false });

  // Accueil : « Autres façons de commencer » est fermé, avec sa ligne d'explication ; rien n'est dedans tant qu'il est fermé.
  await expect(page.getByRole('heading', { name: 'Autres façons de commencer' })).toBeVisible();
  const accueil = page.locator('details.welcome-more');
  await expect(accueil).not.toHaveAttribute('open', /.*/);
  await expect(accueil.locator('.welcome-more-hint')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Rejoindre une équipe…' })).toBeHidden();
  await shot(page, 'a1-01-accueil-replie');
  await page.getByRole('heading', { name: 'Autres façons de commencer' }).click();
  await expect(accueil).toHaveAttribute('open', '');
  await expect(page.getByRole('button', { name: 'Rejoindre une équipe…' })).toBeVisible();
  await expect(page.getByText('Voir et régler les accès secrets (mots de passe, clés) gardés sur ce poste.')).toBeVisible();
  await shot(page, 'a1-02-accueil-deplie');

  await creerEspace(page, s, 'Seule');

  // Premier choix : trois modèles, « Personne seule » conseillé pour débuter.
  const choix = page.getByTestId('menu-model-choice');
  await expect(choix).toBeVisible();
  await expect(choix.locator('[data-model]')).toHaveCount(3);
  await expect(choix.locator('[data-model="personne-seule"]')).toContainText('Conseillé pour débuter');
  await expect(choix.locator('[data-model="essentiel"]')).not.toContainText('Conseillé pour débuter');
  await shot(page, 'a1-03-premier-choix', { hideNotifications: true });
  await choix.getByRole('button', { name: 'Décider plus tard' }).click();

  // Menu par défaut : exactement les sept rubriques, plus « Plus » replié ; les quatorze autres n'y sont pas visibles.
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  for (const nom of DIRECTES) await expect(entry(page, nom)).toBeVisible();
  await expect(plus(page)).toHaveCount(1);
  await expect(plus(page)).not.toHaveAttribute('open', /.*/);
  await expect(plus(page).locator('summary')).toHaveText('Plus');
  for (const nom of SOUS_PLUS) await expect(entry(page, nom)).toBeHidden();
  await expect(nav(page).locator('.sidebar-group-entries .nav-item:visible')).toHaveCount(DIRECTES.length);
  await expect(page.getByText('Vous êtes :')).toBeVisible();
  await shot(page, 'a1-04-menu-replie', { hideNotifications: true });

  // « Plus » ouvert : les quatorze autres rubriques, atteignables d'un clic.
  await plus(page).locator('summary').click();
  for (const nom of SOUS_PLUS) await expect(entry(page, nom)).toBeVisible();
  await shot(page, 'a1-05-menu-deplie', { hideNotifications: true });
  await entry(page, 'Journal').click();
  await expect(page.getByRole('heading', { name: 'Journal', exact: true })).toBeVisible();

  // « Toutes les rubriques » les liste toutes (sauf elle-même) : 7 + 17 + Aide.
  await entry(page, 'Toutes les rubriques').click();
  await expect(page.getByTestId('all-sections').locator('.all-sections-row')).toHaveCount(DIRECTES.length + SOUS_PLUS.length + 1);
  await expect(page.locator('.all-sections-row[data-section="vault"]')).toBeVisible();
  await shot(page, 'a1-06-toutes-les-rubriques', { hideNotifications: true });

  // « Personnaliser le menu » : « Complet » (plus de « Plus »), puis « Revenir au modèle » ramène « Personne seule ».
  const dialog = page.getByRole('dialog');
  await nav(page).getByRole('button', { name: 'Personnaliser le menu' }).click();
  await expect(dialog.getByRole('button', { name: 'Personne seule', exact: true })).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Proposer ce menu à l’équipe' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Complet', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(plus(page)).toHaveCount(0);
  await expect(entry(page, 'Portefeuille')).toBeVisible();
  await nav(page).getByRole('button', { name: 'Personnaliser le menu' }).click();
  await dialog.getByRole('button', { name: 'Revenir au modèle' }).click();
  await expect(plus(page)).toHaveCount(1);
  await expect(plus(page)).not.toHaveAttribute('open', /.*/);

  // Aide : le nouvel onglet est ouvert d'emblée quand on vient d'une rubrique qui y correspond.
  await entry(page, 'Méthodes').click();
  await entry(page, 'Aide').click();
  await expect(page.getByRole('tab', { name: 'Les fonctions principales' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('help-fonctions').getByRole('button', { name: 'Y aller' })).toHaveCount(8); // 8 sujets depuis AIDE-T6-T10 (D-120)
  await shot(page, 'a1-07-aide-fonctions', { hideNotifications: true });
  await page.getByTestId('help-fonctions').locator('[data-topic="modeles"]').getByRole('button', { name: 'Y aller' }).click();
  await expect(page.getByRole('heading', { name: 'Modèles de documents', exact: true })).toBeVisible();

  // Choix gardé après relance : « Essentiel » enregistré, pas de « Plus ».
  await nav(page).getByRole('button', { name: 'Personnaliser le menu' }).click();
  await dialog.getByRole('button', { name: 'Essentiel', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(plus(page)).toHaveCount(0);
  await app.close();
  ({ app, page } = await launch(s, { depliages: false }));
  await expect(entry(page, 'Mon travail')).toBeVisible();
  await expect(plus(page)).toHaveCount(0);
  await expect(entry(page, 'Méthodes')).toHaveCount(0);
  await expect(entry(page, 'Projets')).toBeVisible();
  await app.close();
});

test('espace d’équipe : menu « Complet », sans « Plus », sans « Personne seule » proposé', async () => {
  const s = sandbox();
  const { app, page } = await launch(s, { depliages: false });
  await creerEspace(page, s, 'Equipe');
  await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' }).click();
  await plus(page).locator('summary').click();
  await entry(page, 'Membres et rôles').click();
  await passerEnEquipe(page);

  // Menu par défaut d'un espace d'équipe : « Complet », rangé comme avant, rien de replié.
  await expect(plus(page)).toHaveCount(0);
  for (const nom of ['Portefeuille', 'Méthodes', 'Journal', 'Membres et rôles', 'Fournisseurs']) await expect(entry(page, nom)).toBeVisible();
  await expect(nav(page).locator('.sidebar-group-label', { hasText: 'Équipe' })).toBeVisible();
  await shot(page, 'a1-08-equipe-menu-complet', { hideNotifications: true });
  await nav(page).getByRole('button', { name: 'Personnaliser le menu' }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Personne seule', exact: true })).toHaveCount(0);
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Complet', exact: true })).toBeVisible();
  await app.close();
});
