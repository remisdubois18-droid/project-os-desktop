/**
 * Premier écran (F1, constats UI-R01 et UX-R01 de l'audit du 2026-12-17) : l'information utile sans défiler.
 * Sur un projet de la Méthode par phases peuplé, à 1366×768 puis 1920×1080, en clair et en sombre :
 * - le contenu des rubriques Actions et Kanban commence au plus à 200 px du haut de la fenêtre (audit : 285 et 325 px à 1366×768) ;
 * - le diagramme de Gantt aussi au plus à 200 px (audit : 619 px) : l'annonce d'un geste (« A-3 déplacé… Annuler ») flotte en bas du
 *   diagramme au lieu de réserver une ligne au-dessus (UI-R01, suite de F1) ;
 * - aucune ligne d'outils ne porte un bouton seul (plus de ligne « Exporter… » à part au-dessus des vues) ;
 * - l'aide du planning est repliée et se déplie ;
 * - « Créer une sauvegarde… » est visible sans défiler ; à l'accueil, « Créer l'espace » aussi.
 * Captures et mesures : `test-results/f1-premier-ecran/`.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, partie, rubrique } from './helpers/espaces';
import { appelPont } from './helpers/pont';
import { fenetre } from './helpers/sm29-releves';

import { autresGestes } from './helpers/autres-gestes';
interface Item { id: string; ref: string; rev: number }

const SORTIE = join(process.cwd(), 'test-results', 'f1-premier-ecran');
const LIMITE = 200;
const LIMITE_GANTT = 200;

function jourDuMois(jour: number): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(Math.min(jour, 28)).padStart(2, '0')}`;
}

/** Haut (px depuis le haut de la fenêtre) du premier élément visible du sélecteur. */
async function haut(page: Page, selecteur: string): Promise<number> {
  const l = page.locator(selecteur).first();
  await expect(l).toBeVisible();
  const b = await l.boundingBox();
  return Math.round(b!.y);
}

/** Lignes d'outils (barre de vue, ligne du filtre) qui ne portent qu'un seul bouton et rien d'autre. */
async function lignesAUnBouton(page: Page): Promise<string[]> {
  return page.evaluate(`(() => {
    const out = [];
    for (const row of document.querySelectorAll('[data-project-panel] .view-toolbar, [data-project-panel] .kanban-filter-row')) {
      if (row.getBoundingClientRect().height === 0 || getComputedStyle(row).display === 'contents') continue;
      const controls = Array.from(row.querySelectorAll('button, input, select, a[href]')).filter((e) => e.getBoundingClientRect().height > 0);
      const texte = (row.innerText || '').trim();
      if (controls.length === 1 && texte === (controls[0].innerText || '').trim()) out.push(texte);
    }
    return out;
  })()`);
}

async function theme(page: Page, t: 'light' | 'dark') {
  await page.evaluate(`document.documentElement.setAttribute('data-theme', '${t}')`);
  await page.waitForTimeout(100); // attente voulue : redessin des composants qui suivent `data-theme`, avant la capture
}

async function stable(page: Page) {
  await expect(page.locator('.spinner')).toHaveCount(0, { timeout: 15_000 });
  await page.waitForTimeout(300); // attente voulue : rendus qui suivent le chargement, sans signe commun aux écrans
}

const mesures: Record<string, unknown> = {};

async function capturer(page: Page, nom: string) {
  for (const t of ['light', 'dark'] as const) {
    await theme(page, t);
    await page.screenshot({ path: join(SORTIE, `${nom}-${t === 'light' ? 'clair' : 'sombre'}.png`) });
  }
  await theme(page, 'light');
}

async function rubriquesDuProjet(app: ElectronApplication, page: Page, largeur: number, hauteur: number) {
  await fenetre(app, largeur, hauteur, 1);
  const taille = `${largeur}x${hauteur}`;

  await ongletProjet(page, 'Actions', { exact: true });
  await stable(page);
  // D-452 : l'avertissement « dossier profond » (Windows, dossier d'espace de plus de 90 signes) décale tout le contenu
  // d'environ 85 px ; il ne doit pas paraître ici (dossier des parcours court : scripts/run-e2e.mjs).
  expect(await page.locator('[data-deep-folder]').count(), 'avertissement « dossier profond » affiché : dossier des parcours trop long').toBe(0);
  const actions = await haut(page, '[data-project-panel] .table-wrap');
  mesures[`actions-${taille}`] = actions;
  expect.soft(actions, `Actions ${taille} : haut du tableau`).toBeLessThanOrEqual(LIMITE);
  expect.soft(await lignesAUnBouton(page), `Actions ${taille}`).toEqual([]);
  await capturer(page, `actions-${taille}`);

  await ongletProjet(page, 'Kanban', { exact: true });
  await stable(page);
  // Haut de la première colonne (le cadre qui porte l'en-tête de colonne).
  const kanban = await haut(page, '[data-project-panel] .kanban-col-header >> xpath=..');
  mesures[`kanban-${taille}`] = kanban;
  expect.soft(kanban, `Kanban ${taille} : haut des colonnes`).toBeLessThanOrEqual(LIMITE);
  expect.soft(await lignesAUnBouton(page), `Kanban ${taille}`).toEqual([]);
  // « Exporter… » est au bout de la ligne du titre (D-1286).
  await expect(page.locator('.page-export').getByRole('button', { name: /^Exporter/ })).toBeVisible();
  await capturer(page, `kanban-${taille}`);

  await ongletProjet(page, 'Planning', { exact: true });
  await stable(page);
  const gantt = page.getByTestId('planning-switch').getByText('Gantt', { exact: true });
  await gantt.click();
  await expect(page.getByTestId('gantt-chart')).toBeVisible();
  await stable(page);
  const planning = await haut(page, '[data-testid="gantt-chart"]');
  mesures[`planning-${taille}`] = planning;
  expect.soft(planning, `Planning ${taille} : haut du diagramme`).toBeLessThanOrEqual(LIMITE_GANTT);
  expect.soft(await lignesAUnBouton(page), `Planning ${taille}`).toEqual([]);
  // L'aide est repliée, et se déplie.
  await expect(page.getByTestId('gantt-help')).toBeHidden();
  await capturer(page, `planning-${taille}`);
  await page.getByTestId('gantt-help-toggle').click();
  await expect(page.getByTestId('gantt-rule')).toBeVisible();
  await expect(page.getByTestId('gantt-help-toggle')).toHaveAttribute('aria-expanded', 'true');
  await page.getByTestId('gantt-help-toggle').click();
  await expect(page.getByTestId('gantt-help')).toBeHidden();
}

