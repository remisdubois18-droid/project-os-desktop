/**
 * MANDAT-AUTONOMIE, tranche l3-1b (D-288 ; L3.8-a, Demande BAO-7-D6) — application construite, geste du chef de projet : deux
 * points d'avancement. « Préparer le rapport » du premier ouvre « Communications » **sur ce point** : bandeau « Rapport du point
 * du 19/11/2026 », « Partir d’un modèle » déjà réglé sur « Rapport d'avancement ou de comité » (le projet n'en a pas encore de copie) ;
 * un clic sur « Ajouter ce standard » suffit, l'aperçu montre ce point. Pour le second point, la copie du projet est sélectionnée
 * d'elle-même (aucun choix dans la liste). Ouvert directement ensuite, l'onglet garde son comportement d'avant : aucun bandeau,
 * aucune sélection ; le texte choisi à la main reprend le dernier point.
 * Panne : le point choisi est supprimé pendant que l'onglet est ouvert sur lui : le bandeau dit « point introuvable ou
 * illisible », l'aperçu passe « à compléter », jamais le dernier point à sa place.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';
import { deplierDetailTableauDeBord } from './helpers/blocs-replies';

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

/** Espace, projet « Projet COPIL », deux points (19/11 « À surveiller », 03/12 « En difficulté ») ; reste sur « Points d'avancement ». */
async function start(page: Page, workspaces: string): Promise<string> {
  await page.getByLabel('Nom de l’Espace de travail').fill('Comité');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(workspaces, 'Comite'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet COPIL');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('button', { name: '+ Action' })).toBeVisible();
  const projectId = (await api<Array<{ id: string; name: string }>>(page, 'projects.list')).find((p) => p.name === 'Projet COPIL')!.id;
  await deplierDetailTableauDeBord(page); // ERG-11 (audit du 21/12) : encarts des modules sous « Voir le détail »
  await page.locator('[data-cockpit="meteo"]').getByRole('button', { name: 'Points d’avancement' }).click();
  await newPoint(page, '2026-11-19', 'À surveiller', 'Comité du jeudi');
  await newPoint(page, '2026-12-03', 'En difficulté', 'Hébergeur en retard');
  await expect(page.getByTestId('reports-tab').locator('.report-entry')).toHaveCount(2);
  return projectId;
}

const TEXTE = 'Rapport d’avancement ou de comité';

test('COPIL : « Préparer le rapport » d’un point ouvre « Communications » sur ce point, texte du rapport déjà choisi', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await start(page, s.workspaces);
  const tab = page.getByTestId('reports-tab');
  const bandeau = page.locator('[data-comm="point-choisi"]');
  const apercu = page.locator('[data-comm="apercu"]');
  const liste = page.locator('[data-comm="liste"]');

  // Premier point : aucune copie du texte dans le projet ; le standard est déjà choisi, « Ajouter ce standard » suffit.
  await tab.getByRole('button', { name: 'Préparer le rapport du point du 19/11/2026' }).click();
  await expect(page.locator('[data-comm="racine"]')).toBeVisible();
  await expect(bandeau).toContainText('Rapport du point du 19/11/2026');
  await expect(page.getByLabel('Partir d’un modèle')).toHaveValue('rapport_comite');
  await page.getByRole('button', { name: 'Ajouter ce standard' }).click();
  await expect(liste.getByRole('button', { name: TEXTE })).toHaveAttribute('aria-current', 'true');
  await expect(apercu).toContainText('⛅ À surveiller (point du 19/11/2026)');
  await expect(apercu).toContainText('Comité du jeudi');
  for (const t of ['En difficulté', 'Hébergeur en retard']) await expect(apercu, t).not.toContainText(t);

  // Second point : la copie du projet est sélectionnée d'elle-même, sans clic dans la liste.
  await ongletProjet(page, 'Points d’avancement');
  await tab.getByRole('button', { name: 'Préparer le rapport du point du 03/12/2026' }).click();
  await expect(bandeau).toContainText('Rapport du point du 03/12/2026');
  await expect(liste.getByRole('button', { name: TEXTE })).toHaveAttribute('aria-current', 'true');
  await expect(apercu).toContainText('⛈ En difficulté (point du 03/12/2026)');
  await expect(apercu).not.toContainText('Comité du jeudi');

  // Retour au premier point : le bandeau et l'aperçu suivent, toujours sans clic dans la liste.
  await ongletProjet(page, 'Points d’avancement');
  await tab.getByRole('button', { name: 'Préparer le rapport du point du 19/11/2026' }).click();
  await expect(bandeau).toContainText('Rapport du point du 19/11/2026');
  await expect(apercu).toContainText('⛅ À surveiller (point du 19/11/2026)');

  // Reclic sur l'onglet « Communications » déjà affiché (relecture R1) : rien ne change — bandeau, sélection et saisie restent.
  const corps = page.getByLabel('Corps du message');
  await corps.fill('SAISIE-POINT {{meteo}}');
  await ongletProjet(page, 'Communications');
  await expect(bandeau).toContainText('Rapport du point du 19/11/2026');
  await expect(liste.getByRole('button', { name: TEXTE })).toHaveAttribute('aria-current', 'true');
  await expect(corps).toHaveValue('SAISIE-POINT {{meteo}}');
  await expect(apercu).toContainText('SAISIE-POINT');

  // Ouvert directement (autre onglet, puis « Communications ») : comportement d'avant, aucun choix ancien ne persiste.
  // RCI-05 (audit du 21/12/2026) : le texte tapé n'est pas enregistré ; quitter la rubrique le demande d'abord.
  await page.getByRole('navigation', { name: 'Menu du projet' }).locator('[data-espace="tableau"]').click();
  const garde = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });
  await garde.getByRole('button', { name: 'Quitter sans enregistrer' }).click();
  await expect(garde).toBeHidden();
  await ongletProjet(page, 'Tableau de bord');
  await ongletProjet(page, 'Communications');
  await expect(page.locator('[data-comm="racine"]')).toBeVisible();
  await expect(bandeau).toHaveCount(0);
  await expect(liste.getByRole('button', { name: TEXTE })).toHaveAttribute('aria-current', 'false');
  await expect(page.getByText('Choisissez une communication')).toBeVisible();
  await expect(page.getByLabel('Partir d’un modèle')).not.toHaveValue('rapport_comite');
  await liste.getByRole('button', { name: TEXTE }).click();
  await expect(apercu).toContainText('⛈ En difficulté (point du 03/12/2026)');
  expect(erreurs).toEqual([]);
  await app.close();
});

