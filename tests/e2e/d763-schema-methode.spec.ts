/**
 * D-763 à D-766 — schéma de la méthode dans l'application assemblée : un clic ouvre les réglages de chaque sorte de case, on ajoute, on glisse
 * un document vers une autre étape puis sur une validation, on fait de même au clavier, « Annuler » rend l'état d'avant ; la méthode
 * enregistrée porte le changement ; la version consultée montre le même schéma, sans rien à modifier.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, optionsCreation, sandbox } from './app';
import { rubrique } from './helpers/espaces';
import { ouvrirToutesLesVersions } from './helpers/studio-galerie';

const frise = (page: Page) => page.getByRole('region', { name: 'Frise des étapes' });
/** Case par son nom : une case cite aussi, dessous, la validation qui la demande. */
const carte = (page: Page, nom: string) => frise(page).locator('.studio-map-card').filter({ has: page.locator('.studio-map-name', { hasText: nom }) }).first();
const etape = (page: Page, rang: number) => frise(page).locator('.studio-map-list > li').nth(rang - 1);
const panneau = (page: Page, nom: string) => page.getByRole('region', { name: nom, exact: true });
const debordement = (page: Page) => page.evaluate(`(() => { const c = document.querySelector('.content'); return c.scrollWidth - c.clientWidth; })()`) as Promise<number>;