test('premier écran : contenu des rubriques en haut, outils sur une ligne, aides repliées', async () => {
  test.setTimeout(600_000);
  mkdirSync(SORTIE, { recursive: true });
  const s = sandbox();
  const { app, page } = await launch(s);

  // Accueil : « Créer l'espace » visible sans défiler à 1366×768.
  await fenetre(app, 1366, 768, 1);
  await expect(page.getByLabel('Nom de l’Espace de travail')).toBeVisible();
  await page.getByLabel('Nom de l’Espace de travail').fill('Bureau Projets');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Bureau Projets'));
  await page.getByLabel('Votre nom').fill('Camille Martin');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  const creerEspace = page.getByRole('button', { name: 'Créer l’Espace de travail' });
  const bas = Math.round(((await creerEspace.boundingBox())!.y + (await creerEspace.boundingBox())!.height));
  mesures['accueil-creer-1366x768'] = bas;
  expect.soft(bas, 'Accueil : bas du bouton « Créer l’espace »').toBeLessThanOrEqual(768);
  await expect(page.getByTestId('ws-password-more')).toContainText('Ce que protège ce mot de passe');
  await page.screenshot({ path: join(SORTIE, 'accueil-1366x768-clair.png') });
  await creerEspace.click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Bureau Projets');
  const copie = page.getByRole('button', { name: 'Plus tard' });
  if (await copie.count()) await copie.first().click();

  for (const nom of ['Nadia Benali', 'Julien Morel', 'Sophie Lambert', 'Thomas Girard', 'Élodie Perrin']) {
    await appelPont(page, 'people.add', { name: nom }).catch(() => undefined);
  }
  const projet = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Refonte de l’intranet', code: 'INTRA', methodKey: 'builtin.phases', fields: {} });
  const creer = (typeKey: string, title: string, fields: Record<string, unknown>) => appelPont<Item>(page, 'items.create', { projectId: projet.id, typeKey, title, fields });
  for (const [titre, champs] of [
    ['Rédiger le cahier des charges', { responsable: 'Camille Martin', priorite: 'haute', debut: jourDuMois(2), echeance: jourDuMois(10) }],
    ['Valider l’arborescence avec la direction générale', { responsable: 'Camille Martin', priorite: 'haute', debut: jourDuMois(3), echeance: jourDuMois(11) }],
    ['Préparer l’environnement de test', { responsable: 'Thomas Girard', priorite: 'normale', debut: jourDuMois(14), echeance: jourDuMois(18) }],
    ['Dessiner les maquettes des pages principales', { responsable: 'Élodie Perrin', priorite: 'normale', debut: jourDuMois(14), echeance: jourDuMois(25) }],
    ['Répondre aux questions du comité de pilotage', { responsable: 'Nadia Benali', priorite: 'haute', debut: jourDuMois(12), echeance: jourDuMois(16) }],
    ['Reprendre l’annuaire des agents', { responsable: 'Julien Morel', priorite: 'basse', debut: jourDuMois(20), echeance: jourDuMois(27) }],
  ] as const) {
    await creer('action', titre, champs);
  }
  await creer('livrable', 'Cahier des charges', { responsable: 'Camille Martin', echeance: jourDuMois(10) });

  await ouvrirProjet(page, 'Refonte de l’intranet');
  await rubriquesDuProjet(app, page, 1366, 768);
  await rubriquesDuProjet(app, page, 1920, 1080);

  // Sauvegarde : « Créer une sauvegarde… » dans le premier écran.
  await fenetre(app, 1366, 768, 1);
  await partie(page, 'Paramètres');
  await rubrique(page, 'Sauvegarde et restauration');
  await autresGestes(page);
  await stable(page);
  const creerSauvegarde = page.locator('#contenu').getByRole('button', { name: 'Créer une sauvegarde…' });
  const boite = (await creerSauvegarde.boundingBox())!;
  const basSauvegarde = Math.round(boite.y + boite.height);
  mesures['sauvegarde-creer-1366x768'] = basSauvegarde;
  expect.soft(basSauvegarde, 'Sauvegarde : bas du bouton « Créer une sauvegarde… »').toBeLessThanOrEqual(768);
  await capturer(page, 'sauvegarde-1366x768');

  writeFileSync(join(SORTIE, 'mesures.json'), JSON.stringify(mesures, null, 2));
  await app.close();
});