test('COPIL, panne : point choisi supprimé pendant la préparation : bandeau « introuvable », jamais le dernier point', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  const projectId = await start(page, s.workspaces);
  await api(page, 'communications.copyStandard', { projectId, standardKey: 'rapport_comite' });
  const first = (await api<Array<{ id: string; reportDate: string }>>(page, 'report.list', { projectId })).find((r) => r.reportDate === '2026-11-19')!;
  const tab = page.getByTestId('reports-tab');
  const bandeau = page.locator('[data-comm="point-choisi"]');
  const apercu = page.locator('[data-comm="apercu"]');

  await tab.getByRole('button', { name: 'Préparer le rapport du point du 19/11/2026' }).click();
  await expect(bandeau).toContainText('Rapport du point du 19/11/2026');
  await expect(apercu).toContainText('Comité du jeudi');

  // Le point disparaît (autre personne, autre poste) pendant que l'onglet est ouvert sur lui.
  await api(page, 'report.remove', { id: first.id });
  await expect(bandeau).toContainText('point introuvable ou illisible');
  await expect(bandeau).not.toContainText('19/11/2026');
  await expect(apercu).not.toContainText('Comité du jeudi');
  await expect(apercu).toContainText('à compléter');
  for (const t of ['En difficulté', 'Hébergeur en retard', 'point du 03/12/2026']) await expect(apercu, t).not.toContainText(t);
  // Le texte du rapport reste sélectionné : la personne voit ce qui manque, au lieu d'un autre point.
  await expect(page.locator('[data-comm="liste"]').getByRole('button', { name: TEXTE })).toHaveAttribute('aria-current', 'true');
  expect(erreurs).toEqual([]);
  await app.close();
});
