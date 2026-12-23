/**
 * BAO-19, étape 3 (UC-11, UC-16) — burndown d'un sprint sur le produit construit : historique lu sous les droits (genre `item`),
 * jours de travail de l'équipe (lundi à vendredi par défaut), courbe des points restants et ligne idéale en pointillé, tableau
 * équivalent, phrase écrite par le produit, jours futurs « À venir » (jamais 0), impression émulée (tableau ouvert), thème sombre,
 * aucune requête hors du poste. Les événements sont horodatés à l'exécution : le sprint est placé autour du jour réel.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { addDays, formatDateFr } from '../../src/core/domain/dates';
import { holidayDates } from '../../src/core/domain/public-holidays';
import { iterationsCourtes_2_0_0 } from '../../src/core/methods/library/iterations-courtes-2.0.0';
import { isoToday, launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';
import { tousLesProjets } from './helpers/projets-filtre';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}
type ItemLite = { id: string; ref: string; title: string; rev: number };
const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
// Jour de travail de l'équipe par défaut : lundi à vendredi, hors jours fériés (un sprint autour du 25 décembre en compte un).
const isWeekday = (iso: string) => ![0, 6].includes(new Date(`${iso}T12:00:00Z`).getUTCDay()) && !holidayDates(Number(iso.slice(0, 4))).includes(iso);

async function walk(page: Page, item: ItemLite, states: string[]): Promise<void> {
  for (const to of states) {
    const cur = await api<ItemLite>(page, 'items.get', { id: item.id });
    await api(page, 'items.transition', { id: item.id, rev: cur.rev, to });
  }
}

test('Burndown : historique sous les droits, jours de travail, courbe et ligne idéale, tableau, phrase, impression, thème sombre, aucune requête hors du poste', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const requests: string[] = [];
  page.context().on('request', (r) => requests.push(r.url()));
  page.on('request', (r) => requests.push(r.url()));
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));

  await page.getByLabel('Nom de l’Espace de travail').fill('Burndown');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Burndown'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(nav(page)).toBeVisible();
  // Méthode : copie de la méthode fournie avec un bloc `modules.agile` (l'insertion par le Studio est couverte par bao19-sprints).
  const lib = structuredClone(iterationsCourtes_2_0_0);
  const block = { sprintType: 'sprint', items: [{ typeKey: 'histoire', pointsField: 'estimation', sprintField: 'sprint' }], unit: 'points', velocityWindow: 3 };
  await api(page, 'methods.importDefinition', { definition: { ...lib, key: 'essai.burndown', name: 'Burndown d’essai', modules: { ...lib.modules, agile: block } } });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Portail', methodKey: 'essai.burndown' });

  const today = isoToday();
  const start = addDays(today, -7);
  const end = addDays(today, 7);
  const mk = (typeKey: string, title: string, fields: Record<string, unknown>) => api<ItemLite>(page, 'items.create', { projectId: project.id, typeKey, title, fields });
  const sprint = await mk('sprint', 'Sprint courant', { debut: start, fin: end, objectif_sprint: 'Livrer' });
  await walk(page, sprint, ['en_cours']);
  const crit = { criteres_acceptation: 'Accepté' };
  const a = await mk('histoire', 'Déclarer', { ...crit, estimation: 5, sprint: sprint.id });
  await mk('histoire', 'Suivre', { ...crit, estimation: 3, sprint: sprint.id });
  await walk(page, a, ['prete', 'en_cours', 'terminee']);

  await rubrique(page, 'Projets');
  await tousLesProjets(page);
  await page.locator('.project-card', { hasText: 'Portail' }).click();
  await ongletProjet(page, 'Suivi des sprints', { exact: true });
  const section = page.locator('section[data-agile="burndown"]');
  await expect(section.getByLabel('Sprint du burndown')).toHaveValue(sprint.id);
  const chart = section.locator('[data-chart="agile-burndown"]');
  await expect(chart).toHaveAttribute('data-chart-status', 'ready');

  // Jours de travail de l'équipe (lundi à vendredi par défaut) du début à la fin, bornes comprises.
  const days: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) if (isWeekday(d)) days.push(d);
  const rows = chart.locator('table.chart-table tbody tr');
  await expect(rows).toHaveCount(days.length);
  const past = days.filter((d) => d <= today);
  const lastKnown = past[past.length - 1]!;
  // Restant : 8 points avant aujourd'hui (états de création), 3 points aujourd'hui (5 faits) ; jours futurs « À venir ».
  const expected = lastKnown === today ? '3 points' : '8 points';
  await expect(rows.nth(past.length - 1).locator('td').first()).toHaveText(expected);
  await expect(rows.nth(past.length).locator('td').first()).toHaveText('À venir');
  await expect(rows.nth(0).locator('td').nth(1)).toHaveText('8 points');
  await expect(rows.nth(days.length - 1).locator('td').nth(1)).toHaveText('0 points');
  const phrase = section.locator('[data-agile="burndown-phrase"]');
  await expect(phrase).toContainText(`Burndown de ${sprint.ref} · Sprint courant : du ${formatDateFr(start)} au ${formatDateFr(end)}, ${days.length} jours de travail de l’équipe ; total 8 points.`);
  await expect(phrase).toContainText(`Restant au ${formatDateFr(lastKnown)} : ${expected}`);
  await expect(phrase).toContainText('Calculé sur les éléments et les points actuels du sprint.');
  // Ligne idéale : nom dans la légende et trait pointillé (distinguée autrement que par la couleur).
  await expect(chart.locator('.chart-canvas svg')).toContainText('Ligne idéale');
  expect(await chart.locator('.chart-canvas svg path[stroke-dasharray]').count()).toBeGreaterThan(0);
  await expect(chart.locator('[data-chart-description]')).toContainText('à venir');

  // Impression émulée : le tableau équivalent est ouvert.
  await page.emulateMedia({ media: 'print' });
  await expect(chart.locator('table.chart-table')).toBeVisible();
  await page.emulateMedia({ media: 'screen' });

  // Thème sombre.
  const surface = () => page.evaluate(`getComputedStyle(document.querySelector('section[data-agile="burndown"]')).backgroundColor`) as Promise<string>;
  const light = await surface();
  await page.evaluate(() => (globalThis as unknown as { document: { documentElement: { setAttribute(n: string, v: string): void } } }).document.documentElement.setAttribute('data-theme', 'dark'));
  await expect.poll(surface).not.toBe(light);
  await expect(chart).toHaveAttribute('data-chart-status', 'ready');
  await section.scrollIntoViewIfNeeded();
  await shot(page, 'bao19-burndown-sombre');

  const outside = requests.filter((u) => !/^(app|data|blob|devtools|chrome-extension|about):/i.test(u));
  expect(outside).toEqual([]);
  expect(erreurs).toEqual([]);
  await app.close();
});
