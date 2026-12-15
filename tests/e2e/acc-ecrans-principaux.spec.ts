/**
 * Accessibilité mesurée des écrans principaux (US-047, constat ACC-01 de l'audit du 2026-12-11 ; D-336), sur l'application
 * assemblée : axe-core (règles WCAG 2.0 et 2.1, A et AA, base du RGAA 4.1) sur chaque écran, en thème clair puis sombre :
 * accueil, assistant « Nouveau projet », tous les onglets d'un projet de la méthode simple, une fiche ouverte, la recherche,
 * et toutes les rubriques du menu (« Plus » ouvert par le harnais). Critère : aucune violation « serious » ni « critical ».
 * Clavier : le lien d'évitement est le premier arrêt de la tabulation et porte le focus dans la zone principale ; le titre
 * de la fenêtre nomme l'écran.
 *
 * Relevé complet (toutes gravités, pour le rapport) : `test-results/accessibilite/releve.json`. Une mesure automatique ne vaut
 * pas un audit RGAA complet : le parcours avec un lecteur d'écran reste à faire par une personne.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { decrire, graves, mesurerAccessibilite, type Mesure } from './helpers/accessibilite';
import { ongletProjet, ongletsProjet } from './helpers/onglets-projet';

const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });

/** Mesure l'écran en clair puis en sombre ; les violations graves échouent en fin d'essai (toutes relevées d'abord). */
async function mesurer(page: Page, ecran: string, releve: Record<string, Mesure>): Promise<void> {
  // Rendu stable : plus d'indicateur « Chargement… » dans la zone principale, puis un court délai pour les rendus qui suivent.
  await expect(page.locator('.spinner')).toHaveCount(0, { timeout: 15_000 });
  await page.waitForTimeout(300);
  for (const theme of ['light', 'dark'] as const) {
    await page.evaluate(`document.documentElement.setAttribute('data-theme', '${theme}')`);
    const nom = `${ecran} (${theme === 'light' ? 'clair' : 'sombre'})`;
    const mesure = await mesurerAccessibilite(page);
    releve[nom] = mesure;
    const bloquantes = graves(mesure.violations);
    expect.soft(bloquantes, `Écran « ${nom} » : violations graves ou critiques\n${decrire(bloquantes)}`).toEqual([]);
  }
  await page.evaluate(`document.documentElement.setAttribute('data-theme', 'light')`);
}

test('écrans principaux : aucune violation axe grave ou critique, en clair et en sombre ; lien d’évitement et titre de fenêtre', async () => {
  test.setTimeout(600_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const releve: Record<string, Mesure> = {};

  await expect(page.getByLabel('Nom de l’espace')).toBeVisible();
  await mesurer(page, 'Accueil', releve);
  await page.getByLabel('Nom de l’espace').fill('Espace accessible');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace accessible'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace accessible');
  await mesurer(page, 'Mon travail (espace neuf)', releve);

  // Clavier : premier arrêt = « Aller au contenu », qui porte le focus dans la zone principale.
  await page.evaluate('document.activeElement && document.activeElement.blur && document.activeElement.blur()');
  await page.evaluate('document.body.focus()');
  await page.keyboard.press('Tab');
  const lien = page.getByRole('button', { name: 'Aller au contenu' });
  await expect(lien).toBeFocused();
  await expect(lien).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  await expect.poll(() => page.title()).toBe('Mon travail — Espace accessible — Project OS');

  // Assistant « Nouveau projet », méthode simple, puis le projet.
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await expect(page.getByRole('radio', { name: /Méthode simple/ })).toBeChecked();
  await mesurer(page, 'Nouveau projet, choix de la méthode', releve);
  await page.getByRole('button', { name: 'Continuer' }).click();
  await mesurer(page, 'Nouveau projet, nom', releve);
  await page.getByLabel('Nom du projet').fill('Projet accessible');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Projet accessible/ })).toBeVisible();
  await expect.poll(() => page.title()).toBe('Projet accessible — Espace accessible — Project OS');
  // Des éléments, pour que les listes, le Kanban, le planning et les rappels aient des lignes.
  await page.evaluate(async () => {
    const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const list = await b.invoke('projects.list', {} as never);
    if (!list.ok) throw new Error(list.error.message);
    const projectId = (list.data as { id: string }[])[0]!.id;
    for (const [title, fields] of [
      ['Recenser les besoins', { responsable: 'Camille Test', echeance: '2026-11-15' }],
      ['Choisir le prestataire', { echeance: '2027-01-15' }],
    ] as const) {
      const r = await b.invoke('items.create', { projectId, typeKey: 'action', title, fields } as never);
      if (!r.ok) throw new Error(r.error.message);
    }
  });

  for (const famille of await ongletsProjet(page)) {
    for (const onglet of famille.onglets) {
      await ongletProjet(page, onglet, { exact: true });
      await mesurer(page, `Projet › ${onglet}`, releve);
    }
  }

  // Une fiche ouverte depuis l'onglet « Actions ».
  await ongletProjet(page, 'Actions', { exact: true });
  await page.getByText('Recenser les besoins', { exact: true }).first().click();
  await mesurer(page, 'Projet › Actions › fiche ouverte', releve);
  await page.keyboard.press('Escape');

  // Recherche globale (fenêtre).
  await page.keyboard.press('Control+K');
  await expect(page.getByRole('dialog')).toBeVisible();
  await mesurer(page, 'Recherche', releve);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Toutes les rubriques du menu (le harnais ouvre « Plus »), sauf les gestes qui ne sont pas des écrans.
  const gestes = new Set(['Personnaliser le menu', 'Modifier mon nom', 'Changer d’espace', 'Rechercher', 'Projet accessible']);
  const rubriques = (await nav(page).locator('button.nav-item .nav-label').allInnerTexts()).map((t) => t.trim()).filter((t) => t && !gestes.has(t));
  expect(rubriques.length, 'rubriques du menu lues').toBeGreaterThan(15);
  for (const rubrique of rubriques) {
    await nav(page).getByRole('button', { name: rubrique, exact: true }).click();
    await mesurer(page, `Rubrique › ${rubrique}`, releve);
  }

  mkdirSync('test-results/accessibilite', { recursive: true });
  writeFileSync('test-results/accessibilite/releve.json', `${JSON.stringify(releve, null, 1)}\n`);
  await app.close();
});
