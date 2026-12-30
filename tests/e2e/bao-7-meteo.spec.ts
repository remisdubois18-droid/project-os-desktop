/**
 * BAO-7, étape 1, résultat 5 (UC-15) — application construite : créer un point d'avancement depuis l'onglet « Points
 * d'avancement » (météo choisie par la personne), voir la météo au tableau de bord (symbole et mot), thème sombre lisible
 * (contraste AA de la météo relevé dans la page). Les cas de comptes limités (lecture seule, compte sans le groupe des
 * points) ont été retirés avec le travail en équipe (D-313) : V1 est locale, un seul utilisateur.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { releveContraste } from './helpers/sm29-releves';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';
import { deplierDetailTableauDeBord } from './helpers/blocs-replies';

const THEME_KEY = 'projectos.ui.theme';
const chooseTheme = (page: Page, value: string) => page.evaluate(`localStorage.setItem('${THEME_KEY}', '${value}'); window.dispatchEvent(new StorageEvent('storage', { key: '${THEME_KEY}' }))`);
const card = (page: Page) => page.locator('[data-cockpit="meteo"]');

test('météo du projet : point créé à l’écran, météo au tableau de bord, thème sombre, compte en lecture seule', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.getByLabel('Nom de l’Espace de travail').fill('Météo');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Meteo'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet suivi');
  await page.getByRole('button', { name: 'Créer le projet' }).click();

  // Tableau de bord : encart vide, lien vers les points.
  await expect(card(page)).toContainText('Aucun point d’avancement.');
  await deplierDetailTableauDeBord(page); // ERG-11 (audit du 21/12) : encarts des modules sous « Voir le détail »
  await card(page).getByRole('button', { name: 'Points d’avancement' }).click();
  const tab = page.getByTestId('reports-tab');
  await expect(tab).toBeVisible();
  await page.getByRole('button', { name: '+ Point d’avancement' }).click();
  const form = page.getByRole('form', { name: 'Enregistrer le point' });
  // Aucune météo proposée d'avance : la personne la choisit.
  for (const label of ['Bon', 'À surveiller', 'En difficulté']) await expect(form.getByRole('radio', { name: label })).not.toBeChecked();
  await form.getByRole('radio', { name: 'À surveiller' }).check();
  await form.getByLabel('Commentaire').fill('Livraison du lot 2 décalée');
  await form.getByRole('button', { name: 'Enregistrer le point' }).click();
  await expect(form).toBeHidden();
  await expect(tab.locator('.report-entry')).toHaveCount(1);
  await expect(tab.locator('.report-entry')).toContainText('À surveiller');
  await expect(tab.locator('.report-entry')).toContainText('Livraison du lot 2 décalée');

  // Modifier la météo.
  await tab.getByRole('button', { name: /Modifier la météo du point/ }).click();
  const edit = page.getByRole('form', { name: 'Enregistrer la météo' });
  await edit.getByRole('radio', { name: 'En difficulté' }).check();
  await edit.getByRole('button', { name: 'Enregistrer la météo' }).click();
  // Le formulaire est dans la ligne et contient déjà « En difficulté » : attendre sa fermeture, sinon on quitte l'écran avant l'enregistrement.
  await expect(edit).toBeHidden();
  await expect(tab.locator('.report-entry')).toContainText('En difficulté');

  // Tableau de bord : symbole et mot, commentaire.
  await ongletProjet(page, 'Tableau de bord');
  await expect(card(page)).toContainText('En difficulté');
  await expect(card(page).locator('.sign-weather-bad')).toHaveCount(1);
  await expect(card(page)).toContainText('Livraison du lot 2 décalée');

  // Thème sombre : la météo reste lisible (aucun texte de l'encart sous le seuil AA).
  await chooseTheme(page, 'sombre');
  await expect.poll(() => page.evaluate(`document.documentElement.getAttribute('data-theme')`)).toBe('dark');
  const releve = await releveContraste(page);
  const meteoSous = releve.pires.filter((p) => /En difficulté|⛈|Livraison|Météo du projet|Points d’avancement/.test(p.texte));
  expect(meteoSous, JSON.stringify(releve.pires)).toEqual([]);
  await chooseTheme(page, 'clair');
  expect(erreurs).toEqual([]);
  await app.close();
});
