/**
 * Audit du 2026-12-11 (FUN-02, FUN-03, FUN-08) — dans l'application construite :
 * - rubrique « Demandes » : saisie d'une demande, note sur un critère, décision « Accepter » avec justification, puis « Créer le
 *   projet » par la création guidée préremplie ; le projet s'ouvre, la demande passe « Devenue projet » ;
 * - Portefeuille, onglet « Programmes » : le projet hérite du programme et de la direction de la demande ; totaux par programme ;
 *   filtre de la synthèse par programme ;
 * - onglet « Arbitrages » : un arbitrage enregistré avec un projet, consultable avec ses données d'entrée ;
 * - relance : tout est conservé.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';
import { vuePortefeuille } from './helpers/vues-portefeuille';

async function invoke<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as unknown;
    },
    [method, params] as const,
  ) as Promise<T>;
}

async function openSection(page: Page, label: string): Promise<void> {
  await rubrique(page, label);
  await expect(page.getByRole('heading', { level: 1, name: label })).toBeVisible();
}

test('demande qualifiée, acceptée puis devenue projet ; programme, direction et arbitrage ; relance', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('DSI');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'DSI'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('DSI');
  await invoke(page, 'portfolio.saveCriterion', { name: 'Valeur', weight: 2, direction: 'higher_better', position: 0 });
  await invoke(page, 'portfolio.saveProgram', { name: 'Relation clients' });
  await invoke(page, 'projects.create', { name: 'Projet existant', methodKey: 'builtin.simple' });

  // Saisie de la demande.
  await openSection(page, 'Demandes');
  await expect(page.getByText('Aucune demande pour l’instant')).toBeVisible();
  await page.getByRole('button', { name: 'Nouvelle demande' }).click();
  const form = page.getByRole('dialog', { name: 'Nouvelle demande' });
  await form.getByLabel('Intitulé').fill('Rendez-vous en ligne');
  await form.getByLabel('Demandeur').fill('Accueil');
  await form.getByLabel('Direction ou service').fill('Support');
  await form.getByLabel('Programme').selectOption({ label: 'Relation clients' });
  await form.getByLabel('Besoin exprimé').fill('Les clients attendent au téléphone.');
  await form.getByLabel('Réponse promise pour le').fill('2020-01-06');
  await form.getByLabel('Coût prévu').fill('douze');
  await expect(form.getByRole('button', { name: 'Enregistrer la demande' })).toBeDisabled();
  await form.getByLabel('Coût prévu').fill('12 500,50');
  await form.getByRole('button', { name: 'Enregistrer la demande' }).click();

  // D-575 : la demande en retard se voit en tête ; le tableau par statut ; une demande proche est signalée.
  await page.getByRole('dialog').getByRole('button', { name: 'Fermer', exact: true }).last().click();
  await expect(page.locator('[data-demandes-retard]')).toHaveText('1 réponse en retard');
  await expect(page.locator('tr[data-demande="DEM-001"]')).toContainText('12 500,50 €');
  await page.getByRole('button', { name: 'Tableau', exact: true }).click();
  const board = page.locator('[data-demandes-tableau]');
  await board.locator('li[data-demande="DEM-001"]').dragTo(board.locator('[data-colonne="qualifying"]'));
  await expect(board.locator('[data-colonne="qualifying"] li')).toHaveCount(1);
  await shot(page, 'demandes-tableau');
  await page.getByRole('button', { name: 'Nouvelle demande' }).click();
  await form.getByLabel('Intitulé').fill('Prendre rendez-vous en ligne');
  await expect(form.locator('[data-demandes-proches]')).toContainText('DEM-001');
  // Une demande commencée ne se perd pas sans le dire.
  await form.getByRole('button', { name: 'Annuler' }).click();
  await page.getByRole('button', { name: 'Quitter sans enregistrer' }).click();
  // Déposer dans « Acceptées » ouvre la fiche sur la décision, le choix déjà coché : rien n'est décidé sans justification.
  await board.locator('li[data-demande="DEM-001"]').dragTo(board.locator('[data-colonne="accepted"]'));

  // Fiche : note, décision.
  const card = page.getByRole('dialog', { name: 'Demande DEM-001 — Rendez-vous en ligne' });
  await expect(card.locator('[data-demande-statut]')).toHaveText('En qualification');
  await expect(card.getByLabel('Accepter (devient un projet)')).toBeChecked();
  await card.getByLabel('Note « Valeur »').selectOption('4');
  await expect(card.locator('[data-demande-score]')).toHaveText('75 %');
  await expect(card.locator('[data-demande-statut]')).toHaveText('En qualification');
  await card.getByLabel('Accepter (devient un projet)').check();
  await card.getByLabel('Justification').fill('Gain fort pour les usagers.');
  await card.getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(card.locator('[data-demande-statut]')).toHaveText('Acceptée');
  await expect(card.getByText('Gain fort pour les usagers.')).toBeVisible();
  await shot(page, 'demande-acceptee');

  // Création du projet, préremplie, rattachée à la demande.
  await card.getByRole('button', { name: 'Créer le projet' }).click();
  const wizard = page.getByRole('dialog', { name: 'Projet pour la demande DEM-001 — choisir une méthode' });
  await wizard.getByRole('button', { name: 'Continuer' }).click();
  const info = page.getByRole('dialog', { name: 'Projet pour la demande DEM-001 — informations' });
  await expect(info.locator('#np-name')).toHaveValue('Rendez-vous en ligne');
  await info.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Rendez-vous en ligne' })).toBeVisible({ timeout: 15_000 });
  const reqs = await invoke<{ requests: { status: string; projectId: string | null }[] }>(page, 'portfolio.requests', {});
  expect(reqs.requests[0]!.status).toBe('converted');
  const projectId = reqs.requests[0]!.projectId!;

  // Programmes : classement hérité, totaux, filtre de la synthèse.
  await openSection(page, 'Vue d’ensemble');
  await vuePortefeuille(page, 'Programmes et objectifs');
  await expect(page.locator('[data-programme="Relation clients"]')).toContainText('1 projet');
  await page.getByRole('button', { name: 'Classer les projets' }).click();
  await expect(page.getByLabel('Direction de Rendez-vous en ligne')).toHaveValue('Support');
  await page.getByLabel('Programme de Projet existant').selectOption({ label: 'Relation clients' });
  await expect(page.locator('[data-programme="Relation clients"]')).toContainText('2 projets');
  await page.getByRole('button', { name: 'Totaux par direction' }).click();
  await expect(page.locator('[data-totaux="direction"] [data-groupe="Support"]')).toBeVisible();
  await expect(page.locator('[data-totaux="direction"] [data-groupe="Sans direction"]')).toBeVisible();
  await shot(page, 'portefeuille-programmes');
  await vuePortefeuille(page, 'Projets à surveiller');
  await page.locator('#portfolio-direction').selectOption({ label: 'Support (1)' });
  await expect(page.locator('[data-portfolio="compteur"]')).toHaveText('1 projet affiché sur 2');

  // Arbitrage enregistré, consultable avec ses données d'entrée.
  await vuePortefeuille(page, 'Arbitrages');
  await page.getByRole('button', { name: 'Enregistrer un arbitrage' }).click();
  const arb = page.getByRole('dialog', { name: 'Enregistrer un arbitrage' });
  await arb.getByLabel('Intitulé').fill('Comité de décembre');
  await arb.getByLabel('Décision').fill('Rendez-vous en ligne prioritaire.');
  await arb.locator('[data-arbitrage-projet="Rendez-vous en ligne"] input[type="checkbox"]').check();
  await arb.getByLabel('Effet sur Rendez-vous en ligne').fill('Prioritaire');
  await arb.getByRole('button', { name: 'Enregistrer l’arbitrage' }).click();
  const recorded = page.locator('[data-arbitrage="ARB-001"]');
  await expect(recorded).toContainText('Comité de décembre');
  await expect(recorded).toContainText('Rendez-vous en ligne : Prioritaire');
  await recorded.getByRole('button', { name: 'Voir les données d’entrée' }).click();
  await expect(recorded.locator('[data-arbitrage-entrees]')).toContainText('Valeur (×2)');
  await shot(page, 'portefeuille-arbitrage');

  // Relance : tout est conservé.
  await app.close();
  ({ app, page } = await launch(s));
  await expect(page.locator('.sidebar-ws-name')).toHaveText('DSI', { timeout: 30_000 });
  await openSection(page, 'Demandes');
  // La présentation choisie est gardée sur ce poste d'une ouverture à l'autre.
  await expect(page.getByRole('button', { name: 'Tableau', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Liste', exact: true }).click();
  await page.locator('#demand-status').selectOption('all');
  await expect(page.locator('[data-demande="DEM-001"]')).toContainText('Devenue projet');
  const arbs = await invoke<{ ref: string; projects: { projectId: string }[] }[]>(page, 'portfolio.arbitrations', {});
  expect(arbs.map((a) => [a.ref, a.projects[0]!.projectId])).toEqual([['ARB-001', projectId]]);
  await app.close();
});
