/**
 * CAL-g sur l'application assemblée (D-132 (2), D-136 Q1, Q6 (a), D-170) — l'onglet « Charge » d'un projet et la charge partagée du portefeuille comptent en jours de
 * travail, avec les jours que lit le serveur : jours de la personne, sinon de l'équipe ; capacité de la période réduite des jours non travaillés, dite à l'écran.
 * L'essai part du **jour réel** et pose lui-même son calendrier autour du lundi de la semaine prochaine (D-266 : aucune date passée) : l'équipe compte sept jours sur sept et ferme le samedi et le
 * dimanche de cette semaine, aucun férié retenu ; Claire a un rythme du lundi au vendredi et ne travaille pas le mercredi ni le jeudi. Ni le jour de la semaine, ni un
 * férié n'y changent rien, et l'attendu est écrit d'après ce calendrier (jamais recalculé par la fonction essayée). Compté en jours du calendrier, Dan aurait 3,6 et 2,4.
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
import { setPersonCapacity } from './helpers/capacite';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { vuePortefeuille } from './helpers/vues-portefeuille';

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

test('charge du projet et charge partagée en jours de travail : jours de la personne et de l’équipe, capacité de la période réduite et dite', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1280, height: 813 });
  await page.getByLabel('Nom de l’Espace de travail').fill('Charge jours');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'ChargeJours'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();

  // Le calendrier posé par l'essai, ancré sur le lundi de la semaine **prochaine** (jamais sur le jour de la semaine) : depuis D-264/D-266,
  // un élément ouvert sans temps dont la fin est passée est « non planifié » et le reste part d'aujourd'hui ; toutes les dates sont donc à venir.
  const monday = addDays(periodOf('week', isoToday()).start, 7);
  const d = (n: number) => addDays(monday, n);
  const year = Number(monday.slice(0, 4));
  await api(page, 'workcal.setTeam', {
    rhythm: { weeks: [[1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, part: 'day' }))], anchor: null },
    closed: [{ from: d(5), to: d(6), part: 'day' }],
    worked: [],
    alsaceMoselle: false,
    holidaysOff: [year - 1, year, year + 1].flatMap((y) => METROPOLE_KEYS.map((key) => ({ year: y, key }))),
  });
  const weekdays = { weeks: [[1, 2, 3, 4, 5].map((day) => ({ day, part: 'day' as const }))], anchor: null };
  await api(page, 'workcal.setPerson', { account: null, name: 'Claire', rhythms: [{ from: d(-70), rhythm: weekdays }], off: [{ from: d(2), to: d(3), part: 'day' }], worked: [] });

  await api(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier', methodKey: 'exemple.simple_pilotage', fields: {} });
  const action = (title: string, fields: Record<string, string | number>) => api(page, 'items.create', { projectId: project.id, typeKey: 'action', title, fields });
  await action('Recette', { responsable: 'Claire', charge: 4, echeance: d(2) });
  await action('Migration', { responsable: 'Dan', charge: 6, debut: d(4), echeance: d(8) });
  await setPersonCapacity(page, 'Claire', 5);

  const week1 = formatDateFr(d(0));
  // Onglet « Charge » du projet.
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Chantier');
  await ongletProjet(page, 'Charge', { exact: true });
  const claire = page.locator('tr[data-resource="Claire"]');
  const dan = page.locator('tr[data-resource="Dan"]');
  await expect(claire.locator('[data-finance="jours-ressource"]')).toHaveText('jours de Claire');
  await expect(dan.locator('[data-finance="jours-ressource"]')).toHaveText('jours de l’équipe');
  // Claire : 5 de capacité saisie, 3 pour la semaine (mercredi et jeudi non travaillés), 4 de charge : surcharge de la période.
  await expect(claire.locator(`td[data-period="${d(0)}"]`)).toContainText('4 j');
  await expect(claire.locator(`td[data-period="${d(0)}"] [data-finance="capacite-periode"]`)).toHaveText('capacité de la période : 3 j');
  await expect(claire.locator(`td[data-period="${d(0)}"]`)).toContainText('surcharge');
  await expect(page.locator('[data-finance="surcharges"]')).toContainText(`Claire — Semaine du ${week1} : 4 j pour une capacité de la période de 3 j (5 j saisis, réduits des jours non travaillés)`);
  // Dan : 6 réparti sur vendredi (1), puis lundi et mardi (2) — le samedi et le dimanche fermés ne comptent pas : 2 et 4.
  await expect(dan.locator(`td[data-period="${d(0)}"]`)).toContainText('2 j');
  await expect(dan.locator(`td[data-period="${d(7)}"]`)).toContainText('4 j');
  await expect(dan.locator('[data-finance="capacite-periode"]')).toHaveCount(0);
  const explanations = page.locator('[data-finance="explications-charge"]');
  await expect(explanations).toContainText('au prorata des jours de travail de la ressource');
  await expect(explanations).not.toContainText('jours calendaires');
  await expect(explanations).not.toContainText('(s)');
  await shot(page, 'cal-g-charge-projet');

  // Charge partagée du portefeuille : mêmes jours, même capacité de période.
  await rubrique(page, 'Vue d’ensemble');
  await vuePortefeuille(page, 'Charge partagée');
  const sClaire = page.locator('tr[data-resource="Claire"]');
  const sDan = page.locator('tr[data-resource="Dan"]');
  await expect(sClaire.locator('[data-portfolio="jours-ressource"]')).toHaveText('jours de Claire');
  await expect(sClaire.locator(`td[data-period="${d(0)}"] [data-portfolio="capacite-periode"]`)).toHaveText('capacité de la période : 3 j');
  await expect(sDan.locator(`td[data-period="${d(0)}"]`)).toContainText('2 j');
  await expect(sDan.locator(`td[data-period="${d(7)}"]`)).toContainText('4 j');
  await expect(page.locator('[data-portfolio="surcharges"]')).toContainText(`Claire — Semaine du ${week1} : 4 j sur 1 projet pour une capacité de la période de 3 j`);
  await shot(page, 'cal-g-charge-partagee');

  // Les jours de travail changent : la charge se met à jour sans rien recharger (Claire travaille le mercredi et le jeudi).
  await api(page, 'workcal.setPerson', { account: null, name: 'Claire', rhythms: [{ from: d(-70), rhythm: weekdays }], off: [], worked: [] });
  await expect(sClaire.locator(`td[data-period="${d(0)}"] [data-portfolio="capacite-periode"]`)).toHaveCount(0);
  await app.close();
});
