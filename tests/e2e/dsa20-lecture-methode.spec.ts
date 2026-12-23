/**
 * Audit du 21/12/2026, DSA-20 et NOV-14 (point 3) — page de lecture d'une méthode dans l'application assemblée (Electron
 * réel, lancée avec `depliages: false` : l'écran est celui d'une personne, rien n'est déplié d'office) :
 * (i) sous le titre, le résumé (état, origine, « Fournie avec Project OS », nombre de projets) puis les actions ; un seul
 *     bouton principal, « Utiliser pour un projet », qui ouvre la création d'un projet avec cette méthode déjà choisie ;
 * (ii) les versions sont rangées dans « Versions (N) », replié, en tableau dont la colonne « Action » est alignée ;
 * (iii) les grandes parties sont repliées avec leur nombre ; aucun nom interne n'est visible hors de « Détails techniques » ;
 *      la page tient en peu d'écrans à l'ouverture ;
 * (iv) une méthode de l’espace publiée a le même bouton principal ; archivée, elle n’en a plus.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { simpleMethod } from '../../src/core/methods/builtin';
import { launch, optionsCreation, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';
import { carte, cartesCompletes } from './helpers/studio-galerie';
import { escapeRegExp } from '../helpers/texte-html';

type Rec = { key: string; version: string; checksum: string };

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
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

const top = async (page: Page, selector: string): Promise<number> => (await page.locator(selector).first().boundingBox())!.y;

test('page de lecture d’une méthode : résumé en tête, un seul bouton principal, versions et parties repliées, noms internes cachés', async () => {
  const s = sandbox();
  const { app, page } = await launch(s, { depliages: false });
  await page.getByLabel('Nom de l’Espace de travail').fill('Lecture');
  await optionsCreation(page);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Lecture'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Lecture');

  await rubrique(page, 'Méthodes');
  await cartesCompletes(page);
  const v = simpleMethod.version;
  await carte(page, 'Méthode simple').getByRole('button', { name: `Ouvrir la version ${v} de « Méthode simple »`, exact: true }).click();
  const lecture = page.locator('.studio-lecture');
  await expect(page.getByRole('heading', { level: 1, name: new RegExp(`Méthode simple v${escapeRegExp(v)}`) })).toBeVisible();

  // (i) Résumé sous le titre, puis les actions, puis « Versions ».
  const resume = page.locator('[data-method-overview]');
  await expect(resume).toBeVisible();
  await expect(resume).toContainText('Publiée');
  await expect(resume).toContainText('Fournie avec Project OS · aucun projet');
  const [yTitre, yResume, yActions, yVersions] = [await top(page, '.studio-lecture h1'), await top(page, '[data-method-overview]'), await top(page, '[data-version-actions]'), await top(page, '[data-gallery-versions]')];
  expect(yTitre).toBeLessThan(yResume);
  expect(yResume).toBeLessThan(yActions);
  expect(yActions).toBeLessThan(yVersions);
  // Un seul bouton principal sur la page ; les autres gestes restent là, secondaires.
  await expect(lecture.locator('.btn-primary')).toHaveCount(1);
  await expect(lecture.locator('.btn-primary')).toHaveText('Utiliser pour un projet');
  await expect(page.getByRole('button', { name: 'Copier', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Exporter…', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retour aux méthodes' })).toBeVisible();

  // (ii) « Versions (N) » replié : le tableau n'est pas visible tant qu'on ne le déplie pas.
  const versions = page.locator('details[data-gallery-versions]');
  const n = (await api<{ key: string }[]>(page, 'methods.list', { includeDrafts: true })).filter((m) => m.key === simpleMethod.key).length;
  expect(n).toBeGreaterThan(1);
  await expect(versions.getByRole('heading', { level: 2, name: `Versions (${n})`, exact: true })).toBeVisible();
  await expect(versions).not.toHaveAttribute('open', '');
  await expect(versions.locator('table')).toBeHidden();

  // (iii) Parties repliées, avec leur nombre ; noms internes absents de ce qui se voit.
  for (const [id, titre] of [
    ['sv-project', `Champs du projet (${simpleMethod.projectFields.length})`],
    ['sv-types', `Types d’éléments (${simpleMethod.objectTypes.length})`],
    ['sv-workflows', `Statuts (${simpleMethod.workflows.length})`],
    ['sv-views', `Vues (${simpleMethod.views.length})`],
    ['sv-phases', `Étapes (${simpleMethod.phases.length})`],
  ] as const) {
    await expect(page.locator(`#${id}`)).toHaveText(titre);
    await expect(page.locator(`section[aria-labelledby="${id}"] details`)).not.toHaveAttribute('open', '');
  }
  await expect(page.locator('#sv-dashboard')).toHaveText(/^Tableau de bord \(\d+\)$/);
  await expect(page.locator('section[aria-labelledby="sv-project"] table')).toBeHidden();
  const visibles = page.locator('code.studio-key:visible');
  await expect(visibles).toHaveCount(0);
  const interne = simpleMethod.projectFields.find((f) => f.key.includes('_'))!.key;
  await expect(lecture).not.toContainText(simpleMethod.key, { useInnerText: true });
  await expect(lecture).not.toContainText(interne, { useInnerText: true });
  // Page courte à l'ouverture (NOV-14 : 9 746 px avant) : au plus deux hauteurs de fenêtre.
  const hauteur = await lecture.evaluate((el) => (el as unknown as { scrollHeight: number }).scrollHeight);
  const fenetre = page.viewportSize()?.height ?? (await page.evaluate(() => (globalThis as unknown as { innerHeight: number }).innerHeight));
  expect(hauteur, `hauteur de la page ${hauteur} px pour une fenêtre de ${fenetre} px`).toBeLessThanOrEqual(2 * fenetre);
  await shot(page, 'dsa20-01-lecture-repliee');

  // Déplier « Versions » : tableau Version / État / Action ; boutons « Ouvrir » alignés sur la même colonne.
  await versions.locator('summary').click();
  await expect(versions.locator('table')).toBeVisible();
  await expect(versions.getByRole('columnheader')).toHaveText(['Version', 'État', 'Action']);
  await expect(versions.locator('tbody tr[aria-current="true"]')).toContainText(v);
  const droites = await versions.locator('tbody td.studio-lecture-action .btn').evaluateAll((els) => els.map((e) => Math.round((e as unknown as { getBoundingClientRect(): { right: number } }).getBoundingClientRect().right)));
  expect(droites.length).toBe(n - 1);
  expect(new Set(droites).size, `bords droits des boutons : ${droites.join(', ')}`).toBe(1);

  // « Détails techniques » : les noms internes y sont, une fois déplié.
  const technique = page.locator('details[data-method-technical]');
  await expect(technique).not.toHaveAttribute('open', '');
  await technique.locator('summary').click();
  await expect(technique.getByText(simpleMethod.key, { exact: true })).toBeVisible();
  await expect(technique.getByText(interne, { exact: true })).toBeVisible();
  await shot(page, 'dsa20-02-versions-et-details-techniques');

  // « Utiliser pour un projet » : la création d'un projet s'ouvre, cette méthode et cette version déjà choisies.
  await lecture.locator('.btn-primary').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Nom du projet')).toBeVisible();
  await dialog.getByLabel('Nom du projet').fill('Projet lu');
  await dialog.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(dialog).toBeHidden();
  const projets = await api<{ name: string; methodKey: string; methodVersion: string }[]>(page, 'projects.list', {});
  expect(projets.filter((p) => p.name === 'Projet lu').map((p) => [p.methodKey, p.methodVersion])).toEqual([[simpleMethod.key, v]]);

  // (iv) Méthode de l'espace publiée : même bouton principal ; archivée pendant qu'on la lit : plus aucun bouton principal,
  // « Restaurer » reste offert, secondaire.
  const d0 = await api<Rec>(page, 'methods.createDraft', { from: { key: simpleMethod.key, version: v }, key: 'user.lue', version: '1.0.0', name: 'Méthode lue' });
  await api(page, 'methods.publish', { key: d0.key, version: d0.version, checksum: d0.checksum });
  await rubrique(page, 'Méthodes');
  await cartesCompletes(page);
  await carte(page, 'Méthode lue').getByRole('button', { name: 'Ouvrir la version 1.0.0 de « Méthode lue »', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: /Méthode lue v1\.0\.0/ })).toBeVisible();
  await expect(page.locator('.studio-lecture .btn-primary')).toHaveText('Utiliser pour un projet');
  await api(page, 'methods.deprecate', { key: 'user.lue', version: '1.0.0', reason: 'Essai' });
  await expect(page.locator('[data-deprecation]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Restaurer la version 1.0.0 de « Méthode lue »' })).toBeVisible();
  await expect(page.locator('.studio-lecture .btn-primary')).toHaveCount(0);
  await app.close();
});
