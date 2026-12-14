/**
 * L-13 (2) — export du graphe des dépendances en `.vsdx` dans l'application assemblée : bouton de l'onglet
 * « Dépendances » d'un projet et du panneau « Dépendances » du Portefeuille ; fenêtre d'enregistrement du système
 * remplacée dans le processus principal (comme `save-dialog.spec.ts`) ; fichier existant remplacé seulement après la
 * confirmation de la fenêtre (R-41) ; projet sans dépendance : bouton désactivé. L'ouverture dans Visio n'est pas
 * vérifiée ici (recette).
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { pilotagePhasesMethod, pilotageSimpleMethod } from '../fixtures/example-methods';
import { isoToday, launch, sandbox, shot } from './app';
import { addDays } from '../../src/core/domain/dates';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

const answerSaveDialog = (app: ElectronApplication, filePath: string) =>
  app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, filePath);

test('graphe des dépendances exporté en .vsdx depuis un projet et depuis le portefeuille ; remplacement confirmé', async () => {
  const s = sandbox();
  const today = isoToday();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Graphe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Graphe'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('button', { name: 'Projets', exact: true })).toBeVisible();

  for (const definition of [pilotageSimpleMethod(), pilotagePhasesMethod()]) await api(page, 'methods.importDefinition', { definition });
  const infra = await api<{ id: string }>(page, 'projects.create', { name: 'Infrastructure', methodKey: 'exemple.simple_pilotage' });
  const mess = await api<{ id: string }>(page, 'projects.create', { name: 'Messagerie', methodKey: 'exemple.phases_pilotage' });
  await api(page, 'projects.create', { name: 'Isolé', methodKey: 'exemple.simple_pilotage' });
  const up = await api<{ id: string }>(page, 'items.create', { projectId: infra.id, typeKey: 'action', title: 'Installer les serveurs', fields: { echeance: addDays(today, 20) } });
  const down = await api<{ id: string }>(page, 'items.create', { projectId: mess.id, typeKey: 'action', title: 'Basculer la messagerie', fields: { debut: addDays(today, 10), echeance: addDays(today, 30) } });
  await api(page, 'links.create', { projectId: mess.id, fromId: down.id, toId: up.id, kind: 'depends_on' });

  // Onglet « Dépendances » du projet aval.
  await page.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Messagerie' }).first().click();
  await ongletProjet(page, 'Dépendances');
  const projectFile = join(s.root, 'messagerie.vsdx');
  await answerSaveDialog(app, projectFile);
  await page.locator('[data-portfolio="export-vsdx"]').click();
  await expect(page.getByText(`Graphe exporté : 2 éléments, 1 dépendance — ${projectFile}`)).toBeVisible();
  expect(readFileSync(projectFile).subarray(0, 2).toString('latin1')).toBe('PK');
  await shot(page, 'l13-export-vsdx-projet');

  // Projet sans dépendance : bouton désactivé.
  await page.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Isolé' }).first().click();
  await ongletProjet(page, 'Dépendances');
  await expect(page.locator('[data-portfolio="export-vsdx"]')).toBeDisabled();

  // Panneau « Dépendances » du Portefeuille : un fichier existant, remplacement confirmé par la fenêtre.
  const portfolioFile = join(s.root, 'portefeuille.vsdx');
  writeFileSync(portfolioFile, 'ancien');
  await page.getByRole('button', { name: 'Portefeuille', exact: true }).click();
  await page.getByRole('tab', { name: 'Dépendances' }).click();
  await answerSaveDialog(app, portfolioFile);
  await page.locator('[data-portfolio="export-vsdx"]').click();
  await expect(page.getByText(`Graphe exporté : 2 éléments, 1 dépendance ; fichier existant remplacé — ${portfolioFile}`)).toBeVisible();
  expect(readFileSync(portfolioFile).subarray(0, 2).toString('latin1')).toBe('PK');

  // Fichier dans le dossier de l'espace : refus affiché, rien d'écrit.
  const inside = join(s.workspaces, 'Graphe', 'graphe.vsdx');
  await answerSaveDialog(app, inside);
  await page.locator('[data-portfolio="export-vsdx"]').click();
  await expect(page.getByText('Graphe non exporté.')).toBeVisible();
  await expect(page.getByText('en dehors du dossier de l’espace ouvert')).toBeVisible();
  expect(existsSync(inside)).toBe(false);
  await shot(page, 'l13-export-vsdx-portefeuille-refus');
  await app.close();
});
