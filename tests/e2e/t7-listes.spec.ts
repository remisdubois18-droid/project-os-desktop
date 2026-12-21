/**
 * T7a — plusieurs listes à cocher par carte (UC-16 partiel, UC-42) : créer deux listes et cinq cases dans la fiche, cliquer puis attendre
 * l'état (L4), le repère « Cases 2/5 » du tableau sans recharger, renommer, déplacer et retirer une liste avec confirmation (focus rendu,
 * L5), aucun reste d'une carte à l'autre (L6), copier la carte (listes gardées, cases décochées), relance, colonne de 154 px.
 * `applyHostedDisplay` est appelé après chaque lancement (fenêtre 1280×813 par défaut).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot, type Sandbox } from './app';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';
import { deplierPlusOptions } from './helpers/blocs-replies';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}

async function setup(s: Sandbox, projectName: string, count: number) {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Listes');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Listes'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(projectName);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByTitle(/Méthode du projet : Méthode simple,/)).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list', {});
  const projectId = projects.find((p) => p.name === projectName)!.id;
  for (let n = 1; n <= count; n++) await api(page, 'items.create', { projectId, typeKey: 'action', title: `Carte ${n}` });
  await ongletProjet(page, 'Kanban');
  await expect(page.locator('.kanban-card')).toHaveCount(count);
  return { app, page, projectId };
}

const card = (page: Page, ref: string) => page.locator(`.kanban-card[data-item-ref="${ref}"]`);
const cases = (page: Page, ref: string) => card(page, ref).locator('[data-count="cases"]');
const listBox = (dialog: ReturnType<Page['getByRole']>, title: string) => dialog.locator(`[data-checklist-list="${title}"]`);

test('listes à cocher : deux listes, cinq cases, « Cases 2/5 », renommer, déplacer, retirer avec confirmation, copier, relance, 154 px', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  let { app, page } = await setup(s, 'Projet listes', 2);
  await expect(cases(page, 'A-1')).toHaveCount(0); // rien sans case
  const emptyBox = await card(page, 'A-2').boundingBox();

  await card(page, 'A-1').locator('.kanban-card-open').click();
  const dialog = page.getByRole('dialog');
  const block = dialog.getByTestId('checklist-block');
  await expect(block).toContainText('Aucune case');
  for (const title of ['Avant la réunion', 'Après la réunion']) {
    await block.getByLabel('Nom de la nouvelle liste').fill(title);
    await page.keyboard.press('Enter');
    await expect(listBox(dialog, title)).toBeVisible();
    await expect(block.getByLabel('Nom de la nouvelle liste')).toBeFocused();
  }
  const fill = async (title: string, texts: string[]) => {
    for (const text of texts) {
      await listBox(dialog, title).getByLabel(/Nouvelle case/).fill(text);
      await page.keyboard.press('Enter');
      await expect(block.locator(`[data-checklist-entry="${text}"]`)).toBeVisible();
    }
  };
  await fill('Avant la réunion', ['Réserver la salle', 'Envoyer l’ordre du jour', 'Imprimer les dossiers']);
  await fill('Après la réunion', ['Envoyer le compte rendu', 'Archiver les notes']);
  await expect(dialog.getByTestId('checklist-counter')).toHaveText('0/5');

  // Cliquer, puis attendre l'état : jamais `check()` (L4).
  for (const name of ['Case « Réserver la salle »', 'Case « Envoyer le compte rendu »']) {
    await block.getByRole('checkbox', { name }).click();
    await expect(block.getByRole('checkbox', { name })).toBeChecked();
  }
  await expect(dialog.getByTestId('checklist-counter')).toHaveText('2/5');
  await expect(listBox(dialog, 'Avant la réunion').getByTestId('checklist-list-counter')).toHaveText('1/3');
  await shot(page, 't7a-01-listes');

  // Renommer une liste : Entrée valide, Échap annule, le focus revient au bouton.
  await block.getByRole('button', { name: 'Renommer la liste « Après la réunion »' }).click();
  await block.getByLabel('Nouveau nom de la liste « Après la réunion »').fill('Suites');
  await page.keyboard.press('Escape');
  await expect(listBox(dialog, 'Après la réunion')).toBeVisible();
  await expect(block.getByRole('button', { name: 'Renommer la liste « Après la réunion »' })).toBeFocused();
  await block.getByRole('button', { name: 'Renommer la liste « Après la réunion »' }).click();
  await block.getByLabel('Nouveau nom de la liste « Après la réunion »').fill('Suites');
  await page.keyboard.press('Enter');
  await expect(listBox(dialog, 'Suites')).toBeVisible();

  // Déplacer : la liste « Suites » passe en premier ; le bouton qui disparaît laisse le focus à son voisin visible.
  await block.getByRole('button', { name: 'Monter la liste « Suites »' }).click();
  await expect(block.locator('[data-checklist-list]').first()).toHaveAttribute('data-checklist-list', 'Suites');
  await expect(block.getByRole('button', { name: 'Descendre la liste « Suites »' })).toBeFocused();

  // Retirer une liste : confirmation qui dit le nombre de cases ; Annuler rend le focus au bouton ; confirmer retire.
  await block.getByRole('button', { name: 'Retirer la liste « Suites »' }).click();
  await expect(block).toContainText('2 cases seront retirées');
  await block.getByRole('group').getByRole('button', { name: 'Annuler' }).click();
  await expect(block.getByRole('button', { name: 'Retirer la liste « Suites »' })).toBeFocused();
  await block.getByRole('button', { name: 'Retirer la liste « Suites »' }).click();
  await block.getByRole('button', { name: 'Confirmer le retrait de la liste « Suites »' }).click();
  await expect(listBox(dialog, 'Suites')).toHaveCount(0);
  await expect(dialog.getByTestId('checklist-counter')).toHaveText('1/3');
  await expect(block.getByLabel('Nom de la nouvelle liste')).toBeFocused();
  // Remise : la liste retirée est recréée avec ses cases, pour la suite (cinq cases en tout).
  // Chaque ajout constaté avant le suivant (recette Windows du 2026-12-16 : une Entrée donnée pendant l'enregistrement
  // du précédent était perdue).
  await block.getByLabel('Nom de la nouvelle liste').fill('Suites');
  await page.keyboard.press('Enter');
  await expect(listBox(dialog, 'Suites')).toBeVisible();
  await fill('Suites', ['Envoyer le compte rendu', 'Archiver les notes']);
  await block.getByRole('checkbox', { name: 'Case « Envoyer le compte rendu »' }).click();
  await expect(block.getByRole('checkbox', { name: 'Case « Envoyer le compte rendu »' })).toBeChecked();
  await expect(dialog.getByTestId('checklist-counter')).toHaveText('2/5');
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(dialog).toBeHidden();

  // Le repère du tableau suit sans recharger ; la carte B n'en a pas ; la mise en page de la carte vide ne bouge pas.
  await expect(cases(page, 'A-1')).toContainText('Cases 2/5');
  await expect(cases(page, 'A-2')).toHaveCount(0);
  const after = await card(page, 'A-2').boundingBox();
  // Au centième de pixel : sur GitHub, la même carte mesure 110,828094 puis 110,828125 px (arrondi flottant du moteur, rien ne bouge).
  const box = (b: { width: number; height: number; x: number }) => ({ width: Math.round(b.width * 100), height: Math.round(b.height * 100), x: Math.round(b.x * 100) });
  expect(box(after!)).toEqual(box(emptyBox!));
  const fit = await card(page, 'A-1').locator('.kanban-card-meta').evaluate((el) => ({ over: el.scrollWidth - el.clientWidth, width: el.getBoundingClientRect().width }));
  expect(fit.over).toBeLessThanOrEqual(0);
  console.log(`[t7a] largeur de la ligne des repères : ${Math.round(fit.width)} px`);
  const column = await card(page, 'A-1').evaluate((el) => (el.closest('.kanban-col') as unknown as { getBoundingClientRect(): { width: number } }).getBoundingClientRect().width);
  console.log(`[t7a] largeur de la colonne : ${Math.round(column)} px`);
  await shot(page, 't7a-02-repere');

  // Carte B : aucun reste de la carte A (L6).
  await card(page, 'A-2').locator('.kanban-card-open').click();
  await expect(dialog.getByTestId('checklist-block')).toContainText('Aucune case');
  await expect(dialog.locator('[data-checklist-list]')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(dialog).toBeHidden();

  // Copier la carte : les deux listes sont reprises avec leur titre, toutes les cases décochées.
  await card(page, 'A-1').locator('.kanban-card-open').click();
  await deplierPlusOptions(dialog); // NOV-17 (audit du 21/12) : copier sous « Plus d’options »
  await dialog.getByTestId('card-reuse-copy').click();
  await expect(page.getByTestId('card-reuse-status')).toContainText('Élément copié : A-3');
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(cases(page, 'A-3')).toContainText('Cases 0/5');
  await expect(cases(page, 'A-1')).toContainText('Cases 2/5');
  const copy = (await api<{ id: string; ref: string }[]>(page, 'items.list', { projectId: (await api<{ id: string; name: string }[]>(page, 'projects.list', {}))[0]!.id })).find((i) => i.ref === 'A-3')!;
  const copied = await api<{ lists: { title: string; entries: { text: string; done: boolean }[] }[] }>(page, 'checklist.list', { itemId: copy.id });
  expect(copied.lists.map((l) => l.title).sort()).toEqual(['Avant la réunion', 'Suites']);
  expect(copied.lists.flatMap((l) => l.entries).every((e) => !e.done)).toBe(true);

  // Relance : tout est relu depuis l'espace.
  await app.close();
  ({ app, page } = await launch(s));
  await applyHostedDisplay(app);
  await page.getByRole('link', { name: 'Projet listes' }).or(page.getByRole('button', { name: 'Projet listes' })).first().click();
  await ongletProjet(page, 'Kanban');
  await expect(cases(page, 'A-1')).toContainText('Cases 2/5');
  await expect(cases(page, 'A-3')).toContainText('Cases 0/5');
  await card(page, 'A-1').locator('.kanban-card-open').click();
  await expect(page.getByRole('dialog').getByTestId('checklist-counter')).toHaveText('2/5');
  await expect(page.getByRole('dialog').getByRole('checkbox', { name: 'Case « Réserver la salle »' })).toBeChecked();
  await page.getByRole('dialog').getByRole('button', { name: 'Annuler' }).click();
  await app.close();
});
