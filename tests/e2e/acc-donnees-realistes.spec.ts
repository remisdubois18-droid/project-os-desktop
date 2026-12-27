/**
 * Accessibilité mesurée sur un espace peuplé (D-380, constat ACC-N05 de l'audit du 2026-12-16) : l'essai
 * `acc-ecrans-principaux.spec.ts` mesure un espace presque vide, menus fermés ; celui-ci peuple un projet de la Méthode par
 * phases (sept personnes, une action bloquée, des échéances dans le mois affiché, des liens, des risques, une réunion
 * préparée) et mesure, en clair et en sombre : chaque rubrique du projet, les deux menus du Kanban ouverts, la fiche de
 * l'action bloquée, la réunion ouverte, trois fenêtres de saisie (planifier une réunion, créer un livrable, fiche et statut
 * de la réunion) et chaque rubrique du Portefeuille. Critère : aucune violation axe « serious » ni « critical ».
 *
 * Relevé complet : `test-results/accessibilite/releve-donnees-realistes.json`.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { decrire, graves, mesurerAccessibilite, type Mesure } from './helpers/accessibilite';
import { ongletProjet, ongletsProjet } from './helpers/onglets-projet';
import { ouvrirProjet, partie, rubrique } from './helpers/espaces';
import { appelPont } from './helpers/pont';
import { vuePortefeuille } from './helpers/vues-portefeuille';
import { ouvrirLivrables } from './helpers/livrable';

interface Item { id: string; ref: string; rev: number }

async function mesurer(page: Page, ecran: string, releve: Record<string, Mesure>): Promise<void> {
  await expect(page.locator('.spinner')).toHaveCount(0, { timeout: 15_000 });
  await page.waitForTimeout(300); // attente voulue : rendus qui suivent le chargement, sans signe commun aux écrans
  for (const theme of ['light', 'dark'] as const) {
    await page.evaluate(`document.documentElement.setAttribute('data-theme', '${theme}')`);
    await page.waitForTimeout(50); // attente voulue : redessin des composants qui suivent `data-theme`
    const nom = `${ecran} (${theme === 'light' ? 'clair' : 'sombre'})`;
    // Lot G4 (ACC-R01) : nom lu qui contient le texte visible (WCAG 2.5.3), règle expérimentale d'axe activée ici.
    const mesure = await mesurerAccessibilite(page, [], ['label-content-name-mismatch']);
    releve[nom] = mesure;
    const bloquantes = graves(mesure.violations);
    expect.soft(bloquantes, `Écran « ${nom} » : violations graves ou critiques\n${decrire(bloquantes)}`).toEqual([]);
  }
  await page.evaluate(`document.documentElement.setAttribute('data-theme', 'light')`);
}

/** Date du mois en cours (jour borné à 28), au format AAAA-MM-JJ. */
function jourDuMois(jour: number): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(Math.min(jour, 28)).padStart(2, '0')}`;
}

test('espace peuplé : aucune violation axe grave ou critique, menus et fenêtres ouverts, en clair et en sombre', async () => {
  test.setTimeout(900_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const releve: Record<string, Mesure> = {};

  await expect(page.getByLabel('Nom de l’Espace de travail')).toBeVisible();
  await page.getByLabel('Nom de l’Espace de travail').fill('Bureau Projets');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Bureau Projets'));
  await page.getByLabel('Votre nom').fill('Camille Martin');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Bureau Projets');
  const copie = page.getByRole('button', { name: 'Plus tard' });
  if (await copie.count()) await copie.first().click();

  // Données : sept personnes, un projet par phases, des actions dans le mois (dont une bloquée), des liens, des risques, des réunions.
  for (const nom of ['Nadia Benali', 'Julien Morel', 'Sophie Lambert', 'Thomas Girard', 'Élodie Perrin', 'Marc Dupont']) {
    await appelPont(page, 'people.add', { name: nom }).catch(() => undefined);
  }
  const projet = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Refonte de l’intranet', code: 'INTRA', methodKey: 'builtin.phases', fields: {} });
  const P = projet.id;
  const creer = (typeKey: string, title: string, fields: Record<string, unknown>) => appelPont<Item>(page, 'items.create', { projectId: P, typeKey, title, fields });
  const passer = async (it: Item, to: string, comment?: string): Promise<Item> => {
    const frais = await appelPont<Item>(page, 'items.get', { id: it.id });
    return appelPont<Item>(page, 'items.transition', { id: it.id, rev: frais.rev, to, ...(comment ? { comment } : {}) });
  };
  const actions: Item[] = [];
  for (const [titre, champs, etat] of [
    ['Rédiger le cahier des charges', { responsable: 'Camille Martin', priorite: 'haute', debut: jourDuMois(2), echeance: jourDuMois(10) }, 'en_cours'],
    ['Valider l’arborescence avec la direction générale', { responsable: 'Camille Martin', priorite: 'haute', debut: jourDuMois(3), echeance: jourDuMois(11) }, 'bloquee'],
    ['Préparer l’environnement de test', { responsable: 'Thomas Girard', priorite: 'normale', debut: jourDuMois(14), echeance: jourDuMois(18) }, 'en_cours'],
    ['Dessiner les maquettes des pages principales', { responsable: 'Élodie Perrin', priorite: 'normale', debut: jourDuMois(14), echeance: jourDuMois(25) }, 'terminee'],
    ['Planifier la communication de lancement', { priorite: 'normale', echeance: jourDuMois(17) }, ''],
    ['Répondre aux questions du comité de pilotage', { responsable: 'Nadia Benali', priorite: 'haute', echeance: jourDuMois(16) }, ''],
    ['Reprendre l’annuaire des agents', { responsable: 'Julien Morel', priorite: 'basse', debut: jourDuMois(20), echeance: jourDuMois(27) }, ''],
  ] as const) {
    let it = await creer('action', titre, champs);
    if (etat === 'en_cours') it = await passer(it, 'en_cours');
    if (etat === 'terminee') it = await passer(await passer(it, 'en_cours'), 'terminee');
    if (etat === 'bloquee') it = await passer(await passer(it, 'en_cours'), 'bloquee', 'En attente du retour de la direction générale.');
    actions.push(it);
  }
  await appelPont(page, 'links.create', { projectId: P, fromId: actions[0]!.id, toId: actions[2]!.id, kind: 'depends_on' });
  await appelPont(page, 'links.create', { projectId: P, fromId: actions[2]!.id, toId: actions[6]!.id, kind: 'depends_on' });
  await creer('risque', 'Les services ne libèrent pas de temps', { probabilite: 'probable', impact: 'fort', proprietaire: 'Camille Martin' });
  await creer('risque', 'Perte de documents lors de la migration', { probabilite: 'rare', impact: 'critique' });
  await creer('decision', 'Retenir une solution libre', { decideur: 'Marc Dupont' });
  await creer('livrable', 'Cahier des charges', { responsable: 'Camille Martin', echeance: jourDuMois(10) });
  await appelPont(page, 'meetings.schedule', { projectId: P, title: 'Comité de pilotage n° 2', date: jourDuMois(18), fields: { lieu: 'Salle du conseil' } });

  await ouvrirProjet(page, 'Refonte de l’intranet');
  await expect.poll(async () => (await ongletsProjet(page)).length).toBeGreaterThan(2);
  // ACC-R01 (lot G4) : le bouton « Autre élément… » se trouve par son texte visible (commande vocale, aide à distance).
  await expect(page.getByRole('button', { name: /^Autre élément…/ })).toBeVisible();
  for (const famille of await ongletsProjet(page)) {
    for (const onglet of famille.onglets) {
      await ongletProjet(page, onglet, { exact: true });
      await mesurer(page, `Projet › ${onglet}`, releve);
    }
  }

  // Les deux menus du Kanban, ouverts.
  await ongletProjet(page, 'Kanban', { exact: true });
  await page.locator('[data-testid="kanban-board-menu"]').first().click();
  await expect(page.getByRole('menu').first()).toBeVisible();
  await mesurer(page, 'Kanban, menu du tableau ouvert', releve);
  await page.keyboard.press('Escape');
  await page.locator('[data-testid="kanban-col-menu"]').first().click();
  await expect(page.getByRole('menu').first()).toBeVisible();
  await mesurer(page, 'Kanban, menu d’une colonne ouvert', releve);
  await page.keyboard.press('Escape');

  // Fiche de l'action bloquée.
  await ongletProjet(page, 'Actions', { exact: true });
  await page.getByText('Valider l’arborescence avec la direction générale', { exact: true }).first().click();
  await mesurer(page, 'Fiche de l’action bloquée', releve);
  await page.keyboard.press('Escape');

  // Fenêtres de saisie : planifier une réunion, créer un livrable.
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await mesurer(page, 'Fenêtre « Planifier une réunion »', releve);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Réunion ouverte, puis sa fenêtre « Fiche et statut ».
  await page.locator('#contenu').getByRole('button', { name: /Comité de pilotage n° 2/ }).first().click();
  await mesurer(page, 'Réunion ouverte', releve);
  const fiche = page.locator('#contenu').getByRole('button', { name: 'Fiche et statut' });
  if (await fiche.count()) {
    await fiche.first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await mesurer(page, 'Fenêtre « Fiche et statut » de la réunion', releve);
    await page.keyboard.press('Escape');
  }

  await ongletProjet(page, 'Documents', { exact: true });
  await ouvrirLivrables(page);
  await mesurer(page, 'Fenêtre « Créer un livrable »', releve);
  await page.keyboard.press('Escape');

  // Ma journée et chaque rubrique du Portefeuille, avec des personnes et des liens.
  for (const nomPartie of ['Ma journée', 'Portefeuille'] as const) {
    await partie(page, nomPartie);
    // Rubriques rangées sous « Plus » comprises (Dépendances, Feuille de route…).
    const deplier = `for (const d of document.querySelectorAll('details.sidebar-more')) d.open = true`;
    await page.evaluate(deplier);
    const noms = (await page.locator('[data-space-menu] button.nav-item .nav-label').allInnerTexts()).map((t) => t.trim()).filter((t) => t && !['Rechercher', 'Changer d’Espace de travail', 'Modifier mon nom'].includes(t));
    expect(noms.length, `rubriques de ${nomPartie}`).toBeGreaterThan(1);
    for (const nom of noms) {
      await page.evaluate(deplier);
      await rubrique(page, nom);
      await mesurer(page, `${nomPartie} › ${nom}`, releve);
    }
  }

  // Vues de l'écran Portefeuille (dépendances entre actions comprises).
  await rubrique(page, 'Vue d’ensemble');
  for (const o of ['Dépendances', 'Charge partagée', 'Feuille de route', 'Priorités', 'Programmes et objectifs', 'Arbitrages']) {
    // Audit de simplicité (S4, D-447) : les vues autres que « Projets à surveiller » sont sous « Autres vues ».
    await vuePortefeuille(page, o);
    await mesurer(page, `Portefeuille › Portefeuille › ${o}`, releve);
  }

  expect(Object.keys(releve).length, 'écrans mesurés').toBeGreaterThan(80);
  mkdirSync('test-results/accessibilite', { recursive: true });
  writeFileSync('test-results/accessibilite/releve-donnees-realistes.json', `${JSON.stringify(releve, null, 1)}\n`);
  await app.close();
});
