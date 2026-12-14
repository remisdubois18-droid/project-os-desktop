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
  const entry = page.getByRole('button', { name: label, exact: true });
  if (!(await entry.isVisible())) await page.getByRole('button', { name: 'Toutes les rubriques' }).click();
  await page.getByRole('button', { name: label, exact: true }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: label })).toBeVisible();
}

test('demande qualifiée, acceptée puis devenue projet ; programme, direction et arbitrage ; relance', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('DSI');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'DSI'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('DSI');
  await invoke(page, 'portfolio.saveCriterion', { name: 'Valeur', weight: 2, direction: 'higher_better', position: 0 });
  await invoke(page, 'portfolio.saveProgram', { name: 'Relation usagers' });
  await invoke(page, 'projects.create', { name: 'Projet existant', methodKey: 'builtin.simple' });

  // Saisie de la demande.
  await openSection(page, 'Demandes');
  await expect(page.getByText('Aucune demande pour l’instant')).toBeVisible();
  await page.getByRole('button', { name: 'Nouvelle demande' }).click();
  const form = page.getByRole('dialog', { name: 'Nouvelle demande' });
  await form.getByLabel('Intitulé').fill('Rendez-vous en ligne');
  await form.getByLabel('Demandeur').fill('État civil');
  await form.getByLabel('Direction ou service').fill('Population');
  await form.getByLabel('Programme').selectOption({ label: 'Relation usagers' });
  await form.getByLabel('Besoin exprimé').fill('Les usagers attendent au guichet.');
  await form.getByRole('button', { name: 'Enregistrer la demande' }).click();

  // Fiche : note, décision.
  const card = page.getByRole('dialog', { name: 'Demande DEM-001 — Rendez-vous en ligne' });
  await expect(card.locator('[data-demande-statut]')).toHaveText('Reçue');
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
  await openSection(page, 'Portefeuille');
  await page.getByRole('tab', { name: 'Programmes' }).click();
  await expect(page.locator('[data-totaux="program"] [data-groupe="Relation usagers"]')).toContainText('1');
  await expect(page.getByLabel('Direction de Rendez-vous en ligne')).toHaveValue('Population');
  await page.getByLabel('Programme de Projet existant').selectOption({ label: 'Relation usagers' });
  await expect(page.locator('[data-totaux="program"] [data-groupe="Relation usagers"] td').first()).toHaveText('2');
  await page.getByRole('radio', { name: 'direction' }).check();
  await expect(page.locator('[data-totaux="direction"] [data-groupe="Population"]')).toBeVisible();
  await expect(page.locator('[data-totaux="direction"] [data-groupe="Sans direction"]')).toBeVisible();
  await shot(page, 'portefeuille-programmes');
  await page.getByRole('tab', { name: 'Indicateurs' }).click();
  await page.locator('#portfolio-direction').selectOption({ label: 'Population (1)' });
  await expect(page.locator('[data-portfolio="compteur"]')).toHaveText('1 projet affiché sur 2');

  // Arbitrage enregistré, consultable avec ses données d'entrée.
  await page.getByRole('tab', { name: 'Arbitrages' }).click();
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
  await page.locator('#demand-status').selectOption('all');
  await expect(page.locator('[data-demande="DEM-001"]')).toContainText('Devenue projet');
  const arbs = await invoke<{ ref: string; projects: { projectId: string }[] }[]>(page, 'portfolio.arbitrations', {});
  expect(arbs.map((a) => [a.ref, a.projects[0]!.projectId])).toEqual([['ARB-001', projectId]]);
  await app.close();
});
