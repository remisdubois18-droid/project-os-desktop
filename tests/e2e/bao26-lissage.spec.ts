/**
 * BAO-26, étape 4, sur l'application assemblée — lisser la charge d'un projet (UC-18). L'essai part du **jour réel** (D-266 : aucune date passée)
 * et pose son calendrier autour du lundi « L » de la semaine qui suit la semaine prochaine : l'équipe travaille du lundi au vendredi, aucun férié
 * retenu ; personne n'a de jours propres. Attendus écrits à la main d'après ce calendrier (S1 = semaine de L, S2 = L + 7, S3 = L + 14, S4 = L + 21) :
 * - Claire (capacité 5 j) : A-1 (5 j, L → L+4), critique (A-3 la suit dès L+7) ; A-2 (3 j, L → L+2), sans lien. S1 : 8 j. Proposition :
 *   A-2 au L+7 → L+9, « dans sa marge libre », cochée.
 * - Eve (capacité 5 j) : A-4 (5 j, L+14 → L+18) et A-5 (3 j, L+16 → L+18) finissent avec le projet (L+18). S3 : 8 j. Proposition à part :
 *   A-4 au L+17 → L+23, « repousse la fin du projet », décochée.
 * Parcours : proposer → appliquer les cochées → onglet « Charge » : seule la surcharge d'Eve reste → « Annuler » → deux surcharges → proposer,
 * cocher aussi A-4, appliquer → « Charge » : aucune surcharge → relance : gardé.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { addDays, formatDateFr } from '../../src/core/domain/dates';
import { frenchHolidays } from '../../src/core/domain/public-holidays';
import { periodOf } from '../../src/core/finance/workload';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { isoToday, launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';

const METROPOLE_KEYS = frenchHolidays(2000).map((h) => h.key);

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

type Item = { id: string; ref: string; fields: Record<string, unknown> };
const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });
const dates = async (page: Page, id: string) => {
  const f = (await api<Item>(page, 'items.get', { id })).fields;
  return [f.debut, f.echeance];
};

async function openProject(page: Page) {
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Chantier' }).first().click();
}

test('lisser la charge : proposer, cocher, appliquer en une action, « Annuler », onglet Charge sans surcharge, relance', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByLabel('Nom de l’espace').fill('Lissage');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Lissage'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(nav(page)).toBeVisible();

  const L = addDays(periodOf('week', isoToday()).start, 14);
  const d = (n: number) => addDays(L, n);
  const fr = (n: number) => formatDateFr(d(n));
  const year = Number(L.slice(0, 4));
  await api(page, 'workcal.setTeam', {
    rhythm: { weeks: [[1, 2, 3, 4, 5].map((day) => ({ day, part: 'day' }))], anchor: null },
    closed: [],
    worked: [],
    alsaceMoselle: false,
    holidaysOff: [year - 1, year, year + 1].flatMap((y) => METROPOLE_KEYS.map((key) => ({ year: y, key }))),
  });
  await api(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier', methodKey: 'exemple.simple_pilotage', fields: {} });
  const action = (title: string, fields: Record<string, string | number>) => api<Item>(page, 'items.create', { projectId: project.id, typeKey: 'action', title, fields });
  const a1 = await action('Recette', { responsable: 'Claire', charge: 5, debut: d(0), echeance: d(4) });
  const a2 = await action('Notice', { responsable: 'Claire', charge: 3, debut: d(0), echeance: d(2) });
  const a3 = await action('Mise en ligne', { responsable: 'Dan', charge: 2, debut: d(7), echeance: d(18) });
  const a4 = await action('Formation', { responsable: 'Eve', charge: 5, debut: d(14), echeance: d(18) });
  const a5 = await action('Support', { responsable: 'Eve', charge: 3, debut: d(16), echeance: d(18) });
  expect([a1.ref, a2.ref, a3.ref, a4.ref, a5.ref]).toEqual(['A-1', 'A-2', 'A-3', 'A-4', 'A-5']);
  await api(page, 'links.create', { projectId: project.id, fromId: a3.id, toId: a1.id, kind: 'depends_on' });
  await api(page, 'finance.setCapacity', { projectId: project.id, resource: 'Claire', capacity: 5 });
  await api(page, 'finance.setCapacity', { projectId: project.id, resource: 'Eve', capacity: 5 });

  // 0. Onglet « Charge » : deux surcharges.
  await openProject(page);
  await ongletProjet(page, 'Charge', { exact: true });
  await expect(page.locator('#finance-overload-title')).toHaveText('Surcharges (2)');

  // 1. Proposer : une proposition dans les marges (cochée), une à part qui repousse la fin (décochée). Rien n'est écrit.
  await ongletProjet(page, 'Lissage', { exact: true });
  const tab = page.getByTestId('leveling');
  await expect(tab.locator('[data-leveling="regles"]')).toContainText('il n’avance jamais une date et n’applique rien de lui-même');
  await tab.getByRole('button', { name: 'Proposer un lissage' }).click();
  const r2 = tab.locator('tr[data-leveling-item="A-2"]');
  const r4 = tab.locator('tr[data-leveling-item="A-4"]');
  await expect(r2).toHaveAttribute('data-margin', 'free');
  await expect(r2).toContainText(`du ${fr(0)} au ${fr(2)}`);
  await expect(r2).toContainText(`du ${fr(7)} au ${fr(9)}`);
  await expect(r2).toContainText(`Surcharge de Claire — Semaine du ${fr(0)} : 8 j pour une capacité de 5 j`);
  await expect(r2).toContainText('dans sa marge libre');
  await expect(r2.getByRole('checkbox', { name: 'Appliquer la proposition pour A-2' })).toBeChecked();
  await expect(r4).toHaveAttribute('data-margin', 'end');
  await expect(r4).toContainText(`du ${fr(17)} au ${fr(23)}`);
  await expect(r4).toContainText('repousse la fin du projet');
  await expect(r4.getByRole('checkbox', { name: 'Appliquer la proposition pour A-4' })).not.toBeChecked();
  await expect(tab.getByRole('heading', { name: 'Repoussent la fin du projet (décochées : à vous de choisir)' })).toBeVisible();
  expect(await dates(page, a2.id)).toEqual([d(0), d(2)]);
  await shot(page, 'bao26-lissage-propositions');

  // 2. Appliquer les cochées : A-2 seule est écrite.
  await tab.getByRole('button', { name: 'Appliquer les propositions cochées' }).click();
  await expect(page.getByTestId('leveling-announce')).toHaveText('1 élément repoussé : A-2. La charge est recalculée dans l’onglet « Charge ».');
  expect(await dates(page, a2.id)).toEqual([d(7), d(9)]);
  expect(await dates(page, a4.id)).toEqual([d(14), d(18)]);
  await ongletProjet(page, 'Charge', { exact: true });
  await expect(page.locator('#finance-overload-title')).toHaveText('Surcharges (1)');
  await expect(page.locator('[data-finance="surcharges"]')).toContainText(`Eve — Semaine du ${fr(14)}`);
  await expect(page.locator(`tr[data-resource="Claire"] td[data-period="${d(0)}"]`)).toContainText('5 j');
  await expect(page.locator(`tr[data-resource="Claire"] td[data-period="${d(7)}"]`)).toContainText('3 j');

  // 3. « Annuler » : A-2 revient, deux surcharges.
  await ongletProjet(page, 'Lissage', { exact: true });
  await tab.getByRole('button', { name: 'Annuler', exact: true }).click();
  await expect(page.getByTestId('leveling-announce')).toHaveText('Changement annulé.');
  expect(await dates(page, a2.id)).toEqual([d(0), d(2)]);
  await ongletProjet(page, 'Charge', { exact: true });
  await expect(page.locator('#finance-overload-title')).toHaveText('Surcharges (2)');

  // 4. Proposer de nouveau, cocher aussi A-4 (elle repousse la fin), appliquer : plus aucune surcharge.
  await ongletProjet(page, 'Lissage', { exact: true });
  await tab.getByRole('button', { name: 'Proposer un lissage' }).click();
  await tab.getByRole('checkbox', { name: 'Appliquer la proposition pour A-4' }).check();
  await tab.getByRole('button', { name: 'Appliquer les propositions cochées' }).click();
  await expect(page.getByTestId('leveling-announce')).toHaveText('2 éléments repoussés : A-2, A-4. La charge est recalculée dans l’onglet « Charge ».');
  expect(await dates(page, a2.id)).toEqual([d(7), d(9)]);
  expect(await dates(page, a4.id)).toEqual([d(17), d(23)]);
  expect(await dates(page, a1.id)).toEqual([d(0), d(4)]);
  expect(await dates(page, a5.id)).toEqual([d(16), d(18)]);
  await ongletProjet(page, 'Charge', { exact: true });
  await expect(page.locator('#finance-overload-title')).toHaveText('Surcharges (0)');
  await expect(page.locator('[data-finance="surcharges"]')).toContainText('Aucune surcharge par rapport aux capacités du projet.');
  await shot(page, 'bao26-lissage-charge-apres');
  await app.close();

  // 5. Relance : les dates et la charge sans surcharge sont gardées ; un nouveau lissage n'a plus rien à proposer.
  ({ app, page } = await launch(s));
  expect(await dates(page, a2.id)).toEqual([d(7), d(9)]);
  expect(await dates(page, a4.id)).toEqual([d(17), d(23)]);
  await openProject(page);
  await ongletProjet(page, 'Charge', { exact: true });
  await expect(page.locator('#finance-overload-title')).toHaveText('Surcharges (0)');
  await ongletProjet(page, 'Lissage', { exact: true });
  await page.getByTestId('leveling').getByRole('button', { name: 'Proposer un lissage' }).click();
  await expect(page.getByTestId('leveling').locator('[data-leveling="statut"]')).toHaveText('Aucune surcharge par rapport aux capacités du projet : rien à lisser.');
  await app.close();
});
