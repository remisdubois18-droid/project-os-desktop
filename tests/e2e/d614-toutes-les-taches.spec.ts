/**
 * D-614 — « Toutes les tâches » : un Kanban pour les tâches de tous les projets, sur l'application assemblée. Le déplacement change le vrai
 * statut dans le projet, avec ses règles ; un changement fait ailleurs s'y voit tout seul.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';
import { METHOD_LIBRARY } from '../../src/core/methods/library';

const CAPTURES = process.env.D614_CAPTURES;
const photo = async (page: Page, nom: string) => {
  if (CAPTURES) await page.screenshot({ path: join(CAPTURES, `${nom}.png`) });
};
const jour = (delta: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + delta);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

test('le Kanban de tous les projets suit les règles de chaque projet et reste lié à leurs vues', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1440, 900));
  await page.getByLabel('Nom de l’espace').fill('Essai');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Essai'));
  await page.getByLabel('Votre nom').fill('Camille Martin');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Essai');
  await appelPont(page, 'methods.importDefinition', { definition: METHOD_LIBRARY.map((e) => e.definition).filter((d) => d.key === 'pret.flux').at(-1)! });
  const projet = async (name: string, code: string | undefined, methodKey: string) => (await appelPont<{ id: string }>(page, 'projects.create', { name, ...(code ? { code } : {}), methodKey, fields: {} })).id;
  const site = await projet('Nouveau site', 'SITE', 'builtin.simple');
  const paie = await projet('Paie 2027', 'PAIE', 'builtin.phases');
  const support = await projet('Support utilisateurs', 'SUPP', 'pret.flux');
  const idees = await projet('Idées en vrac', 'IDEE', 'builtin.board');
  const demenagement = await projet('Déménagement', undefined, 'builtin.blank');
  const tache = async (projectId: string, typeKey: string, title: string, fields: Record<string, unknown> = {}) => (await appelPont<{ id: string }>(page, 'items.create', { projectId, typeKey, title, fields })).id;
  const pages = await tache(site, 'action', 'Rédiger les pages', { responsable: 'Camille Martin', echeance: jour(3) });
  const contrats = await tache(paie, 'action', 'Reprendre les contrats', { responsable: 'Nadia Benali', echeance: jour(-2) });
  const postes = await tache(support, 'carte', 'Remplacer les postes');
  const salon = await tache(idees, 'carte', 'Visiter un salon', { echeance: jour(6) });
  await tache(demenagement, 'action', 'Réserver le camion');
  const etat = async (id: string) => (await appelPont<{ state: string | null }>(page, 'items.get', { id })).state;

  await rubrique(page, 'Toutes les tâches');
  const main = page.locator('main');
  await expect(main.getByRole('heading', { name: 'Toutes les tâches', level: 1 })).toBeVisible();
  const colonne = (nom: string): Locator => main.getByRole('region', { name: `Colonne ${nom}`, exact: true });
  const carte = (titre: string): Locator => main.locator('.kanban-card', { hasText: titre });

  // Cinq méthodes sur un même tableau, chaque projet reconnaissable ; un projet sans code montre son nom.
  await expect(main.locator('.kanban-card')).toHaveCount(5);
  await expect(carte('Rédiger les pages').locator('.project-code')).toHaveText('SITE');
  await expect(carte('Réserver le camion').locator('.project-code')).toHaveText('Déménagement');
  await expect(colonne('Sans statut')).toContainText('Visiter un salon');
  await expect(carte('Reprendre les contrats')).toContainText(/\d+ jours? de travail de retard|En retard/);
  await photo(page, 'kanban');

  // Glisser : le vrai statut change, puis « Annuler ».
  await carte('Rédiger les pages').dragTo(colonne('En cours'));
  await expect(colonne('En cours')).toContainText('Rédiger les pages');
  await expect.poll(() => etat(pages)).toBe('en_cours');
  await page.getByRole('button', { name: 'Annuler', exact: true }).first().click();
  await expect(colonne('À faire')).toContainText('Rédiger les pages');

  // Au clavier : la carte garde le focus dans sa nouvelle colonne.
  await carte('Rédiger les pages').locator('.kanban-card-open').focus();
  await page.keyboard.press('Alt+ArrowRight');
  await expect(colonne('En cours')).toContainText('Rédiger les pages');
  await expect(carte('Rédiger les pages').locator('.kanban-card-open')).toBeFocused();

  // Deux statuts du projet dans la même colonne : la personne choisit.
  const depart = await etat(postes);
  await carte('Remplacer les postes').dragTo(colonne('En cours'));
  const fenetre = page.getByRole('dialog');
  await expect(fenetre).toContainText('plusieurs statuts');
  expect(await etat(postes)).toBe(depart);
  await photo(page, 'choix-du-statut');
  await fenetre.getByRole('button', { name: 'En cours', exact: true }).click();
  await expect(colonne('En cours')).toContainText('Remplacer les postes');

  // Méthode sans statut « bloqué » : la carte reste, avec la raison.
  await carte('Réserver le camion').dragTo(colonne('Bloqué'));
  await expect(page.getByText('n’a pas de statut pour la colonne « Bloqué »')).toBeVisible();
  await expect(colonne('À faire')).toContainText('Réserver le camion');

  // Le menu de la carte n'offre que les colonnes de sa méthode ; au clavier, les autres sont sautées.
  await carte('Réserver le camion').hover();
  await carte('Réserver le camion').getByTestId('kanban-card-menu').click();
  await page.getByTestId('kanban-card-menu-move').click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Bloqué', exact: true })).toHaveCount(0);
  await page.getByRole('dialog').getByRole('button', { name: 'Terminé', exact: true }).click();
  await expect(colonne('Terminé')).toContainText('Réserver le camion');
  await expect(carte('Réserver le camion').locator('.kanban-card-open')).toBeFocused();
  await page.keyboard.press('Alt+ArrowLeft');
  await expect(colonne('À faire')).toContainText('Réserver le camion');

  // Carte sans statuts : sa case « Terminé ».
  await carte('Visiter un salon').dragTo(colonne('Terminé'));
  await expect(colonne('Terminé')).toContainText('Visiter un salon');
  expect((await appelPont<{ done: { itemId: string }[] }>(page, 'board.getDone', { projectId: idees })).done.map((r) => r.itemId)).toEqual([salon]);
  await carte('Visiter un salon').dragTo(colonne('Sans statut'));
  await expect(colonne('Sans statut')).toContainText('Visiter un salon');

  // Projet où déplacer une carte ne change pas son statut : elle reste en place.
  await appelPont(page, 'board.setStatusChoice', { projectId: paie, followsStatus: false });
  await carte('Reprendre les contrats').dragTo(colonne('En cours'));
  await expect(page.getByText('c’est le choix du chef de projet')).toBeVisible();
  expect(await etat(contrats)).toBe('a_faire');

  // Un changement fait ailleurs se voit sans rien relancer.
  await tache(site, 'action', 'Arrivée d’ailleurs');
  await expect(colonne('À faire')).toContainText('Arrivée d’ailleurs');

  // Filtres et rangement par projet.
  await main.getByLabel('Responsable', { exact: true }).selectOption('Nadia Benali');
  await expect(main.locator('.kanban-card')).toHaveCount(1);
  await main.getByRole('button', { name: 'Tout montrer' }).click();
  await main.getByLabel('Ranger par projet').check();
  await expect(main.getByRole('heading', { name: /Paie 2027/, level: 2 })).toBeVisible();
  // Noms des colonnes écrits une seule fois, en vue pendant le défilement.
  await expect(main.locator('.all-tasks-columns')).toBeVisible();
  // Plus rien de bloqué ici : « Bloqué » n’est pas en rouge.
  await expect(main.locator('.all-tasks-columns > .is-blocking')).toHaveCount(0);
  await photo(page, 'par-projet');
  await main.getByLabel('Ranger par projet').uncheck();

  // La fiche s'ouvre dans son projet et se referme ici ; le Kanban du projet dit le même statut.
  await carte('Rédiger les pages').locator('.kanban-card-open').click();
  const fiche = page.getByRole('dialog');
  await expect(fiche.getByRole('heading', { name: /Rédiger les pages/ }).first()).toBeVisible();
  await fiche.getByRole('button', { name: 'Fermer', exact: true }).last().click();
  await expect(main.getByRole('heading', { name: 'Toutes les tâches', level: 1 })).toBeVisible();
  await expect(carte('Rédiger les pages').locator('.kanban-card-open')).toBeFocused();
  await ouvrirProjet(page, 'Nouveau site');
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(main.getByRole('region', { name: 'Colonne En cours', exact: true })).toContainText('Rédiger les pages');
  await app.close();
});
