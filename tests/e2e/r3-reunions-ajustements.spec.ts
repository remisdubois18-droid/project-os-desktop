/**
 * Chantier R3 de l'audit du 18/12/2026 (D-481) sur le produit assemblé :
 * - une réunion qui se répète « Jusqu’à la fermeture du projet » a ses séances jusqu'à la date de fin prévue du projet (dite à
 *   l'écran) ; la date repoussée, les séances suivantes se créent toutes seules à la réouverture du projet, sans rien demander ;
 * - « Changer le rythme… » montre « déplacée du … au … » ; une séance préparée garde ses participants et ses notes à sa nouvelle date ;
 * - une invitation qui se répète, écrite à New York, pose ses heures et son fuseau dans les champs d'heure de la série.
 * Un seul bouton bleu par fenêtre.
 */
import { expect, test, type Page } from '@playwright/test';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { isoToday, launch, sandbox, shot } from './app';
import { ouvrirProjet, partie } from './helpers/espaces';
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
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
const icsDay = (iso: string) => iso.replace(/-/g, '');

async function setPlannedEnd(page: Page, projectId: string, date: string): Promise<void> {
  const p = await api<{ project: { rev: number } }>(page, 'projects.get', { id: projectId });
  await api(page, 'projects.update', { id: projectId, rev: p.project.rev, fields: { date_fin: date } });
}

