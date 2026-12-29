/**
 * D-783 : dans un projet en cours en Méthode simple, ajouter « Marchés et achats » et « Recette », lire ce qui change, accepter, puis
 * créer un marché ; revenir en arrière depuis la fiche d'un autre projet. D-784 : l'avancement dit ce qu'il ne compte pas.
 */
import { expect, test } from '@playwright/test';
import { launch, sandbox, shot } from './app';
import { graves, decrire, lisibleClairEtSombre, mesurerAccessibilite } from './helpers/accessibilite';
import { ouvrirProjet, partie } from './helpers/espaces';
import { creerMesProjets } from './helpers/guide-exemple';
import { espaceProjet, ongletProjet, rubriqueProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

test('ajouter une rubrique, revenir en arrière, et lire ce qui manque à l’avancement', async () => {
  test.setTimeout(120_000);
  const { app, page } = await launch(sandbox());
  page.setDefaultTimeout(8_000);
  await creerMesProjets(page);

  const project = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Réaménagement', methodKey: 'builtin.simple' });
  await appelPont(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Commander le mobilier' });
  await appelPont(page, 'projects.create', { name: 'Autre projet', methodKey: 'builtin.simple' });
  await page.reload();
  await ouvrirProjet(page, 'Réaménagement');
  await page.getByRole('button', { name: 'Ajouter une rubrique…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Ajouter une rubrique' });
  await expect(dialog.getByRole('button', { name: 'Ajouter cette rubrique' })).toBeDisabled();
  await dialog.getByRole('checkbox', { name: /Marchés et achats/ }).check();
  await dialog.getByRole('checkbox', { name: /Recette/ }).check();
  await expect(dialog.getByTestId('add-space-preview')).toContainText('fournisseurs');
  await expect(dialog.getByTestId('add-space-preview')).toContainText('Méthode simple (Réaménagement)');
  await lisibleClairEtSombre(page, 'Ajouter une rubrique');
  await shot(page, 'd783-01-ce-qui-change');
  await dialog.getByRole('button', { name: 'Ajouter ces 2 rubriques' }).click();
  await expect(dialog).toBeHidden();
  // D-887 : la première rubrique ajoutée s'ouvre d'elle-même.
  await expect(page.getByTestId('project-tab-title')).toHaveText('Marchés et achats');
  await expect(rubriqueProjet(page, 'Marchés et achats')).toHaveAttribute('aria-current', 'page');
  await ongletProjet(page, 'Recette');
  await ongletProjet(page, 'Marchés et achats');
  await shot(page, 'd783-02-achats');
  await appelPont(page, 'items.create', { projectId: project.id, typeKey: 'marche', title: 'Mobilier du hall' });
  await expect(page.locator('.tab-panel')).toContainText('Mobilier du hall');

  // Retour en arrière, par la partie « Version de la méthode » de la fiche.
  await partie(page, 'Ma journée');
  await ouvrirProjet(page, 'Autre projet');
  await page.getByRole('button', { name: 'Ajouter une rubrique…' }).click();
  await dialog.getByRole('checkbox', { name: /Suivi des changements/ }).check();
  await dialog.getByRole('button', { name: 'Ajouter cette rubrique' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('project-tab-title')).toHaveText('Suivi des changements');
  await ongletProjet(page, 'Fiche projet');
  await page.getByRole('button', { name: 'Annuler le changement de version' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Annuler le changement de version' }).click();
  await expect(page.getByText('Retour à la version')).toBeVisible();
  // L'espace qui rangeait la rubrique est ouvert : ses rubriques sont lisibles, celle-là n'y est plus.
  await espaceProjet(page, 'Risques et décisions').click();
  await expect(rubriqueProjet(page, 'RAID')).toBeVisible();
  await expect(rubriqueProjet(page, 'Suivi des changements')).toHaveCount(0);

  // Un type fait au Studio, sans usage : l'avancement dit pourquoi il est vide.
  const simple = (await appelPont<{ key: string; version: string }[]>(page, 'methods.list', {})).find((m) => m.key === 'builtin.simple')!;
  const draft = await appelPont<{ version: string; definition: { objectTypes: unknown[] } }>(page, 'methods.createDraft', { from: { key: simple.key, version: simple.version }, key: 'user.sites', name: 'Sites' });
  draft.definition.objectTypes.push({ key: 'site', label: 'Site', pluralLabel: 'Sites', refPrefix: 'SI', traits: [], workflow: 'action', fields: [] });
  await appelPont(page, 'methods.updateDraft', { key: 'user.sites', version: draft.version, definition: draft.definition });
  await appelPont(page, 'methods.publish', { key: 'user.sites', version: draft.version });
  const sites = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Équiper les sites', methodKey: 'user.sites' });
  for (const n of [1, 2, 3]) await appelPont(page, 'items.create', { projectId: sites.id, typeKey: 'site', title: `Site ${n}` });
  await partie(page, 'Ma journée');
  await ouvrirProjet(page, 'Équiper les sites');
  await ongletProjet(page, 'Tableau de bord');
  await expect(page.getByTestId('avancement-non-comptes')).toContainText('3 éléments (« Site ») n’entrent pas dans l’avancement.');
  const axe = graves((await mesurerAccessibilite(page)).violations);
  expect(axe, decrire(axe)).toEqual([]);
  await shot(page, 'd784-01-avancement');
  await app.close();
});
