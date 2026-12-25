/**
 * Fenêtre à sa taille par défaut, menu ouvert (UC-15, UC-16, UC-18) : la semaine et son total tiennent, une étiquette n'est pas coupée, l'arbre
 * garde une ligne par élément et dit « parent supprimé » ; les temps tapés dans « Mon travail » ne se perdent pas sans question.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { isoToday, launch, sandbox, shot } from './app';
import { ouvrirProjet, partie, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { api } from './helpers/t6-colonnes';

type ItemLite = { id: string; ref: string; rev: number };
/** Dépassement à droite du cadre qui défile, en pixels. */
const cut = (el: Locator) => el.evaluate((n) => Math.round(n.getBoundingClientRect().right - n.closest('.table-wrap')!.getBoundingClientRect().right));
const garde = (page: Page) => page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });

test('fenêtre par défaut : feuille de temps, liste et arbre entiers ; temps de la semaine gardés tant qu’on ne confirme pas', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Fenêtre');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Fenetre'));
  await page.getByLabel('Votre nom').fill('Claire');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  await api(page, 'people.add', { name: 'Claire' });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier', methodKey: 'exemple.simple_pilotage', fields: {} });
  const make = (title: string, extra: object = {}) => api<ItemLite>(page, 'items.create', { projectId: project.id, typeKey: 'action', title, fields: { responsable: 'Claire', charge: 5, echeance: '2026-01-15' }, ...extra });
  const parent = await make('Rédiger les contenus de la page d’accueil');
  const child = await make('Relire les textes avec le service communication', { parentId: parent.id });
  const lost = await make('Ancien lot');
  const orphan = await make('Reprise des images', { parentId: lost.id });
  await api(page, 'items.delete', { id: lost.id, rev: lost.rev });
  const { labels } = await api<{ labels: { id: string }[] }>(page, 'label.create', { projectId: project.id, name: 'Contenus', color: 'bleu' });
  await api(page, 'label.attach', { itemId: child.id, labelId: labels[0]!.id });

  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Chantier');
  await ongletProjet(page, 'Temps', { exact: true });
  const grid = page.locator('[data-timesheets="grille"]');
  await grid.scrollIntoViewIfNeeded();
  await shot(page, 'taches-fenetre-temps');
  expect(await cut(grid.locator('thead th').last())).toBeLessThanOrEqual(0);
  expect(await cut(grid.locator('thead th').nth(7))).toBeLessThanOrEqual(0);
  expect(await grid.locator('thead th').nth(7).evaluate((n) => n.getBoundingClientRect().right <= n.nextElementSibling!.getBoundingClientRect().left + 1)).toBe(true);

  await ongletProjet(page, 'Actions', { exact: true });
  await shot(page, 'taches-fenetre-liste');
  const tag = page.locator(`tr[data-item-ref="${child.ref}"] [data-testid="list-labels-cell"]`).getByText('Contenus');
  expect(await tag.evaluate((n) => n.getBoundingClientRect().height)).toBeLessThan(26);
  await expect(page.getByTestId('list-item-count')).toHaveCount(0);

  await page.getByText('Arbre', { exact: true }).click();
  const tree = page.getByTestId('wbs-tree');
  await expect(tree.locator(`tr[data-item-ref="${orphan.ref}"]`)).toContainText('parent supprimé');
  await shot(page, 'taches-fenetre-arbre');
  // Référence et bouton de dépliage sur une même ligne.
  for (const ref of [parent.ref, child.ref]) {
    expect(await tree.locator(`tr[data-item-ref="${ref}"] .wbs-first`).evaluate((td) => td.querySelector('.ref')!.getBoundingClientRect().left >= td.querySelector('.wbs-title')!.getBoundingClientRect().right)).toBe(true);
  }

  // Mon travail : une case tapée, « Semaine suivante », puis quitter : la question vient avant la perte.
  await partie(page, 'Ma journée');
  const panel = page.locator('[data-timesheets="semaine-tous-projets"]');
  await panel.getByRole('button', { name: 'Saisir mes temps de la semaine' }).click();
  const all = panel.locator('[data-timesheets="tous-grille"]');
  await all.scrollIntoViewIfNeeded();
  expect(await cut(all.locator('thead th').last())).toBeLessThanOrEqual(0);
  const cell = all.locator(`input[data-cell$="${isoToday()}"]`).first();
  await cell.fill('1');
  await shot(page, 'taches-fenetre-semaine-tous');
  await panel.getByRole('button', { name: 'Semaine suivante, tous projets' }).click();
  await garde(page).getByRole('button', { name: 'Continuer la saisie' }).click();
  await expect(cell).toHaveValue('1');
  await page.getByRole('navigation', { name: 'Parties de l’application' }).getByRole('button', { name: 'Portefeuille', exact: true }).click();
  await garde(page).getByRole('button', { name: 'Continuer la saisie' }).click();
  await expect(cell).toHaveValue('1');
  await panel.getByRole('button', { name: 'Semaine suivante, tous projets' }).click();
  await garde(page).getByRole('button', { name: 'Quitter sans enregistrer' }).click();
  await expect(cell).toHaveCount(0);
  await app.close();
});
