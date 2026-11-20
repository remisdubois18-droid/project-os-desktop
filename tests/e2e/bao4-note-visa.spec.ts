/**
 * BAO-4 relance D-264 sur l'application assemblée (UC-18) — étape R-b : note facultative d'une case de la grille, saisie, relue après
 * relance du produit ; en équipe, lue par la personne et par le Responsable de projet, jamais par une Observatrice.
 * Semaine écrite en dur (lundi 16 au dimanche 22 novembre 2026), choisie à l'écran par « Aller à la semaine du ».
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { ACCESS_PRESETS } from '../../src/core/access/presets';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { TimesheetWeek } from '../../src/core/contracts/api/timesheets';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { launch, sandbox, sansCodeSurCePoste, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';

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
const READERS = 'Lue par vous et par qui gère les temps du projet ; personne d’autre.';

async function openSpace(page: Page, s: { workspaces: string }, name: string) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Nom de l’espace').fill(name);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, name.replace(/\s/g, '')));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await api(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier', methodKey: 'exemple.simple_pilotage', fields: {} });
  const migration = await api<{ id: string; ref: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Migration', fields: { responsable: 'Claire', charge: 10 } });
  await api(page, 'people.add', { name: 'Claire' });
  const people = (await api<{ people: { id: string; name: string }[] }>(page, 'people.add', { name: 'Paul' })).people;
  return { project, migration, person: (n: string) => people.find((p) => p.name === n)!.id };
}

async function openTab(page: Page) {
  await page.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Chantier' }).first().click();
  await ongletProjet(page, 'Temps', { exact: true });
  await page.getByLabel('Aller à la semaine du').fill(WED);
  await expect(page.locator('[data-timesheets="titre-semaine"]')).toContainText('Semaine du 16 au 22 novembre 2026');
}

test('R-b : note facultative d’une case — saisie, phrase « qui la lit », note sans temps refusée à l’écran, relue après relance', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  const w = await openSpace(page, s, 'Notes temps');
  await openTab(page);
  await page.getByLabel('Personne', { exact: true }).selectOption({ label: 'Claire' });
  await expect(page.locator('[data-timesheets="note-aide"]')).toContainText('choisissez une case de la grille');
  // Une note sur une case sans temps : dite, et rien ne s'enregistre.
  await cell(page, 'A-1 Migration', 'lundi 16 novembre').focus();
  const note = page.getByLabel('Note de la case A-1 Migration, lundi 16 novembre');
  await expect(page.locator('[data-timesheets="note-lecteurs"]')).toContainText(READERS);
  await note.fill('Recette du lot 2 avec la DSI');
  await expect(page.locator('[data-timesheets="note-sans-temps"]')).toContainText('Une note accompagne un temps');
  await expect(page.getByRole('button', { name: 'Enregistrer la semaine' })).toBeDisabled();
  await cell(page, 'A-1 Migration', 'lundi 16 novembre').fill('1,5');
  await expect(page.locator('[data-timesheets="note-sans-temps"]')).toHaveCount(0);
  await shot(page, 'bao4-note-01-saisie', { hideNotifications: true });
  await page.getByRole('button', { name: 'Enregistrer la semaine' }).click();
  await expect(page.getByText('Temps de la semaine enregistrés (1 case modifiée)')).toBeVisible();
  // La case porte une marque visible et le dit au lecteur d'écran.
  await expect(cell(page, 'A-1 Migration', 'lundi 16 novembre')).toHaveAccessibleName(/avec une note/);
  const saved = await api<TimesheetWeek>(page, 'timesheets.week', { projectId: w.project.id, weekOf: WED, personId: w.person('Claire') });
  expect(saved.rows[0]!.cells).toEqual([{ day: '2026-11-16', quantity: 1.5, note: 'Recette du lot 2 avec la DSI' }]);
  // Le tableau ne porte aucune note.
  await expect(page.locator('[data-timesheets="tableau"]')).not.toContainText('Recette du lot 2');

  // Relance du produit : la note est gardée.
  await app.close();
  ({ app, page } = await launch(s));
  await page.setViewportSize({ width: 1440, height: 900 });
  await openTab(page);
  await page.getByLabel('Personne', { exact: true }).selectOption({ label: 'Claire' });
  await cell(page, 'A-1 Migration', 'lundi 16 novembre').focus();
  await expect(page.getByLabel('Note de la case A-1 Migration, lundi 16 novembre')).toHaveValue('Recette du lot 2 avec la DSI');
  // Note seule corrigée : une case modifiée ; temps retiré : la note part avec lui.
  await page.getByLabel('Note de la case A-1 Migration, lundi 16 novembre').fill('Recette du lot 3');
  await page.getByRole('button', { name: 'Enregistrer la semaine' }).click();
  await expect(page.getByText('Temps de la semaine enregistrés (1 case modifiée)')).toBeVisible();
  await cell(page, 'A-1 Migration', 'lundi 16 novembre').fill('');
  await page.getByRole('button', { name: 'Enregistrer la semaine' }).click();
  await expect.poll(async () => (await api<TimesheetWeek>(page, 'timesheets.week', { projectId: w.project.id, weekOf: WED, personId: w.person('Claire') })).rows[0]!.cells).toEqual([]);
  await app.close();
});

test('R-b en équipe : la personne et le Responsable de projet lisent la note ; l’Observatrice ne la voit nulle part ; aucun refus inscrit', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const w = await openSpace(page, s, 'Notes equipe');
  const olgaPerson = (await api<{ people: { id: string; name: string }[] }>(page, 'people.add', { name: 'Olga' })).people.find((p) => p.name === 'Olga')!.id;
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const account = async (name: string, preset: string, personId: string) => {
    const acc = await api<{ id: string }>(page, 'access.createAccount', { name });
    const role = await api<{ id: string }>(page, 'access.createRole', { name: `Rôle de ${name}`, permissions: [...ACCESS_PRESETS.find((p) => p.key === preset)!.permissions] });
    await api(page, 'access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'workspace' } });
    await api(page, 'people.setAccount', { id: personId, accountId: acc.id });
    return acc.id;
  };
  const paul = await account('Paul', 'responsable-projet', w.person('Paul'));
  const claire = await account('Claire', 'contributeur', w.person('Claire'));
  const olga = await account('Olga', 'observateur', olgaPerson);
  const fromSeq = (await api<{ seq: number }[]>(page, 'history.list', { limit: 1 }))[0]?.seq ?? 0;

  await api(page, 'access.selectAccount', { accountId: claire });
  await expect(page.getByTestId('current-account')).toContainText('Claire');
  await openTab(page);
  await cell(page, 'A-1 Migration', 'mardi 17 novembre').fill('2');
  await page.getByLabel('Note de la case A-1 Migration, mardi 17 novembre').fill('Atelier Zéphyrin');
  await expect(page.locator('[data-timesheets="note-lecteurs"]')).toContainText(READERS);
  await page.getByRole('button', { name: 'Enregistrer la semaine' }).click();
  await expect(page.getByText('Temps de la semaine enregistrés (1 case modifiée)')).toBeVisible();

  await api(page, 'access.selectAccount', { accountId: paul });
  await expect(page.getByTestId('current-account')).toContainText('Paul');
  await openTab(page);
  await page.getByLabel('Personne', { exact: true }).selectOption({ label: 'Claire' });
  await cell(page, 'A-1 Migration', 'mardi 17 novembre').focus();
  await expect(page.getByLabel('Note de la case A-1 Migration, mardi 17 novembre')).toHaveValue('Atelier Zéphyrin');
  await shot(page, 'bao4-note-02-responsable', { hideNotifications: true });

  await api(page, 'access.selectAccount', { accountId: olga });
  await expect(page.getByTestId('current-account')).toContainText('Olga');
  await openTab(page);
  await expect(page.locator('[data-timesheets="grille"] caption')).toContainText('Temps de Olga');
  await expect(page.getByLabel('Personne', { exact: true })).toHaveCount(0);
  await expect(page.locator('.timesheets')).not.toContainText('Zéphyrin');
  await expect(page.locator('[data-timesheets="tableau"] tbody tr[data-item="A-1"] [data-col="realise"]')).toHaveText('2');
  // Aucun refus inscrit au Journal par ces écrans (lu par l'administrateur).
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  const events = await api<{ seq: number; entityKind: string }[]>(page, 'history.list', { limit: 1000 });
  expect(events.filter((e) => e.seq > fromSeq && e.entityKind === 'access_denial')).toEqual([]);
  await app.close();
});
