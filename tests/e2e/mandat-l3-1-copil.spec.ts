/**
 * MANDAT-AUTONOMIE, tranche l3-1 (D-288 ; L3.8-a, L3.8-b, L3.8-g) — application construite, geste du chef de projet : deux points
 * d'avancement successifs (une décision est apparue entre les deux). « Préparer le rapport » est offert sur **chaque** point ;
 * demandé sur le premier, l'onglet « Communications » montre dans l'aperçu du texte « Rapport d'avancement ou de comité » la
 * météo, le commentaire et les retards **de ce point**, sans la décision ni la météo du second. Demandé ensuite sur le second,
 * l'aperçu montre le second. Revenu sans choix (onglet rouvert directement), l'onglet reprend le dernier point, comme avant.
 * Limite écrite : la personne choisit encore le texte dans la liste (l'onglet « Communications » n'est pas dans la tranche).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';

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

async function newPoint(page: Page, date: string, weather: string, note: string): Promise<void> {
  const tab = page.getByTestId('reports-tab');
  await tab.getByRole('button', { name: 'Nouveau point' }).click();
  const form = page.getByRole('form', { name: 'Enregistrer le point' });
  await form.getByLabel('Date du point').fill(date);
  await form.getByRole('radio', { name: weather }).check();
  await form.getByLabel('Commentaire').fill(note);
  await form.getByRole('button', { name: 'Enregistrer le point' }).click();
  await expect(form).toBeHidden();
}

test('COPIL : préparer le rapport du premier de deux points, sans rien du second', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.getByLabel('Nom de l’espace').fill('Comité');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Comite'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet COPIL');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill('Relancer le fournisseur');
  await dialog.getByLabel('Échéance').fill('2020-01-06');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  const projectId = (await api<Array<{ id: string; name: string }>>(page, 'projects.list')).find((p) => p.name === 'Projet COPIL')!.id;

  // Premier point, puis une décision apparaît, puis le second point.
  await page.locator('[data-cockpit="meteo"]').getByRole('button', { name: 'Points d’avancement' }).click();
  const tab = page.getByTestId('reports-tab');
  await newPoint(page, '2026-11-19', 'À surveiller', 'Comité du jeudi');
  await api(page, 'items.create', { projectId, typeKey: 'decision', title: 'Décision du second comité' });
  await newPoint(page, '2026-12-03', 'En difficulté', 'Hébergeur en retard');
  await expect(tab.locator('.report-entry')).toHaveCount(2);
  // L3.8-a : le bouton est offert sur chaque point.
  await expect(tab.getByRole('button', { name: /Préparer le rapport du point/ })).toHaveCount(2);

  // Préparer le rapport du premier point : l'onglet « Communications » s'ouvre sur lui.
  await tab.getByRole('button', { name: 'Préparer le rapport du point du 19/11/2026' }).click();
  await expect(page.locator('[data-comm="racine"]')).toBeVisible();
  await page.getByLabel('Modèle standard').selectOption({ label: 'Rapport d’avancement ou de comité' });
  await page.getByRole('button', { name: 'Ajouter ce standard' }).click();
  const apercu = page.locator('[data-comm="apercu"]');
  await expect(apercu).toContainText('⛅ À surveiller (point du 19/11/2026)');
  await expect(apercu).toContainText('Comité du jeudi');
  await expect(apercu).toContainText('Relancer le fournisseur');
  await expect(apercu).toContainText('Premier point : rien à comparer.');
  await expect(apercu).toContainText('Projet COPIL au 19/11/2026.');
  // L3.8-g : rien du second point ni du jour.
  for (const t of ['Décision du second comité', 'En difficulté', 'Hébergeur en retard']) await expect(apercu, t).not.toContainText(t);

  // Le second point, demandé ensuite : ses propres valeurs.
  await ongletProjet(page, 'Points d’avancement');
  await tab.getByRole('button', { name: 'Préparer le rapport du point du 03/12/2026' }).click();
  await expect(page.locator('[data-comm="racine"]')).toBeVisible();
  await page.locator('[data-comm="liste"]').getByRole('button', { name: 'Rapport d’avancement ou de comité' }).click();
  await expect(apercu).toContainText('⛈ En difficulté (point du 03/12/2026)');
  await expect(apercu).toContainText('Décision du second comité');
  await expect(apercu).not.toContainText('Comité du jeudi');

  // Onglet rouvert directement, sans choix : le dernier point, comme avant (aucun choix ancien ne persiste).
  await ongletProjet(page, 'Points d’avancement');
  await tab.getByRole('button', { name: 'Préparer le rapport du point du 19/11/2026' }).click();
  await expect(page.locator('[data-comm="racine"]')).toBeVisible();
  await ongletProjet(page, 'Tableau de bord');
  await ongletProjet(page, 'Communications');
  await page.locator('[data-comm="liste"]').getByRole('button', { name: 'Rapport d’avancement ou de comité' }).click();
  await expect(apercu).toContainText('⛈ En difficulté (point du 03/12/2026)');
  expect(erreurs).toEqual([]);
  await app.close();
});
