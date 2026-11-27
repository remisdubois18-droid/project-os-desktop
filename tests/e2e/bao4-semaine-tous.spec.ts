/**
 * BAO-4 étape 3 sur l'application assemblée (UC-18, D-274) — « Mon travail », panneau « Mes temps de la semaine, tous projets » : deux
 * projets (unités « h » et « j »), saisie dans les deux, enregistrement projet par projet, totaux justes **par unité** ; l'onglet
 * « Temps » de chaque projet montre les mêmes cases ; un jour visé est verrouillé ; le panneau est absent de « Projets » ; un projet
 * clôturé entre la lecture et l'envoi échoue seul, l'autre est enregistré et le message le dit. En équipe : un second compte ne voit
 * rien du projet qu'il ne lit pas (ni nom, ni total).
 * Semaine du jour (le panneau s'ouvre sur elle) : dates calculées à partir du jour, attendus écrits à la main.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { ACCESS_PRESETS } from '../../src/core/access/presets';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { TimesheetWeek } from '../../src/core/contracts/api/timesheets';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { dayLongName, shiftWeeks, weekOf } from '../../src/core/domain/calendar-weeks';
import { toIsoDate } from '../../src/core/domain/dates';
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

const TODAY = toIsoDate(new Date());
const WEEK = weekOf(TODAY).days;
const [MON, TUE] = WEEK as [string, string];
const LAST_WEEK = weekOf(shiftWeeks(TODAY, -1)).days;

/** La méthode d'exemple, comptée en heures. */
function hoursMethod(): MethodDefinition {
  const def = structuredClone(pilotageSimpleMethod());
  (def.modules!.finance as { workload: { unit: string } }).workload.unit = 'h';
  return { ...def, key: 'exemple.simple_heures', name: 'Méthode simple — exemple en heures' };
}

const panel = (page: Page) => page.locator('[data-timesheets="semaine-tous-projets"]');
const cell = (page: Page, project: string, item: string, day: string, unit: string) => panel(page).getByLabel(`${project}, ${item}, ${dayLongName(day)}, temps en ${unit}`, { exact: true });
const myWork = async (page: Page) => {
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Mon travail', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
};

