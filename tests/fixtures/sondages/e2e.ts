/** Montage commun des parcours e2e des sondages (chantier SONDAGES) : espace individuel, un projet, l'onglet « Sondages ». Fichier sans essai. */
import { expect, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../../src/core/contracts/bridge';
import { launch, sandbox } from '../../e2e/app';
import { ongletProjet } from '../../e2e/helpers/onglets-projet';
import { rubrique } from '../../e2e/helpers/espaces';

export async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

export interface SurveyLite {
  id: string;
  rev: number;
  station: string | null;
  responses: number | null;
  state: string;
}

/** Lance l'application, crée l'espace et un projet, ouvre l'onglet « Sondages ». */
export async function ouvrirSondages(nom: string) {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1280, height: 813 });
  await page.getByLabel('Nom de l’espace').fill(nom);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, nom));
  await page.getByLabel('Votre nom').fill('Léa Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier', methodKey: 'builtin.simple', fields: {} });
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await rubrique(nav, 'Projets');
  await page.getByRole('button', { name: 'Chantier' }).first().click();
  // Règle d'essai (docs/DEVELOPMENT.md, D-261) : un onglet de la barre du projet s'ouvre par l'aide commune, même rangé dans « Plus ».
  await ongletProjet(page, 'Sondages', { exact: true });
  await expect(page.locator('[data-survey="racine"]')).toBeVisible();
  return { s, app, page, projectId: project.id };
}

/** Événements du projet et de l'espace (Journal), pour prouver qu'un geste n'en écrit aucun. */
export async function evenements(page: Page, projectId: string): Promise<{ action: string }[]> {
  const ofProject = await api<{ action: string }[]>(page, 'history.list', { projectId });
  const all = await api<{ action: string }[]>(page, 'history.list', {});
  return [...ofProject, ...all];
}
