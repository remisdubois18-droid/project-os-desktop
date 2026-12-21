/**
 * Chantier R2 de l'audit du 18/12/2026 (D-480) sur le produit assemblé : réunion qui se répète « Sans fin », avec la reprise des
 * participants et de l'ordre du jour d'une séance à la suivante ; « Gérer la série… » → « Changer le rythme… » montre ce qui change
 * avant de valider ; une invitation de calendrier qui se répète remplit « Se répète » (avec sa séance retirée) ; une répétition que
 * l'outil ne sait pas reprendre est refusée en le disant. Un seul bouton bleu par fenêtre.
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

const plusDays = (iso: string, n: number) => {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
};
const icsDay = (iso: string) => iso.replace(/-/g, '');
const invitation = (rule: string, first: string, extra: string[] = []) =>
  Buffer.from(['BEGIN:VCALENDAR', 'VERSION:2.0', 'METHOD:REQUEST', 'BEGIN:VEVENT', 'UID:serie-fictive@partenaire.example.invalid', 'SUMMARY:Comité de suivi', `DTSTART:${icsDay(first)}T100000`, `DTEND:${icsDay(first)}T110000`, `RRULE:${rule}`, ...extra, 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n'));

test('série sans fin avec reprise, rythme changé avec aperçu, invitation récurrente reprise ou refusée', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const today = isoToday();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Lot R2');
    await page.getByLabel('Votre nom').fill('Léa Martin');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte du site', methodKey: 'builtin.simple' });

    await ouvrirProjet(page, 'Refonte du site');
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.getByRole('button', { name: '+ Réunion' }).click();
    const dialog = page.getByRole('dialog', { name: 'Planifier une réunion' });
    await dialog.locator('#meetings-title').fill('Point d’équipe');
    await dialog.locator('#meetings-date').fill(today);
    await dialog.locator('#meetings-schedule-start').fill('10:00');
    await dialog.locator('#meetings-schedule-end').fill('11:00');
    await dialog.locator('#meetings-repeat').selectOption('weekly');
    await dialog.locator('[data-repeat-endless]').check();
    await dialog.locator('[data-repeat-carry]').check();
    await expect(dialog.locator('[data-repeat-preview]')).toContainText('Premières séances : 14');
    await expect(dialog).toContainText('Le projet n’a pas de date de fin prévue : les séances sont créées trois mois à l’avance');
    await expect(dialog.locator('.btn-primary')).toHaveCount(1);
    await shot(page, 'r2-planifier-sans-fin');
    await dialog.getByRole('button', { name: 'Planifier', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('.toast').filter({ hasText: 'pour commencer (jusqu’à la fermeture du projet)' })).toBeVisible();

    // Séances marquées sans « sur N » ; la page de la première dit « jusqu’à la fermeture du projet » (R3, D-481).
    await expect(page.locator('[data-meeting-series-mark]').first()).toHaveText(' · ↻ 1');
    const line = page.locator('[data-meeting-series]');
    await expect(line).toContainText(/Séance 1 · chaque \S+, jusqu’à la fermeture du projet/);

    // Reprise : un participant ajouté à la première séance passe aux suivantes (geste habituel, partie locale).
    const list = await api<Array<{ item: { id: string }; series: { id: string } }>>(page, 'meetings.list', { projectId: project.id });
    const seriesId = list[0]!.series.id;
    await api(page, 'meetings.addParticipant', { meetingId: list[0]!.item.id, name: 'Alice' });
    const second = await api<{ participants: Array<{ name: string; attendance: string }> }>(page, 'meetings.get', { meetingId: list[1]!.item.id });
    expect(second.participants.map((p) => [p.name, p.attendance])).toEqual([['Alice', 'unknown']]);

    // Changer le rythme : aperçu d'abord, rien d'écrit ; puis appliqué.
    await line.getByRole('button', { name: 'Gérer la série…' }).click();
    const serie = page.getByRole('dialog', { name: /Série « Point d’équipe »/ });
    await expect(serie).toContainText('Participants et ordre du jour repris d’une séance à la suivante.');
    await serie.locator('[data-series-rhythm-open]').click();
    await serie.locator('#meetings-series-rhythm').selectOption('biweekly');
    await serie.locator('#meetings-series-rhythm-start').fill(plusDays(today, 7));
    await serie.locator('[data-series-rhythm-look]').click();
    const plan = serie.locator('[data-series-rhythm-plan]');
    await expect(plan).toContainText('Nouveau rythme : un ');
    await expect(plan).toContainText('déplacée du');
    // R3 (D-481) : une série jusqu'à la fermeture du projet garde une date pour chaque séance à venir (rien à la corbeille).
    await expect(plan).toContainText('Les séances déplacées gardent tout ce qui y a été saisi');
    await expect(plan).not.toContainText('à la corbeille');
    await expect(plan).toContainText('Les séances passées ne changent pas.');
    expect((await api<{ sessions: unknown[] }>(page, 'meetings.series', { seriesId })).sessions).toHaveLength(14);
    await expect(serie.locator('.btn-primary')).toHaveCount(1);
    await shot(page, 'r2-changer-rythme');
    await serie.locator('[data-series-rhythm-confirm]').click();
    await expect(page.locator('.toast').filter({ hasText: 'Nouveau rythme enregistré' })).toBeVisible();
    const after = await api<{ rhythm: string; sessions: Array<{ date: string }> }>(page, 'meetings.series', { seriesId });
    expect(after.rhythm).toBe('biweekly');
    expect(after.sessions.slice(0, 3).map((x) => x.date)).toEqual([today, plusDays(today, 7), plusDays(today, 21)]);
    await serie.getByRole('button', { name: 'Fermer', exact: true }).last().click();

    // Invitation qui se répète : « Se répète » rempli, la séance retirée par l'invitation est dite.
    await page.getByRole('button', { name: '+ Réunion' }).click();
    const first = plusDays(today, 2);
    await dialog.locator('[data-invitation-file]').setInputFiles({ name: 'comite.ics', mimeType: 'text/calendar', buffer: invitation('FREQ=WEEKLY;COUNT=4', first, [`EXDATE:${icsDay(plusDays(first, 14))}T100000`]) });
    await expect(dialog.locator('[data-invitation-summary]')).toContainText('se répète chaque');
    await expect(dialog.locator('#meetings-repeat')).toHaveValue('weekly');
    await expect(dialog.getByLabel('Nombre de séances')).toHaveValue('4');
    await expect(dialog.locator('[data-repeat-preview]')).toContainText('Selon l’invitation : 1 séance retirée.');
    await shot(page, 'r2-invitation-recurrente');
    await dialog.getByRole('button', { name: 'Planifier', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    const comite = (await api<Array<{ item: { title: string }; series: { id: string } | null }>>(page, 'meetings.list', { projectId: project.id })).find((m) => m.item.title === 'Comité de suivi')!;
    const dates = (await api<{ sessions: Array<{ date: string }> }>(page, 'meetings.series', { seriesId: comite.series!.id })).sessions.map((x) => x.date);
    expect(dates).toEqual([first, plusDays(first, 7), plusDays(first, 21)]);

    // Répétition que l'outil ne sait pas reprendre : refus dit, rien n'est repris.
    await page.getByRole('button', { name: '+ Réunion' }).click();
    await dialog.locator('[data-invitation-file]').setInputFiles({ name: 'quotidien.ics', mimeType: 'text/calendar', buffer: invitation('FREQ=DAILY;COUNT=5', first) });
    await expect(dialog.locator('[data-invitation-refusal]')).toContainText('Project OS ne sait pas reprendre (chaque jour)');
    await expect(dialog.locator('#meetings-title')).toHaveValue('');
  } finally {
    await app.close();
  }
});