test('« Mon travail » : saisir la semaine dans deux projets (h et j), totaux par unité, mêmes cases dans l’onglet « Temps », jour visé verrouillé, absent de « Projets », échec d’un seul projet', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Nom de l’espace').fill('Semaine tous projets');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Semainetous'));
  await page.getByLabel('Votre nom').fill('Claire');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  await api(page, 'methods.importDefinition', { definition: hoursMethod() });
  const alpha = await api<{ id: string }>(page, 'projects.create', { name: 'Alpha', methodKey: 'exemple.simple_heures', fields: {} });
  const beta = await api<{ id: string; rev: number }>(page, 'projects.create', { name: 'Beta', methodKey: 'exemple.simple_pilotage', fields: {} });
  const action = (projectId: string, title: string, fields: Record<string, string | number>) => api<{ id: string }>(page, 'items.create', { projectId, typeKey: 'action', title, fields });
  const migration = await action(alpha.id, 'Migration', { responsable: 'Claire', charge: 40 });
  await action(alpha.id, 'Recette', { charge: 8 });
  const cadrage = await action(beta.id, 'Cadrage', { responsable: 'Claire', charge: 5 });
  const claire = (await api<{ people: { id: string; name: string }[] }>(page, 'people.add', { name: 'Claire' })).people.find((p) => p.name === 'Claire')!.id;
  // La semaine dernière de Beta est visée : ses jours seront verrouillés.
  await api(page, 'timesheets.setFor', { projectId: beta.id, personId: claire, entries: [{ itemId: cadrage.id, day: LAST_WEEK[0], quantity: 1 }] });
  await api(page, 'timesheets.setReviewSettings', { projectId: beta.id, mode: 'visa', period: 'week' });
  await api(page, 'timesheets.approve', { projectId: beta.id, personId: claire, start: LAST_WEEK[0], end: LAST_WEEK[6] });

  // 1. « Mon travail » : le panneau est replié — phrase fixe, total de la semaine, bouton.
  await myWork(page);
  const p = panel(page);
  await expect(p.getByRole('heading', { name: 'Mes temps de la semaine, tous projets' })).toBeVisible();
  await expect(p.locator('[data-timesheets="tous-phrase-fixe"]')).toHaveText('Seuls vos temps saisis sur ce poste, dans les projets que vous pouvez lire, sont montrés.');
  await expect(p.locator('[data-timesheets="tous-total-semaine"]')).toHaveText('0 h · 0 j');
  await expect(p.locator('table')).toHaveCount(0);
  const open = p.getByRole('button', { name: 'Saisir mes temps de la semaine' });
  await expect(open).toHaveAttribute('aria-expanded', 'false');
  await open.click();

  // 2. Grille : un groupe par projet, les éléments dont Claire a la charge ; « Recette » est dans « Autres éléments (1) ».
  const grid = p.locator('[data-timesheets="tous-grille"]');
  await expect(grid.locator('thead th[scope="col"]')).toHaveCount(9);
  await expect(grid.locator(`tbody[data-project="${alpha.id}"]`)).toHaveAttribute('aria-label', 'Alpha, temps en h');
  await expect(grid.locator(`tbody[data-project="${beta.id}"]`)).toHaveAttribute('aria-label', 'Beta, temps en j');
  await expect(cell(page, 'Alpha', 'A-2 Recette', MON, 'h')).toHaveCount(0);
  await expect(grid.getByRole('button', { name: 'Autres éléments (1)' })).toBeVisible();
  // Saisie dans les deux projets : totaux du jour et de la semaine par unité, jamais additionnés.
  await cell(page, 'Alpha', 'A-1 Migration', MON, 'h').fill('7');
  await cell(page, 'Beta', 'A-1 Cadrage', MON, 'j').fill('0,5');
  await expect(grid.locator(`[data-timesheets="tous-total-jour"][data-day="${MON}"]`)).toHaveText('7 h · 0,5 j');
  await expect(grid.locator(`[data-timesheets="tous-total-projet"][data-project="${alpha.id}"]`)).toHaveText('7 h');
  await expect(grid.locator(`[data-timesheets="tous-total-projet"][data-project="${beta.id}"]`)).toHaveText('0,5 j');
  await expect(p.locator('[data-timesheets="tous-total-semaine"]')).toHaveText('7 h · 0,5 j');
  // Clavier : flèche bas, même jour de la ligne suivante, d'un projet à l'autre ; flèche haut, retour.
  await cell(page, 'Alpha', 'A-1 Migration', MON, 'h').focus();
  await page.keyboard.press('ArrowDown');
  await expect(cell(page, 'Beta', 'A-1 Cadrage', MON, 'j')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(cell(page, 'Alpha', 'A-1 Migration', MON, 'h')).toBeFocused();
  await shot(page, 'bao4-semaine-tous-01-saisie', { hideNotifications: true });
  await p.getByRole('button', { name: 'Enregistrer la semaine' }).click();
  await expect(p.locator('[data-timesheets="tous-compte-rendu"]')).toContainText('Enregistré : Alpha (1 case), Beta (1 case).');
  const saved = async (projectId: string, weekDay = TODAY) => (await api<TimesheetWeek>(page, 'timesheets.week', { projectId, weekOf: weekDay })).rows.map((r) => [r.title, r.cells.map((c) => [c.day, c.quantity])]);
  expect(await saved(alpha.id)).toEqual([['Migration', [[MON, 7]]], ['Recette', []]]);
  expect(await saved(beta.id)).toEqual([['Cadrage', [[MON, 0.5]]]]);

  // 3. Semaine précédente : le jour visé de Beta est verrouillé, et c'est dit ; aucun geste de visa dans le panneau.
  await p.getByRole('button', { name: 'Semaine précédente, tous projets' }).click();
  const locked = cell(page, 'Beta', 'A-1 Cadrage', LAST_WEEK[0]!, 'j');
  await expect(locked).toHaveValue('1');
  await expect(locked).toBeDisabled();
  await expect(cell(page, 'Alpha', 'A-1 Migration', LAST_WEEK[0]!, 'h')).toBeEnabled();
  await expect(p.locator('[data-timesheets="tous-verrou"]')).toContainText('Jours verrouillés : ');
  await expect(p.getByRole('button', { name: /Viser|visa/i })).toHaveCount(0);
  await shot(page, 'bao4-semaine-tous-02-jour-vise', { hideNotifications: true });
  await p.getByRole('button', { name: 'Semaine suivante, tous projets' }).click();
  await expect(cell(page, 'Alpha', 'A-1 Migration', MON, 'h')).toHaveValue('7');

  // 4. L'onglet « Temps » de chaque projet montre les mêmes cases ; le panneau est absent de « Projets » et d'un projet.
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  for (const [name, item, unit, value] of [['Alpha', 'A-1 Migration', 'h', '7'], ['Beta', 'A-1 Cadrage', 'j', '0,5']] as const) {
    await nav.getByRole('button', { name: 'Projets', exact: true }).click();
    await expect(page.locator('[data-module-panels="workspace"]')).toHaveCount(1);
    await expect(panel(page)).toHaveCount(0);
    await expect(page.getByText('Mes temps de la semaine, tous projets')).toHaveCount(0);
    await page.getByRole('button', { name }).first().click();
    await ongletProjet(page, 'Temps', { exact: true });
    await expect(page.getByLabel(`${item}, ${dayLongName(MON)}, temps en ${unit}`, { exact: true })).toHaveValue(value);
    await expect(panel(page)).toHaveCount(0);
  }

  // 5. Échec d'un seul projet : Beta est clôturé entre la lecture et l'envoi (clôture et clic dans le même geste, avant que l'écran
  //    ait relu). Alpha est enregistré, Beta ne l'est pas, et le message du serveur le dit.
  await myWork(page);
  await panel(page).getByRole('button', { name: 'Saisir mes temps de la semaine' }).click();
  await cell(page, 'Alpha', 'A-1 Migration', TUE, 'h').fill('2');
  await cell(page, 'Beta', 'A-1 Cadrage', TUE, 'j').fill('1');
  const betaNow = (await api<{ project: { rev: number } }>(page, 'projects.get', { id: beta.id })).project;
  await page.evaluate(
    async ({ id, rev }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke('projects.close' as never, { id, rev, kind: 'approved', comment: 'Clôture pendant la saisie (essai).' } as never);
      if (!r.ok) throw new Error(`projects.close : ${r.error.message}`);
      type Bouton = { textContent: string | null; disabled: boolean; click(): void };
      const page = (globalThis as unknown as { document: { querySelectorAll(selector: string): Iterable<Bouton> } }).document;
      const save = [...page.querySelectorAll('[data-timesheets="semaine-tous-projets"] button[type="submit"]')].find((x) => x.textContent?.includes('Enregistrer la semaine'));
      if (!save || save.disabled) throw new Error('Bouton « Enregistrer la semaine » introuvable ou désactivé.');
      save.click();
    },
    { id: beta.id, rev: betaNow.rev },
  );
  const report = panel(page).locator('[data-timesheets="tous-compte-rendu"]');
  await expect(report).toContainText('Enregistré : Alpha (1 case).');
  await expect(report).toContainText('Non enregistré : Beta — Ce projet est clôturé ou archivé : il est consultable mais plus modifiable.');
  await expect(report).toContainText('Chaque projet s’enregistre séparément.');
  expect(await saved(alpha.id)).toEqual([['Migration', [[MON, 7], [TUE, 2]]], ['Recette', []]]);
  expect(await saved(beta.id)).toEqual([['Cadrage', [[MON, 0.5]]]]);
  // Relu : Beta, clôturé, n'est plus dans la feuille ; le total ne compte plus que les projets montrés.
  await expect(panel(page).locator(`tbody[data-project="${beta.id}"]`)).toHaveCount(0);
  await expect(panel(page).locator('[data-timesheets="tous-total-semaine"]')).toHaveText('9 h');
  await shot(page, 'bao4-semaine-tous-03-echec-un-projet', { hideNotifications: true });
  await app.close();
});