async function ouvrir() {
  const s = sandbox();
  const { app, page } = await launch(s, { depliages: false });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Nom de l’Espace de travail').fill('Schéma');
  await optionsCreation(page);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Schéma'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Schéma');
  await rubrique(page, 'Méthodes');
  await page.getByRole('button', { name: 'Méthodes prêtes à l’emploi…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Ajouter à l’Espace de travail «\sÉtapes contrôlées/ }).last().click();
  await expect(page.getByRole('dialog')).toBeHidden();
  return { app, page };
}
async function copier(page: Page) {
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
  await ouvrirToutesLesVersions(page);
  await page.getByRole('button', { name: /^Copier «\sÉtapes contrôlées/ }).last().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nom de la méthode').fill('Projets de la direction');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { name: /Projets de la direction/ })).toBeVisible();
  // La ligne du contrôle arrive au-dessus du schéma : avant elle, les cases bougent encore sous la souris.
  await expect(page.getByText('Validation : aucune erreur bloquante.')).toBeVisible();
}

test('le schéma se lit, puis règle chaque élément d’un clic', async () => {
  const { app, page } = await ouvrir();
  // En lecture : le schéma de la version, sans rien à modifier.
  const lecture = page.getByRole('region', { name: 'Schéma de la méthode' });
  await expect(lecture.locator('.studio-map-card').filter({ hasText: 'Lettre de mission' })).toHaveCount(1);
  await expect(lecture.getByRole('button')).toHaveCount(0);

  await copier(page);
  await expect(page.getByRole('button', { name: 'Schéma', exact: true })).toHaveAttribute('aria-pressed', 'true');

  // Un document : son panneau, le focus sur son nom, et le nom changé se lit aussitôt dans la case.
  await carte(page, 'Lettre de mission').click();
  await expect(page.getByRole('heading', { level: 2, name: 'Lettre de mission' })).toBeFocused();
  await expect(carte(page, 'Lettre de mission')).toHaveAttribute('aria-current', 'true');
  await panneau(page, 'Lettre de mission').getByLabel(/^Nom du document/).fill('Lettre de cadrage');
  await expect(carte(page, 'Lettre de cadrage')).toBeVisible();
  await panneau(page, 'Lettre de cadrage').getByLabel(/^Obligation du document/).selectOption({ label: 'Facultatif' });
  await expect(carte(page, 'Lettre de cadrage')).toContainText('facultatif');
  // Échap : le focus revient à la case.
  await page.keyboard.press('Escape');
  await expect(carte(page, 'Lettre de cadrage')).toBeFocused();

  // Une réunion, une validation, la sortie d'une étape, la fin du projet, la clôture.
  await carte(page, 'Comité de lancement').click();
  await expect(page.getByRole('heading', { level: 2, name: 'Comité de lancement' })).toBeFocused();
  await carte(page, 'Personnes concernées identifiées').click();
  await expect(page.getByRole('heading', { level: 2, name: 'Personnes concernées identifiées' })).toBeFocused();
  await expect(panneau(page, 'Personnes concernées identifiées').locator('[data-point]')).toHaveCount(1);
  await carte(page, 'Lancement accepté').click();
  await expect(panneau(page, 'Lancement accepté').getByLabel(/^Rôle décideur du jalon/)).toBeVisible();
  await panneau(page, 'Lancement accepté').getByRole('button', { name: 'Voir toute l’étape' }).click();
  await expect(panneau(page, 'Étape Lancement')).toBeVisible();
  await frise(page).getByRole('button', { name: 'Fin du projet', exact: true }).click();
  await panneau(page, 'Fin du projet').getByRole('button', { name: 'Régler la clôture' }).click();
  await expect(page.getByLabel('Libellé (jalon de clôture du projet)')).toBeVisible();

  // Statuts, règles et rôles : dans la même page.
  const partout = page.getByRole('region', { name: 'Dans toute la méthode' });
  await partout.getByRole('button', { name: /^Statuts\s: Suivi des actions/ }).click();
  await expect(page.getByLabel('Nom des statuts')).toHaveValue(/Suivi des actions/);
  await partout.getByRole('button', { name: /^Règles/ }).click();
  await expect(page.getByRole('button', { name: 'Ajouter une règle de la méthode' })).toBeVisible();
  await partout.getByRole('button', { name: /^Rôles de projet/ }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Rôles de projet' })).toBeFocused();

  // La page ne défile jamais de côté.
  for (const [w, h] of [[1440, 900], [1366, 768], [1024, 640], [640, 800]] as const) {
    await page.setViewportSize({ width: w, height: h });
    expect(await debordement(page), `${w}×${h}`).toBeLessThanOrEqual(1);
  }
  await app.close();
});

test('ajouter, glisser vers une étape puis sur une validation, au clavier aussi ; « Annuler » ; enregistré', async () => {
  const { app, page } = await ouvrir();
  await copier(page);

  // Assez haut pour que la case et sa cible soient à l'écran ensemble : l'outil d'essai ferait défiler la page en plein glisser.
  await page.setViewportSize({ width: 1440, height: 1500 });
  // Glisser le document vers « Préparation », puis sur une validation de l'étape 3.
  await carte(page, 'Lettre de mission').dragTo(etape(page, 2).getByRole('group', { name: 'Documents' }));
  await expect(etape(page, 2)).toContainText('Lettre de mission');
  await expect(etape(page, 1)).not.toContainText('Lettre de mission');
  // L'étape, elle, n'a pas bougé.
  await expect(etape(page, 2).locator('.studio-frise-button')).toHaveText('2. Préparation');
  // Un document obligatoire n'est pas demandé par un point pour information : refusé en clair, rien ne bouge.
  await carte(page, 'Lettre de mission').dragTo(carte(page, 'Écarts hors tolérance traités'));
  await expect(page.getByText(/«\sLettre de mission\s» ne peut pas être obligatoire pour le point/)).toBeVisible();
  await expect(etape(page, 2)).toContainText('Lettre de mission');
  await carte(page, 'Lettre de mission').click();
  await panneau(page, 'Lettre de mission').getByLabel(/^Obligation du document/).selectOption({ label: 'Facultatif' });
  await carte(page, 'Lettre de mission').dragTo(carte(page, 'Écarts hors tolérance traités'));
  await expect(etape(page, 3)).toContainText('Lettre de mission');
  await expect(carte(page, 'Lettre de mission')).toContainText('pour « Écarts hors tolérance traités »');
  // Lâché à sa place : rien n'est modifié, « Rétablir » garde ce qu'il avait.
  const annulerUn = page.getByRole('button', { name: 'Annuler la dernière modification', exact: true });
  const retablir = page.getByRole('button', { name: 'Rétablir la modification annulée', exact: true });
  await annulerUn.click();
  await carte(page, 'Lettre de mission').dragTo(etape(page, 2).getByRole('group', { name: 'Réunions' }));
  await expect(retablir).toBeEnabled();
  await retablir.click();
  await expect(etape(page, 3)).toContainText('Lettre de mission');
  // « Annuler », geste par geste : l'état d'avant.
  const annuler = page.getByRole('button', { name: 'Annuler la dernière modification', exact: true });
  await annuler.click();
  await expect(etape(page, 2)).toContainText('Lettre de mission');
  await annuler.click();
  await annuler.click();
  await expect(etape(page, 1)).toContainText('Lettre de mission');

  // Au clavier : la case, Entrée, puis « Étape » dans son panneau.
  await carte(page, 'Lettre de mission').focus();
  await page.keyboard.press('Enter');
  const choix = panneau(page, 'Lettre de mission').getByLabel('Étape', { exact: true });
  await choix.selectOption({ label: '2. Préparation' });
  await expect(etape(page, 2)).toContainText('Lettre de mission');
  await expect(choix).toHaveValue('1');

  // L'étape se prend par son nom : elle part avec ses cases.
  await etape(page, 2).locator('.studio-frise-button').dragTo(etape(page, 1).locator('.studio-frise-button'));
  await expect(etape(page, 1).locator('.studio-frise-button')).toHaveText('1. Préparation');
  await expect(etape(page, 1)).toContainText('Lettre de mission');
  await annuler.click();
  await expect(etape(page, 2).locator('.studio-frise-button')).toHaveText('2. Préparation');

  // Ajouter : le nom de l'élément neuf est prêt à être écrit.
  await frise(page).getByRole('button', { name: 'Nouvelle validation dans « Préparation »' }).click();
  await page.keyboard.type('Budget accepté');
  await expect(etape(page, 2).locator('[data-map="point"]')).toContainText('Budget accepté');
  await frise(page).getByRole('button', { name: 'Nouvelle réunion dans « Fin du projet »' }).click();
  await page.keyboard.type('Réunion de bilan');
  await expect(frise(page).getByRole('group', { name: 'Fin du projet' })).toContainText('Réunion de bilan');
  await frise(page).getByRole('button', { name: 'Nouveau document dans « Préparation »' }).click();
  await page.keyboard.type('Devis retenu');
  await expect(carte(page, 'Devis retenu')).toBeVisible();

  // Ctrl+Z hors d'un champ de texte retire le document neuf : le focus va à son étape, pas nulle part.
  await frise(page).getByRole('button', { name: 'Nouveau document dans « Préparation »' }).click();
  await page.locator('.studio-element-panel').getByLabel(/^Obligation du document/).focus();
  await page.keyboard.press('Control+z');
  await expect(etape(page, 2).locator('.studio-frise-button')).toBeFocused();
  await carte(page, 'Devis retenu').click();

  // Un problème mène à la case, qui le dit.
  await panneau(page, 'Devis retenu').getByLabel(/^Nom du document/).fill('');
  await expect(etape(page, 2).locator('[data-wrong]')).toContainText('à corriger');
  await page.getByRole('button', { name: 'Fin du projet', exact: true }).click();
  await page.getByRole('region', { name: 'Validation de la méthode' }).getByRole('button', { name: /document/i }).first().click();
  await expect(etape(page, 2).locator('[data-map="document"][aria-current="true"]')).toHaveCount(1);
  await page.locator('.studio-element-panel').getByLabel(/^Nom du document/).fill('Devis retenu');

  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  await page.reload();
  await rubrique(page, 'Méthodes');
  await ouvrirToutesLesVersions(page);
  await page.locator('tr[data-method]').filter({ hasText: 'Projets de la direction' }).getByRole('button', { name: /Modifier/ }).click();
  await expect(etape(page, 2)).toContainText('Lettre de mission');
  await expect(etape(page, 2)).toContainText('Devis retenu');
  await expect(etape(page, 2)).toContainText('Budget accepté');
  await app.close();
});
