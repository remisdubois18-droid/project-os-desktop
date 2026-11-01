/**
 * TL3C-EXPORT-VUES — à l'export du Kanban, du Calendrier et du Planning, la personne choisit entre tout exporter et seulement ce
 * qui est affiché (UC-23, UC-16 ; D-94 (4), D-97), comme TL3B l'a fait pour la Liste. Souris réelle, boîte d'enregistrement simulée.
 * « Tout » = toutes les lignes de la vue (archivées comprises) ; « affiché » = exactement les lignes de l'écran ; défaut « tout » à
 * chaque ouverture ; la phrase, le message de fin et le fichier disent le même nombre ; aucune écriture. Les boutons radio se pilotent
 * par clic puis attente de l'état. Aucune date relative : les éléments n'ont pas de date ou une date fixe lointaine, le mois change par
 * navigation. Le premier parcours (Kanban) a été écrit AVANT le code des vues et constaté rouge sur l'assertion des deux boutons radio ;
 * les autres sont écrits avec le code (dit au journal de la fiche).
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { parseCsv } from '../../src/core/imports/csv';
import { launch, sandbox, shot, type Sandbox } from './app';
import { applyHostedDisplay } from './helpers/kanban';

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

const TITLES = ['Rapport budget annuel', 'Budget prévisionnel', 'Réunion équipe', 'Rapport sans date', 'Livrer le lot'];

async function start(s: Sandbox) {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Export');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Export'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  return { app, page };
}
async function createBoard(page: Page, name: string, titles = TITLES) {
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(name);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === name)!.id;
  const ids: string[] = [];
  for (const title of titles) ids.push((await api<{ id: string }>(page, 'items.create', { projectId, typeKey: 'carte', title, fields: {} })).id);
  return { projectId, ids };
}

async function stubSave(app: ElectronApplication, target: string) {
  await app.evaluate(({ dialog }, p) => {
    const g = globalThis as unknown as { __saveDefaults: string[] };
    g.__saveDefaults = g.__saveDefaults ?? [];
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async (...args: unknown[]) => {
      const opts = args.find((a) => a && typeof a === 'object' && 'defaultPath' in (a as object)) as { defaultPath?: string } | undefined;
      g.__saveDefaults.push(opts?.defaultPath ?? '');
      return { canceled: false, filePath: p };
    };
  }, target);
}
const proposedNames = (app: ElectronApplication) => app.evaluate(() => (globalThis as unknown as { __saveDefaults?: string[] }).__saveDefaults ?? []);

const exportButton = (page: Page, view: string) => page.locator(`[data-view-export="${view}"]`);
const exportDialog = (page: Page) => page.getByRole('dialog', { name: /Exporter la vue/ });
const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });
const csvTable = (file: string) => parseCsv(readFileSync(file, 'utf8').replace(/^﻿/, ''), ';').records.map((r) => r.cells);
const eventsOf = async (page: Page, projectId: string) => (await api<unknown[]>(page, 'history.list', { projectId, limit: 500 })).length;

async function openExport(page: Page, view: string) {
  await exportButton(page, view).click();
  const dlg = exportDialog(page);
  await expect(dlg).toBeVisible();
  await dlg.getByLabel('Format').selectOption('csv');
  return dlg;
}
async function choose(dlg: ReturnType<typeof exportDialog>, name: RegExp) {
  const radio = dlg.getByRole('radio', { name });
  await radio.click();
  await expect(radio).toBeChecked();
}
async function doExport(dlg: ReturnType<typeof exportDialog>, file: string) {
  await dlg.getByRole('button', { name: 'Choisir l’emplacement et exporter' }).click();
  await expect(dlg).toBeHidden();
  expect(existsSync(file)).toBe(true);
  return readFileSync(file, 'utf8');
}
async function setFilter(page: Page, words: string) {
  await page.getByTestId('kanban-filter-open').click();
  const dlg = page.getByRole('dialog', { name: /^Filtrer les / });
  await expect(dlg).toBeVisible();
  await dlg.locator('#kanban-filter-text').fill(words);
  await dlg.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect(dlg).toBeHidden();
}
/** Les références des cartes affichées du Kanban, lues dans l'écran. */
const kanbanRefs = (page: Page) => page.locator('.kanban-card[data-item-id]').evaluateAll((cards) => cards.map((c) => (c.querySelector('.kanban-card-ref, [data-testid="kanban-card-ref"]')?.textContent ?? c.getAttribute('data-item-id') ?? '').trim()));
const kanbanIds = (page: Page) => page.locator('.kanban-card[data-item-id]').evaluateAll((cards) => cards.map((c) => c.getAttribute('data-item-id')!));
const refOf = async (page: Page, id: string) => (await api<{ ref: string }>(page, 'items.get', { id })).ref;

