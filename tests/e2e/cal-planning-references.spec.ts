/**
 * CAL-h sur l'application assemblée (D-132 (2), D-136 Q1, Q2 (1), Q3 (1), D-175) — le Planning compte en jours de travail (en-tête, colonnes, hachures sur les
 * barres) et les Références aussi. Espace individuel, écran de 1280×813, clavier seul pour les réglages du Planning.
 * Planning : au **jour réel** de l'application, calendrier posé par l'essai autour de ce jour : sept jours sur sept, **fériés retirés pour y−1, y et y+1**
 * (le 11 novembre tombe dans la fenêtre), équipe fermée à J+1 et J+2 ; Claire, sans compte, absente à J+4 et « travaillé quand même » à J+2. L'attendu est
 * écrit d'après ce calendrier (jamais recalculé par la fonction essayée).
 * Références : dates en dur loin du jour réel (aucun férié de 2031 dans ces intervalles : Pâques 2031 le 13 avril), équipe fermée du 2031-03-05 au 2031-03-06.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { addDays } from '../../src/core/domain/dates';
import { frenchHolidays } from '../../src/core/domain/public-holidays';
import { isoToday, launch, sandbox, shot } from './app';
import { tabUntilFocused } from './helpers/keyboard';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet } from './helpers/espaces';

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

/** Jours (AAAA-MM-JJ) couverts par les hachures d'une barre. */
async function hatched(bar: Locator): Promise<string[]> {
  const spans = await bar.locator('.timeline-bar-off').evaluateAll((els) => els.map((e) => [(e as unknown as { getAttribute(n: string): string }).getAttribute('data-from'), (e as unknown as { getAttribute(n: string): string }).getAttribute('data-to')] as const));
  const out: string[] = [];
  for (const [from, to] of spans) for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

test('Planning et Références en jours de travail : en-tête grisé, barres hachurées selon la personne, écarts de références en jours de travail', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1280, height: 813 });
  await page.getByLabel('Nom de l’Espace de travail').fill('Planning jours');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'PlanningJours'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const today = isoToday();
  const year = Number(today.slice(0, 4));
  const [j1, j2, j4] = [1, 2, 4].map((n) => addDays(today, n));
  await api(page, 'workcal.setTeam', {
    rhythm: { weeks: [[1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, part: 'day' }))], anchor: null },
    closed: [{ from: j1, to: j2, part: 'day' }, { from: '2031-03-05', to: '2031-03-06', part: 'day' }],
    worked: [],
    alsaceMoselle: false,
    holidaysOff: [year - 1, year, year + 1].flatMap((y) => METROPOLE_KEYS.map((key) => ({ year: y, key }))),
  });
  await api(page, 'workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [{ from: j4, to: j4, part: 'day' }], worked: [{ from: j2, to: j2, part: 'day' }] });

  // Planning : deux actions de J−2 à J+8, l'une confiée à Claire, l'autre sans responsable.
  const alpha = await api<{ id: string }>(page, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple', fields: {} });
  const action = (title: string, responsable?: string) =>
    api(page, 'items.create', { projectId: alpha.id, typeKey: 'action', title, fields: { debut: addDays(today, -2), echeance: addDays(today, 8), ...(responsable ? { responsable } : {}) } });
  await action('Recette de Claire', 'Claire');
  await action('Sans responsable');
  const denialsBefore = (await api<{ entityKind: string }[]>(page, 'history.list', { limit: 1000 })).filter((e) => e.entityKind === 'access_denial').length;

  await ouvrirProjet(page, 'Alpha');
  await ongletProjet(page, 'Planning', { exact: true });
  await expect(page.getByTestId('timeline-display')).toHaveText('Affichage'); // échelle automatique, aucun regroupement
  // En-tête grisé exactement à J+1 et J+2 (ni samedi ni dimanche, ni férié).
  await expect(page.locator('.timeline-day[data-off]')).toHaveCount(2);
  await expect(page.locator(`.timeline-day[data-day="${j1}"]`)).toHaveAttribute('data-off', 'day');
  await expect(page.locator(`.timeline-day[data-day="${j2}"]`)).toHaveAttribute('data-off', 'day');
  await expect(page.locator('.timeline-off-band')).toHaveCount(1);
  // Barres : Claire hachurée à J+1 et J+4, pas à J+2 ; sans responsable : J+1 et J+2.
  const claireBar = page.locator('.timeline-row[data-item-ref="A-1"] .timeline-bar');
  const teamBar = page.locator('.timeline-row[data-item-ref="A-2"] .timeline-bar');
  await expect.poll(() => hatched(claireBar)).toEqual([j1, j4]);
  expect(await hatched(teamBar)).toEqual([j1, j2]);
  // DSA-22 : le titre a un fond plein mais ne couvre que son texte : la dernière hachure reste découverte.
  const texte = (await claireBar.locator('.timeline-bar-text').boundingBox())!;
  const derniere = (await claireBar.locator('.timeline-bar-off').last().boundingBox())!;
  expect(texte.x + texte.width).toBeLessThan(derniere.x + derniere.width);
  await expect(claireBar).toHaveAccessibleName(/jours de Claire/);
  await expect(teamBar).toHaveAccessibleName(/jours de l’équipe/);
  await expect(claireBar).toHaveAttribute('title', /jours de Claire/);
  await expect(page.getByTestId('timeline-days-sentence')).toContainText('Jours non travaillés : ceux de l’équipe');
  await page.getByRole('region', { name: 'Planning' }).scrollIntoViewIfNeeded();
  await page.evaluate(() => (globalThis as unknown as { scrollBy(x: number, y: number): void }).scrollBy(0, 250));
  await shot(page, 'cal-h-01-planning-jours');
  // Réglage au clavier seul : Entrée sur « Affichage », Tab jusqu'au groupe « Échelle du temps » (le choix coché a le focus), flèches jusqu'à « Par semaine » : rien n'est grisé ; retour à « Automatique ».
  const scale = (name: string) => page.getByRole('radiogroup', { name: 'Échelle du temps' }).getByRole('radio', { name });
  await tabUntilFocused(page, page.getByTestId('timeline-display'));
  await page.keyboard.press('Enter');
  await tabUntilFocused(page, scale('Automatique'));
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(scale('Par semaine')).toBeChecked();
  await expect(page.locator('.timeline-day[data-off]')).toHaveCount(0);
  await expect(page.locator('.timeline-off-band')).toHaveCount(0);
  await expect(page.locator('.timeline-bar-off')).toHaveCount(0);
  await expect(page.getByTestId('timeline-days-sentence')).toHaveCount(0);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(scale('Automatique')).toBeChecked();
  await expect(page.locator('.timeline-day[data-off]')).toHaveCount(2);

  // Références, dans un projet `builtin.phases` (seule méthode intégrée qui a un type « changement », donc l'onglet).
  const beta = await api<{ id: string }>(page, 'projects.create', { name: 'Portail', methodKey: 'builtin.phases', fields: {} });
  const livrable = await api<{ id: string; rev: number }>(page, 'items.create', { projectId: beta.id, typeKey: 'livrable', title: 'Maquettes validées', fields: { echeance: '2031-03-03' } });
  await api(page, 'phases.plan', { projectId: beta.id, phaseKey: 'cadrage', plannedEnd: '2031-01-13', previousPlannedEnd: null });
  await api(page, 'baselines.capture', { projectId: beta.id, label: 'Référence initiale' });
  await api(page, 'items.update', { id: livrable.id, rev: livrable.rev, fields: { echeance: '2031-03-17' } });
  await api(page, 'phases.plan', { projectId: beta.id, phaseKey: 'cadrage', plannedEnd: '2031-01-27', previousPlannedEnd: '2031-01-13' });
  await ouvrirProjet(page, 'Portail');
  await ongletProjet(page, 'Références du planning', { exact: true });
  const dueGap = page.locator('.baseline-compare tr[data-item-ref="L-1"][data-field="due"]');
  await expect(dueGap).toContainText('03/03/2031');
  await expect(dueGap).toContainText('17/03/2031');
  await expect(dueGap).toContainText('+12 jours de travail'); // 14 jours du calendrier, moins les 5 et 6 fermés
  await expect(dueGap).not.toContainText('+14 jours');
  const milestoneGap = page.locator('[data-baseline="jalons"] tr[data-phase="cadrage"]');
  await expect(milestoneGap).toContainText('+14 jours de travail');
  await expect(page.locator('[data-baseline="ecarts-jours"]')).toContainText('Les écarts sont comptés en jours de travail de l’équipe ; les dates restent celles du calendrier.');
  await shot(page, 'cal-h-02-references-jours');

  // Aucun refus n'est inscrit au Journal pendant l'essai.
  const denialsAfter = (await api<{ entityKind: string }[]>(page, 'history.list', { limit: 1000 })).filter((e) => e.entityKind === 'access_denial').length;
  expect(denialsAfter).toBe(denialsBefore);
  await app.close();
});
