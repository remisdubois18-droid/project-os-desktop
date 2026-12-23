/**
 * BAO-4, demande D4 sur l'application assemblée (UC-18, D-274) — des temps saisis pour Claire dans l'onglet « Temps », puis une fusion
 * confirmée dans la liste des personnes (« garder Paul ») : la fenêtre dit ce que deviennent les temps passés, et l'onglet « Temps »
 * montre ensuite Paul avec le total, sans aucune « personne retirée de la liste ».
 * Semaine écrite en dur (lundi 16 au dimanche 22 novembre 2026), choisie à l'écran par « Aller à la semaine du ».
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';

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

const WED = '2026-11-18';
const cell = (page: Page, item: string, day: string) => page.getByLabel(`${item}, ${day}, temps en j`);

async function openTimes(page: Page) {
  await ongletProjet(page, 'Temps', { exact: true });
  await page.getByLabel('Aller à la semaine du').fill(WED);
  await expect(page.locator('[data-timesheets="titre-semaine"]')).toContainText('Semaine du 16 au 22 novembre 2026');
}

test('temps saisis pour Claire, fusion confirmée « garder Paul » : la fenêtre le dit, l’onglet « Temps » montre Paul avec le total, sans « personne retirée »', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Nom de l’Espace de travail').fill('Fusion temps');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Fusiontemps'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier', methodKey: 'exemple.simple_pilotage', fields: {} });
  await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Migration', fields: { charge: 10 } });
  await api(page, 'people.add', { name: 'Claire' });
  const people = (await api<{ people: { id: string; name: string }[] }>(page, 'people.add', { name: 'Paul' })).people;
  const paul = people.find((p) => p.name === 'Paul')!.id;

  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Chantier');
  await openTimes(page);
  // Paul : 1 j le lundi ; Claire : 4 j le lundi et 1 j le mardi — saisis dans la grille.
  const person = page.getByLabel('Personne', { exact: true });
  for (const [name, cells, saved] of [
    ['Paul', [['lundi 16 novembre', '1']], '1 case modifiée'],
    ['Claire', [['lundi 16 novembre', '4'], ['mardi 17 novembre', '1']], '2 cases modifiées'],
  ] as const) {
    await person.selectOption({ label: name });
    await expect(page.locator('[data-timesheets="grille"] caption')).toContainText(`Temps de ${name}`);
    for (const [day, value] of cells) await cell(page, 'A-1 Migration', day).fill(value);
    await page.getByRole('button', { name: 'Enregistrer la semaine' }).click();
    await expect(page.getByText(`Temps de la semaine enregistrés (${saved})`)).toBeVisible();
  }
  const table = page.locator('[data-timesheets="tableau"]');
  const actual = table.locator('tbody tr[data-item="A-1"] [data-col="realise"]');
  await actual.locator('summary').click();
  await expect(actual.locator('li')).toHaveText(['Claire : 5 j', 'Paul : 1 j']);

  // Fusion confirmée dans la liste des personnes : la fenêtre dit ce que deviennent les temps passés.
  await ongletProjet(page, 'Charge', { exact: true });
  await page.locator('[data-people="barre"]').getByRole('button', { name: 'Liste des personnes…' }).click();
  // Saisie libre repliée (S4) : déplier dans la fenêtre « Liste des personnes ».
  await page.getByRole('dialog', { name: 'Liste des personnes' }).getByRole('button', { name: 'Fusionner deux autres écritures…' }).click();
  const free = page.locator('[data-people="fusion-libre"]');
  await free.getByLabel('Première écriture').fill('Paul');
  await free.getByLabel('Seconde écriture').fill('Claire');
  await free.getByRole('button', { name: 'Fusionner…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Fusionner ces deux écritures ?' });
  await dialog.getByRole('radio', { name: 'Paul', exact: true }).check();
  const text = dialog.locator('[data-people="texte-fusion"]');
  await expect(text).toContainText('« Claire » quittera la liste des personnes.');
  await expect(text).toContainText(
    'Les temps passés saisis pour « Claire » suivront « Paul », sauf dans les projets clôturés ou archivés : ils y resteront comptés sans nom, comme ceux d’une personne retirée de la liste. Défaire la fusion ne les rend pas.',
  );
  await shot(page, 'bao4-fusion-01-fenetre', { hideNotifications: true });
  await dialog.locator('[data-people="confirmer-fusion"]').click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('« Claire » est maintenant comptée avec « Paul »')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-people="page"]')).toBeHidden();

  // L'onglet « Temps » : Paul avec le total, aucune « personne retirée ».
  await openTimes(page);
  await actual.locator('summary').click();
  await expect(actual.locator('li')).toHaveText(['Paul : 6 j']);
  await expect(page.locator('[data-timesheets="personnes-retirees"]')).toHaveCount(0);
  await expect(page.locator('.timesheets-tab, [data-timesheets]').filter({ hasText: 'personne retirée' })).toHaveCount(0);
  await expect(person.locator('option', { hasText: 'Claire' })).toHaveCount(0);
  await person.selectOption({ label: 'Paul' });
  await expect(cell(page, 'A-1 Migration', 'lundi 16 novembre')).toHaveValue('5');
  await expect(cell(page, 'A-1 Migration', 'mardi 17 novembre')).toHaveValue('1');
  const rows = await api<{ rows: { byPerson?: { personId: string; actual: number }[] }[]; removedPeople?: unknown[] }>(page, 'timesheets.summary', { projectId: project.id });
  expect(rows.rows[0]!.byPerson).toEqual([{ personId: paul, name: 'Paul', actual: 6 }]);
  expect(rows.removedPeople).toEqual([]);
  await shot(page, 'bao4-fusion-02-onglet-temps', { hideNotifications: true });
  await app.close();
});
