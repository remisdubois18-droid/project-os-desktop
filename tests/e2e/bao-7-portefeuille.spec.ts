/**
 * BAO-7, étape 3, résultat 12 (UC-21) — application construite : colonne « Météo » de « Détails par projet » du portefeuille.
 * Projet avec un point : symbole et mot (« ⛅ À surveiller ») et date du point ; projet sans point : « — », jamais un niveau
 * inventé ; le lien ouvre les points d'avancement du projet source. La recherche change les projets lus (la colonne suit les
 * projets affichés). Aucune erreur de page.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}

test('portefeuille : colonne « Météo » lue, « — » sans point, lien vers les points d’avancement du projet source', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.getByLabel('Nom de l’Espace de travail').fill('Portefeuille');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Portefeuille'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const alpha = (await api<{ id: string }>(page, 'projects.create', { name: 'Alpha', code: 'ALP', methodKey: 'builtin.simple' })).id;
  await api(page, 'projects.create', { name: 'Bêta', code: 'BET', methodKey: 'builtin.simple' });
  await api(page, 'report.create', { projectId: alpha, reportDate: '2026-11-01', weather: 'good', weatherNote: 'Ancien point' });
  await api(page, 'report.create', { projectId: alpha, reportDate: '2026-11-19', weather: 'watch', weatherNote: 'Comité jeudi' });

  await rubrique(page, 'Vue d’ensemble');
  await expect(page.getByRole('heading', { level: 1, name: 'Portefeuille' })).toBeVisible();
  const table = page.locator('[data-portfolio="projets"]');
  await expect(table.locator('thead th').nth(1)).toHaveText('Météo');
  const cellOf = (name: string) => table.locator(`tr[data-project="${name}"] [data-portfolio-weather]`);
  await expect(cellOf('Alpha')).toHaveText(/⛅\s*À surveiller\s*19\/11\/2026/);
  await expect(cellOf('Bêta')).toHaveText('—');
  await expect(cellOf('Bêta').locator('[data-weather]')).toHaveCount(0);

  // La colonne suit les projets affichés : recherche sur « Bêta », puis retour.
  await page.getByLabel('Rechercher un projet par nom ou code').fill('Bêta');
  await expect(page.locator('[data-portfolio="compteur"]')).toHaveText('1 projet affiché sur 2');
  await expect(cellOf('Alpha')).toHaveCount(0);
  await page.getByLabel('Rechercher un projet par nom ou code').fill('');
  await expect(cellOf('Alpha')).toHaveText(/À surveiller/);

  // Le lien ouvre les points d'avancement du projet source (dernier point en tête).
  await cellOf('Alpha').getByRole('button', { name: 'Météo : ⛅ À surveiller, point du 19/11/2026 — ouvrir les points d’avancement du projet Alpha' }).click();
  const tab = page.getByTestId('reports-tab');
  await expect(tab).toBeVisible();
  await expect(tab.locator('.report-entry').first()).toContainText('Comité jeudi');
  await expect(page.getByRole('heading', { level: 1, name: /Alpha/ })).toBeVisible();
  expect(erreurs).toEqual([]);
  await app.close();
});