test('en équipe : un compte ne voit rien du projet qu’il ne lit pas — ni son nom, ni ses éléments, ni ses temps dans le total', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Nom de l’espace').fill('Semaine equipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Semaineequipe'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await api(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  const alpha = await api<{ id: string }>(page, 'projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage', fields: {} });
  const beta = await api<{ id: string }>(page, 'projects.create', { name: 'Zeta secret', methodKey: 'exemple.simple_pilotage', fields: {} });
  const migration = await api<{ id: string }>(page, 'items.create', { projectId: alpha.id, typeKey: 'action', title: 'Migration', fields: { responsable: 'Anna', charge: 10 } });
  const hidden = await api<{ id: string }>(page, 'items.create', { projectId: beta.id, typeKey: 'action', title: 'Dossier confidentiel', fields: { responsable: 'Anna', charge: 3 } });
  const anna = (await api<{ people: { id: string; name: string }[] }>(page, 'people.add', { name: 'Anna' })).people.find((x) => x.name === 'Anna')!.id;
  await api(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const account = await api<{ id: string }>(page, 'access.createAccount', { name: 'Anna' });
  const permissions: readonly AccessPermission[] = ACCESS_PRESETS.find((x) => x.key === 'contributeur')!.permissions;
  const role = await api<{ id: string }>(page, 'access.createRole', { name: 'Contributrice d’Alpha', permissions: [...permissions] });
  await api(page, 'access.assign', { accountId: account.id, roleId: role.id, scope: { kind: 'project', projectId: alpha.id } });
  await api(page, 'people.setAccount', { id: anna, accountId: account.id });
  // L'administrateur saisit pour Anna : 2 j dans Alpha, 5 j dans le projet qu'elle ne lit pas.
  await api(page, 'timesheets.setFor', { projectId: alpha.id, personId: anna, entries: [{ itemId: migration.id, day: MON, quantity: 2 }] });
  await api(page, 'timesheets.setFor', { projectId: beta.id, personId: anna, entries: [{ itemId: hidden.id, day: MON, quantity: 5 }] });

  await api(page, 'access.selectAccount', { accountId: account.id });
  await expect(page.getByTestId('current-account')).toContainText('Anna');
  await myWork(page);
  const p = panel(page);
  await expect(p.locator('[data-timesheets="tous-total-semaine"]')).toHaveText('2 j');
  await p.getByRole('button', { name: 'Saisir mes temps de la semaine' }).click();
  const grid = p.locator('[data-timesheets="tous-grille"]');
  await expect(grid.locator('tbody[data-project]')).toHaveCount(1);
  await expect(cell(page, 'Alpha', 'A-1 Migration', MON, 'j')).toHaveValue('2');
  await expect(grid.locator(`[data-timesheets="tous-total-jour"][data-day="${MON}"]`)).toHaveText('2 j');
  const text = (await p.innerText()).replace(/\s+/g, ' ');
  for (const secret of ['Zeta', 'secret', 'confidentiel', '7 j', '5 j']) expect(text, secret).not.toContain(secret);
  expect(await p.innerHTML()).not.toContain(beta.id);
  // Elle saisit dans Alpha : enregistré pour elle, sans rien toucher ailleurs.
  await cell(page, 'Alpha', 'A-1 Migration', TUE, 'j').fill('1');
  await p.getByRole('button', { name: 'Enregistrer la semaine' }).click();
  await expect(p.locator('[data-timesheets="tous-compte-rendu"]')).toContainText('Enregistré : Alpha (1 case).');
  await expect(p.locator('[data-timesheets="tous-total-semaine"]')).toHaveText('3 j');
  await shot(page, 'bao4-semaine-tous-04-equipe', { hideNotifications: true });
  await app.close();
});
