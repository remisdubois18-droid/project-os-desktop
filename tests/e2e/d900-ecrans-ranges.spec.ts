/**
 * Corrections de l'audit des écrans du 29/12 (D-889, D-900 à D-902) : le bouton principal reste sur la ligne du titre, « Documents » n'a
 * qu'un bouton « Ajouter », « Nouveau projet » montre d'abord les types de projet et range à part les copies faites pour un projet.
 */
import { expect, test, type Page } from '@playwright/test';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { launch, sandbox, shot } from './app';
import { nouveauProjet, ouvrirProjet, partie, rubrique } from './helpers/espaces';
import { creerMesProjets } from './helpers/guide-exemple';
import { espaceProjet, ongletProjet, ongletsProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

/** Écart de hauteur entre le titre de la rubrique et le premier bouton de l'en-tête, et place de ce bouton. */
async function place(page: Page): Promise<{ meme: boolean; aDroite: boolean }> {
  const titre = (await page.getByTestId('project-tab-title').boundingBox())!;
  const bouton = (await page.locator('.project-header .btn-primary').first().boundingBox())!;
  return { meme: bouton.y < titre.y + titre.height && bouton.y + bouton.height > titre.y, aDroite: bouton.x > titre.x + titre.width };
}

test('le bouton principal ne change pas de ligne d’une rubrique à l’autre', async () => {
  test.setTimeout(120_000);
  const { app, page } = await launch(sandbox());
  await page.setViewportSize({ width: 1366, height: 768 });
  await creerMesProjets(page);
  const deploiement = METHOD_LIBRARY.find((e) => e.definition.key === 'pret.deploiement')!.definition;
  await appelPont(page, 'methods.importDefinition', { definition: deploiement });
  await appelPont(page, 'projects.create', { name: 'Nouveau téléphone pour tous les bureaux du site', methodKey: 'pret.deploiement' });
  await page.reload();
  await ouvrirProjet(page, 'Nouveau téléphone pour tous les bureaux du site');
  const rangement = async () => Object.fromEntries((await ongletsProjet(page)).map((f) => [f.famille, f.onglets]));
  // Le menu du projet se remplit après l'ouverture : attendre la rubrique, pas une lecture unique.
  await expect.poll(async () => (await rangement()).Planning ?? []).toContain('Déploiement');
  expect((await rangement())['Tâches']).not.toContain('Déploiement');
  for (const nom of ['Actions', 'Déploiement', 'Documents', 'Formations', 'Budget']) {
    await ongletProjet(page, nom, { exact: true });
    await expect(page.locator('.project-header .btn-primary').first()).toBeVisible();
    expect(await place(page), nom).toEqual({ meme: true, aDroite: true });
    await shot(page, `d900-${nom}`);
  }
  await app.close();
});

test('« Documents » : un seul bouton « Ajouter », ouvert aussi par Ctrl + N', async () => {
  const { app, page } = await launch(sandbox());
  await creerMesProjets(page);
  await appelPont(page, 'projects.create', { name: 'Achat des écrans', methodKey: 'builtin.simple' });
  await page.reload();
  await ouvrirProjet(page, 'Achat des écrans');
  await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
  await expect(page.locator('.project-header').getByRole('button', { name: /^Ajouter/ })).toHaveCount(1);
  await expect(page.locator('.documents-bar').getByRole('button')).toHaveCount(1);
  await page.keyboard.press('Control+n');
  const choix = page.getByRole('menuitem');
  await expect(choix).toHaveText(['Créer un livrable (note de cadrage…)', 'Générer un document', 'Écrire une page', 'Ajouter un document…']);
  await expect(choix.first()).toBeFocused();
  await shot(page, 'd902-ajouter');
  // Le clavier suffit : flèches, Entrée ; la fenêtre fermée rend le focus au bouton.
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('documents-add')).toBeFocused();
  await app.close();
});

test('« Nouveau projet » : types de projet d’abord, bon nombre d’étapes, copies d’un projet à part ; l’Aide est seule marquée', async () => {
  test.setTimeout(120_000);
  const { app, page } = await launch(sandbox());
  await creerMesProjets(page);
  const projet = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Rénover le hall', methodKey: 'builtin.simple' });
  await page.reload();
  await ouvrirProjet(page, 'Rénover le hall');
  await page.getByRole('button', { name: 'Ajouter une rubrique…' }).click();
  const ajout = page.getByRole('dialog', { name: 'Ajouter une rubrique' });
  await ajout.getByRole('checkbox', { name: /Recette/ }).check();
  await ajout.getByRole('button', { name: 'Ajouter cette rubrique' }).click();
  await expect(ajout).toBeHidden();
  const suivi = await appelPont<{ project: { methodKey: string } }>(page, 'projects.get', { id: projet.id });
  expect(suivi.project.methodKey).not.toBe('builtin.simple');
  await expect(espaceProjet(page, 'Documents')).toBeVisible();

  await rubrique(page, 'Projets');
  await nouveauProjet(page);
  const dialog = page.getByRole('dialog');
  const types = dialog.getByTestId('wizard-types');
  await expect(types.getByRole('radio')).toHaveCount(8);
  await expect(types.getByRole('radio', { name: /^Autre projet/ })).toBeChecked();
  await expect(types.getByRole('radio').first()).toBeVisible();
  await expect(types.locator('.method-choice').filter({ hasText: 'pas encore dans' })).toHaveCount(0);
  await expect(dialog.getByRole('radio', { name: /^Méthode simple/ }).first()).toBeChecked();
  await expect(dialog.getByTestId('wizard-step')).toHaveText('Étape 1 sur 2');
  await shot(page, 'd901-nouveau-projet');
  const copies = dialog.getByTestId('wizard-project-copies');
  await expect(copies.locator('summary').first()).toHaveText('Copies faites pour un projet (1)');
  await expect(copies.getByRole('radio')).toBeHidden();
  await copies.locator('summary').first().click();
  await copies.getByRole('radio', { name: /Méthode simple \(Rénover le hall\)/ }).check();
  await expect(copies.getByRole('radio')).toBeVisible();
  await types.getByRole('radio', { name: /^Travaux/ }).check();
  await expect(dialog.getByTestId('wizard-step')).toHaveText('Étape 1 sur 3');
  await dialog.getByRole('button', { name: 'Ajouter la méthode et continuer' }).click();
  await expect(dialog.getByTestId('wizard-step')).toHaveText('Étape 2 sur 3');
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(dialog).toBeHidden();

  await partie(page, 'Paramètres');
  await rubrique(page, 'Aide');
  await expect(page.locator('.space-tab[aria-current="true"]')).toHaveCount(0);
  await app.close();
});

test('registre des décisions du Portefeuille : fermer la fiche ramène à la ligne quittée', async () => {
  const { app, page } = await launch(sandbox());
  await creerMesProjets(page);
  const p = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Achat des écrans', methodKey: 'builtin.simple' });
  for (const title of ['Choisir le fournisseur', 'Garder les anciens écrans']) await appelPont(page, 'items.create', { projectId: p.id, typeKey: 'decision', title });
  await page.reload();
  await rubrique(page, 'Registre des décisions');
  await page.getByRole('button', { name: /Garder les anciens écrans/ }).first().click();
  const fiche = page.getByRole('dialog');
  await expect(fiche).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { level: 1, name: 'Registre des décisions' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Garder les anciens écrans/ }).first()).toBeFocused();
  await app.close();
});