test('Kanban : le choix, tout comme avant, seulement les cartes affichées, défaut remis à zéro, aucune écriture', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await start(s);
  const { projectId } = await createBoard(page, 'Choix export Kanban');
  await tab(page, 'Kanban').click();
  await expect(page.locator('.kanban-card[data-item-id]')).toHaveCount(5);
  const eventsBefore = await eventsOf(page, projectId);
  const out = (n: string) => join(s.root, n);

  // 1. Sans filtre ni carte archivée : aucun choix, une phrase qui dit le nombre de lignes.
  await stubSave(app, out('sans-filtre.csv'));
  let dlg = await openExport(page, 'kanban');
  await expect(dlg.getByTestId('export-scope-headline')).toHaveText('Le tableau compte 5 lignes : toutes seront exportées.');
  await expect(dlg.getByRole('radio')).toHaveCount(0);
  await dlg.getByRole('button', { name: 'Annuler' }).click();
  await expect(dlg).toBeHidden();
  await expect(exportButton(page, 'kanban')).toBeFocused();

  // 2. Filtre actif (mots « rapport » : 2 cartes sur 5) : deux réponses, défaut « tout », les deux nombres justes.
  await setFilter(page, 'rapport');
  await expect(page.locator('.kanban-card[data-item-id]')).toHaveCount(2);
  await stubSave(app, out('tout.csv'));
  dlg = await openExport(page, 'kanban');
  await expect(dlg.getByTestId('export-scope-headline')).toHaveText('Un filtre est actif : le tableau montre 2 lignes sur 5.');
  const all = dlg.getByRole('radio', { name: /Toutes les lignes du tableau \(5\), sans le filtre/ });
  const shown = dlg.getByRole('radio', { name: /Seulement ce qui est affiché \(2\), avec le filtre/ });
  await expect(all).toBeChecked();
  await expect(shown).not.toBeChecked();
  await expect(all).toBeFocused();
  await shot(page, 'l03-export-vue-choix');

  // 2a. « Tout » : les 5 cartes, le message de fin dit 5.
  const tout = await doExport(dlg, out('tout.csv'));
  for (const t of TITLES) expect(tout).toContain(t);
  await expect(page.getByText(/Vue exportée : 5 ligne\(s\)/)).toBeVisible();
  await expect(exportButton(page, 'kanban')).toBeFocused();

  // 2b. Réouverture : de nouveau « tout » ; on choisit « affiché » : exactement les références des cartes de l'écran.
  await stubSave(app, out('affiche.csv'));
  dlg = await openExport(page, 'kanban');
  await expect(dlg.getByRole('radio', { name: /Toutes les lignes du tableau/ })).toBeChecked();
  await choose(dlg, /Seulement ce qui est affiché/);
  await doExport(dlg, out('affiche.csv'));
  await expect(page.getByText(/Vue exportée : 2 ligne\(s\)/)).toBeVisible();
  const onScreen = await Promise.all((await kanbanIds(page)).map((id) => refOf(page, id)));
  const file = csvTable(out('affiche.csv'));
  expect(file.slice(1).map((r) => r[0]).sort()).toEqual([...onScreen].sort());
  expect(file.flat().join('|')).not.toContain('Budget prévisionnel');
  expect(readFileSync(out('affiche.csv'), 'utf8').toLowerCase()).not.toContain('rapport;');
  for (const name of await proposedNames(app)) expect(name.toLowerCase()).not.toContain('rapport');

  // 3. Nom proposé identique avec ou sans filtre ; aucune écriture dans le projet.
  expect(new Set(await proposedNames(app)).size).toBe(1);
  expect(await eventsOf(page, projectId)).toBe(eventsBefore);
  void kanbanRefs;
  await app.close();
});
