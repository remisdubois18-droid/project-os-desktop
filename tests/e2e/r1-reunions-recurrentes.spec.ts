/**
 * Chantier R1 de l'audit du 18/12/2026 (D-478) sur le produit assemblé : « Planifier une réunion » qui se répète chaque semaine,
 * quatre séances créées d'un coup ; la page d'une séance dit sa place dans la série ; « Gérer la série… » change l'horaire des séances
 * à venir (une séance changée seule garde le sien), puis arrête la série (séances à venir à la corbeille, celle du jour reste). Un seul bouton bleu par
 * fenêtre et par page.
 */
import { expect, test, type Page } from '@playwright/test';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { isoToday, launch, sandbox, shot } from './app';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${m as string} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

const BLEUS_PAGE = `(() => Array.from(document.querySelectorAll('.btn-primary')).filter((b) => b.getBoundingClientRect().width > 0 && !b.closest('[role=dialog], .modal, .toast')).length)()`;

test('réunion qui se répète : planifiée d’un geste, séance modifiée seule, série modifiée puis arrêtée', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const today = isoToday();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Lot R1');
    await page.getByLabel('Votre nom').fill('Léa Martin');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
    await api(page, 'projects.create', { name: 'Refonte du site', methodKey: 'builtin.simple' });

    await ouvrirProjet(page, 'Refonte du site');
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.getByRole('button', { name: '+ Réunion' }).click();
    const dialog = page.getByRole('dialog', { name: 'Planifier une réunion' });
    await dialog.locator('#meetings-title').fill('Point d’équipe');
    const first = today;
    await dialog.locator('#meetings-date').fill(first);
    await dialog.locator('#meetings-schedule-start').fill('10:00');
    await dialog.locator('#meetings-schedule-end').fill('11:00');
    await dialog.locator('#meetings-repeat').selectOption('weekly');
    await dialog.getByLabel('Nombre de séances').fill('4');
    await expect(dialog.locator('[data-repeat-preview]')).toContainText('4 séances, du');
    await expect(dialog.locator('.btn-primary')).toHaveCount(1);
    await shot(page, 'r1-planifier-serie');
    await dialog.getByRole('button', { name: 'Planifier', exact: true }).click();
    await expect(dialog).toHaveCount(0);

    // Quatre séances dans « À venir », marquées 1/4 à 4/4 ; la première est ouverte et dit sa place.
    await expect(page.locator('[data-meeting-series-mark]')).toHaveText([' · ↻ 1/4', ' · ↻ 2/4', ' · ↻ 3/4', ' · ↻ 4/4']);
    const line = page.locator('[data-meeting-series]');
    await expect(line).toContainText('Séance 1 sur 4 · chaque');
    expect(await page.evaluate(BLEUS_PAGE)).toBe(1);

    // Une séance changée seule : la 3e passe à 14 h (geste habituel, partie locale).
    const list = await api<Array<{ item: { id: string }; series: { id: string } }>>(page, 'meetings.list', { projectId: (await api<Array<{ id: string; name: string }>>(page, 'projects.list', {})).find((p) => p.name === 'Refonte du site')!.id });
    const seriesId = list[0]!.series.id;
    await api(page, 'meetings.setAccess', { meetingId: list[2]!.item.id, hours: { start: '14:00', end: '15:00', timeZone: await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone) } });

    // La série passe à 9 h d'un geste.
    await line.getByRole('button', { name: 'Gérer la série…' }).click();
    const serie = page.getByRole('dialog', { name: /Série « Point d’équipe »/ });
    await expect(serie.locator('.meetings-series-sessions li')).toHaveCount(4);
    await expect(serie.locator('.btn-primary')).toHaveCount(1);
    await serie.locator('#meetings-series-start').fill('09:00');
    await serie.locator('#meetings-series-end').fill('10:00');
    await shot(page, 'r1-gerer-serie');
    await serie.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(page.locator('.toast').filter({ hasText: 'Série enregistrée : 3 séances à venir modifiées' })).toBeVisible();
    const after = await api<{ sessions: Array<{ hours: { start: string } | null }> }>(page, 'meetings.series', { seriesId });
    expect(after.sessions.map((x) => x.hours?.start)).toEqual(['09:00', '09:00', '14:00', '09:00']);

    // Arrêter la série : les séances à venir après aujourd'hui vont à la corbeille.
    await serie.getByRole('button', { name: 'Arrêter la série…' }).click();
    await serie.locator('[data-series-stop-confirm]').getByRole('button', { name: 'Oui, arrêter la série' }).click();
    await expect(page.locator('.toast').filter({ hasText: 'Série arrêtée : 3 séances à venir mises à la corbeille' })).toBeVisible();
    await expect(serie).toContainText('Série arrêtée');
    await serie.getByRole('button', { name: 'Fermer', exact: true }).last().click();
    // La séance du jour reste, seule dans la série arrêtée.
    await expect(page.locator('[data-meeting-series-mark]')).toHaveText([' · ↻ 1/1']);
    await expect(line).toContainText('Séance 1 sur 1 · série arrêtée');
    await expect(line.getByRole('button', { name: 'Voir la série…' })).toBeVisible();
  } finally {
    await app.close();
  }
});
