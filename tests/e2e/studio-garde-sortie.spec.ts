/**
 * U-11 (coordination) — garde de sortie du Studio des méthodes (MC71-UA-5, MC74-UC-1), dans l'application assemblée.
 * Brouillon modifié : passer à une autre rubrique ou cliquer de nouveau sur « Méthodes » demande la confirmation de
 * « Retour aux méthodes » ; refus → on reste et la saisie est gardée, la garde est encore consultée ensuite ; accord → on
 * part, sans enregistrer. Brouillon propre, brouillon enregistré, consultation d'une version : départ direct, sans
 * dialogue (W5-1 : fenêtre de l'application, plus la boîte du système). Après un départ de l'éditeur à l'intérieur du Studio (retour au catalogue, nouveau clic accepté), la garde
 * est retirée : aucune confirmation n'apparaît plus sur le catalogue.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';
import { rubrique } from './helpers/espaces';

const LEAVE = 'Des modifications ne sont pas enregistrées. Quitter sans les enregistrer ?';
const DRAFT_ROW = 'tr[data-method="user.methode_simple_copie@1.0.0"]';

const heading = (page: Page, name: string | RegExp) => page.getByRole('heading', typeof name === 'string' ? { name, exact: true } : { name });

test('Studio : garde de sortie d’un brouillon modifié (autre rubrique, nouveau clic sur « Méthodes », retour au catalogue)', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  // W5-1 : la garde de sortie est la fenêtre de l'application (« Quitter sans enregistrer ? », commune à tous les formulaires), jamais une boîte du
  // système : `page.on('dialog')` fait échouer l'essai. `fenetre` relève chaque fenêtre posée et la réponse donnée.
  const natives: string[] = [];
  page.on('dialog', (d) => {
    natives.push(d.message());
    void d.dismiss();
  });
  const quitter = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });
  const seen: string[] = [];
  const fenetre = async (bouton: 'Continuer la saisie' | 'Quitter sans enregistrer') => {
    await expect(quitter).toBeVisible();
    seen.push(await quitter.getByRole('paragraph').innerText());
    await quitter.getByRole('button', { name: bouton }).click();
    await expect(quitter).toBeHidden();
  };

  await page.getByLabel('Nom de l’Espace de travail').fill('Garde');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Garde'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Garde');

  // Brouillon créé par copie, encore propre : départ direct vers « Mon travail », sans dialogue.
  await rubrique(page, 'Méthodes');
  await page.getByRole('button', { name: 'Copier « Méthode simple » v1.3.0' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(heading(page, /Méthode simple \(copie\)/)).toBeVisible();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  await rubrique(page, 'Mon travail');
  await expect(heading(page, 'Mon travail')).toBeVisible();
  expect(seen).toHaveLength(0);

  // Brouillon modifié, autre rubrique : confirmation ; refus → on reste, saisie gardée.
  const name = page.getByLabel('Nom de la méthode');
  await rubrique(page, 'Méthodes');
  await page.getByRole('button', { name: 'Modifier « Méthode simple (copie) » v1.0.0' }).click();
  await ouvrirReglagesDetailles(page);
  await name.fill('Méthode de démonstration');
  await expect(page.getByText('Modifications non enregistrées')).toBeVisible();
  await rubrique(page, 'Mon travail');
  await fenetre('Continuer la saisie');
  await expect(name).toHaveValue('Méthode de démonstration');
  await expect(page.getByText('Modifications non enregistrées')).toBeVisible();
  await expect(heading(page, 'Mon travail')).toBeHidden();

  // Nouveau clic sur « Méthodes » refusé : on reste ; la garde est encore là (MC74-UC-1).
  await rubrique(page, 'Méthodes');
  await fenetre('Continuer la saisie');
  await expect(name).toHaveValue('Méthode de démonstration');

  // Nouveau clic accepté : retour au catalogue, rien n'est enregistré. La garde de l'éditeur est retirée : la sortie du
  // catalogue se fait sans dialogue.
  await rubrique(page, 'Méthodes');
  await fenetre('Quitter sans enregistrer');
  await expect(heading(page, 'Méthodes')).toBeVisible();
  expect(seen).toHaveLength(3);
  await expect(page.locator(DRAFT_ROW)).toContainText('Méthode simple (copie)');
  await rubrique(page, 'Mon travail');
  await expect(heading(page, 'Mon travail')).toBeVisible();
  expect(seen).toHaveLength(3);

  // Brouillon modifié, autre rubrique, accord : on part ; la saisie n'est pas enregistrée.
  await rubrique(page, 'Méthodes');
  await page.getByRole('button', { name: 'Modifier « Méthode simple (copie) » v1.0.0' }).click();
  await ouvrirReglagesDetailles(page);
  await name.fill('Méthode de démonstration');
  await expect(page.getByText('Modifications non enregistrées')).toBeVisible();
  await rubrique(page, 'Vue d’ensemble');
  await fenetre('Quitter sans enregistrer');
  // D-348 : la garde retient le changement de partie ; acceptée, la partie « Portefeuille » s'ouvre sur son premier écran
  // (« Vue d’ensemble » depuis l'audit du 21/12, NOV-13).
  await expect(heading(page, 'Vue d’ensemble du portefeuille')).toBeVisible();
  await rubrique(page, 'Vue d’ensemble');
  await expect(heading(page, 'Vue d’ensemble du portefeuille')).toBeVisible();
  expect(seen).toHaveLength(4);
  await rubrique(page, 'Méthodes');
  await expect(page.locator(DRAFT_ROW)).toContainText('Méthode simple (copie)');
  await expect(page.locator(DRAFT_ROW)).not.toContainText('Méthode de démonstration');

  // « Retour aux méthodes » (W4-4) : même phrase, dans la fenêtre de l'application (pas une boîte du système) ; « Continuer la
  // saisie » garde l'éditeur et la saisie, « Quitter sans enregistrer » retire la garde : la sortie du catalogue est directe.
  await page.getByRole('button', { name: 'Modifier « Méthode simple (copie) » v1.0.0' }).click();
  await ouvrirReglagesDetailles(page);
  await name.fill('Méthode de démonstration');
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
  await expect(quitter.getByRole('paragraph')).toHaveText(LEAVE);
  await quitter.getByRole('button', { name: 'Continuer la saisie' }).click();
  await expect(quitter).toBeHidden();
  await expect(name).toHaveValue('Méthode de démonstration');
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
  await quitter.getByRole('button', { name: 'Quitter sans enregistrer' }).click();
  await expect(heading(page, 'Méthodes')).toBeVisible();
  expect(seen).toHaveLength(4);
  await rubrique(page, 'Mon travail');
  await expect(heading(page, 'Mon travail')).toBeVisible();
  expect(seen).toHaveLength(4);

  // Brouillon enregistré : plus rien à perdre, départ direct. Brouillon propre et consultation : le nouveau clic sur
  // « Méthodes » ramène au catalogue sans dialogue.
  await rubrique(page, 'Méthodes');
  await page.getByRole('button', { name: 'Modifier « Méthode simple (copie) » v1.0.0' }).click();
  await ouvrirReglagesDetailles(page);
  await name.fill('Méthode enregistrée');
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  await rubrique(page, 'Méthodes');
  await expect(heading(page, 'Méthodes')).toBeVisible();
  await expect(page.locator(DRAFT_ROW)).toContainText('Méthode enregistrée');
  await page.getByRole('button', { name: 'Consulter « Méthode simple » v1.3.0' }).click();
  await expect(heading(page, /Méthode simple v1\.3\.0/)).toBeVisible();
  await rubrique(page, 'Méthodes');
  await expect(heading(page, 'Méthodes')).toBeVisible();
  await page.getByRole('button', { name: 'Modifier « Méthode enregistrée » v1.0.0' }).click();
  await expect(heading(page, /Méthode enregistrée/)).toBeVisible();
  await rubrique(page, 'Mon travail');
  await expect(heading(page, 'Mon travail')).toBeVisible();

  expect(seen).toHaveLength(4);
  expect(seen.every((m) => m === LEAVE)).toBe(true);
  expect(natives, 'aucune boîte du système').toEqual([]);
  await app.close();
});