test('série jusqu’à la fermeture du projet, rythme changé en gardant les saisies, heures d’une invitation reprises', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const today = isoToday();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Lot R3');
    await page.getByLabel('Votre nom').fill('Léa Martin');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte du site', methodKey: 'builtin.simple' });
    // Date de fin prévue du projet : dans vingt semaines (au-delà des trois mois d'avance).
    const end = plusDays(today, 140);
    await setPlannedEnd(page, project.id, end);

    await ouvrirProjet(page, 'Refonte du site');
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.getByRole('button', { name: '+ Réunion' }).click();
    const dialog = page.getByRole('dialog', { name: 'Planifier une réunion' });
    await dialog.locator('#meetings-title').fill('Point d’équipe');
    await dialog.locator('#meetings-date').fill(today);
    await dialog.locator('#meetings-schedule-start').fill('10:00');
    await dialog.locator('#meetings-schedule-end').fill('11:00');
    await dialog.locator('#meetings-repeat').selectOption('weekly');
    await dialog.getByLabel('Jusqu’à la fermeture du projet').check();
    await expect(dialog.locator('[data-repeat-preview]')).toContainText('Premières séances : 21');
    await expect(dialog.locator('[data-repeat-endless-hint]')).toContainText('Se répète jusqu’à la fermeture du projet. Les séances sont créées jusqu’à la date de fin prévue du projet');
    await expect(dialog.locator('.btn-primary')).toHaveCount(1);
    await shot(page, 'r3-jusqu-a-la-fermeture');
    await dialog.getByRole('button', { name: 'Planifier', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('.toast').filter({ hasText: 'pour commencer (jusqu’à la fermeture du projet)' })).toBeVisible();
    const line = page.locator('[data-meeting-series]');
    await expect(line).toContainText(/Séance 1 · chaque \S+, jusqu’à la fermeture du projet/);
    const list = await api<Array<{ item: { id: string }; series: { id: string } }>>(page, 'meetings.list', { projectId: project.id });
    const seriesId = list[0]!.series.id;
    const count = async () => (await api<{ sessions: unknown[] }>(page, 'meetings.series', { seriesId })).sessions.length;
    expect(await count()).toBe(21);

    // Date de fin repoussée de quatre semaines : à la réouverture du projet (sans passer par les réunions), les séances se créent.
    await setPlannedEnd(page, project.id, plusDays(end, 28));
    await partie(page, 'Ma journée');
    await ouvrirProjet(page, 'Refonte du site');
    await expect.poll(count, { timeout: 15_000 }).toBe(25);

    // Une séance à venir préparée (participant, notes) avant le changement de rythme.
    const third = (await api<{ sessions: Array<{ meetingId: string; date: string }> }>(page, 'meetings.series', { seriesId })).sessions[2]!.meetingId;
    await api(page, 'meetings.addParticipant', { meetingId: third, name: 'Alice Durand' });
    await api(page, 'meetings.updateNotes', { meetingId: third, generalNotes: 'Chiffres du lot 1' });

    await ongletProjet(page, 'Réunions', { exact: true });
    await line.getByRole('button', { name: 'Gérer la série…' }).click();
    const serie = page.getByRole('dialog', { name: /Série « Point d’équipe »/ });
    await expect(serie).toContainText('jusqu’à la fermeture du projet');
    await serie.locator('[data-series-rhythm-open]').click();
    await serie.locator('#meetings-series-rhythm').selectOption('weekly');
    await serie.locator('#meetings-series-rhythm-start').fill(plusDays(today, 9));
    await serie.locator('[data-series-rhythm-look]').click();
    const plan = serie.locator('[data-series-rhythm-plan]');
    await expect(plan).toContainText(/: déplacée du \S+ \S+ \S+ \d{4} au /);
    await expect(plan).toContainText('Les séances déplacées gardent tout ce qui y a été saisi');
    await expect(plan).toContainText('Les séances passées ne changent pas.');
    await expect(serie.locator('.btn-primary')).toHaveCount(1);
    await shot(page, 'r3-rythme-deplace');
    await serie.locator('[data-series-rhythm-confirm]').click();
    await expect(page.locator('.toast').filter({ hasText: 'Nouveau rythme enregistré' })).toBeVisible();
    const moved = await api<{ date: string; generalNotes: string; participants: Array<{ name: string }> }>(page, 'meetings.get', { meetingId: third });
    expect(moved.date).toBe(plusDays(today, 9));
    expect(moved.generalNotes).toBe('Chiffres du lot 1');
    expect(moved.participants.map((p) => p.name)).toEqual(['Alice Durand']);
    await serie.getByRole('button', { name: 'Fermer', exact: true }).last().click();

    // Invitation qui se répète, écrite à New York : heures et fuseau posés dans les champs d'heure.
    await page.getByRole('button', { name: '+ Réunion' }).click();
    const first = plusDays(today, 3);
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'METHOD:REQUEST',
      'BEGIN:VEVENT',
      'UID:serie-r3@partenaire.example.invalid',
      'SUMMARY:Comité transatlantique',
      `DTSTART;TZID=America/New_York:${icsDay(first)}T090000`,
      `DTEND;TZID=America/New_York:${icsDay(first)}T100000`,
      'RRULE:FREQ=WEEKLY;COUNT=4',
      'END:VEVENT',
      'END:VCALENDAR',
      '',
    ].join('\r\n');
    await dialog.locator('[data-invitation-file]').setInputFiles({ name: 'comite.ics', mimeType: 'text/calendar', buffer: Buffer.from(ics) });
    await expect(dialog.locator('[data-invitation-summary]')).toContainText('heures reprises dans « Heure de début » et « Heure de fin » (fuseau America/New_York)');
    await expect(dialog.locator('#meetings-schedule-start')).toHaveValue('09:00');
    await expect(dialog.locator('#meetings-schedule-end')).toHaveValue('10:00');
    await expect(dialog.locator('[data-hours-zone]')).toContainText('America/New_York');
    await expect(dialog.locator('.btn-primary')).toHaveCount(1);
    await shot(page, 'r3-invitation-heures');
    await dialog.getByRole('button', { name: 'Planifier', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    const comite = (await api<Array<{ item: { title: string }; series: { id: string } | null }>>(page, 'meetings.list', { projectId: project.id })).find((m) => m.item.title === 'Comité transatlantique')!;
    const cs = await api<{ hours: unknown; sessions: Array<{ hours: unknown }> }>(page, 'meetings.series', { seriesId: comite.series!.id });
    expect(cs.hours).toEqual({ start: '09:00', end: '10:00', timeZone: 'America/New_York' });
    expect(cs.sessions.every((x) => JSON.stringify(x.hours) === JSON.stringify(cs.hours))).toBe(true);
  } finally {
    await app.close();
  }
});
