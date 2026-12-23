/**
 * Mandat D-288, tranche heures (L2bis-A4) — parcours sur l'application construite. Le poste est réglé sur Europe/Paris par le
 * fuseau du processus (réglage du système simulé ; le produit ne lit aucune variable d'essai) :
 * - Claire planifie le COPIL ; une fin avant le début est refusée à l'écran, en le disant (panne : donnée refusée), puis
 *   14 h 00 – 15 h 30 ; la liste des réunions et « Avant la séance » disent l'heure ;
 * - l'agenda exporté (fichier ICS) reprend l'heure et le fuseau ; Claire déplace la réunion dans « Avant la séance »
 *   (16 h 00 – 17 h 00) : le fichier relu garde le même UID, SEQUENCE 1, un seul événement ;
 * - retour à la journée entière (heures effacées) : SEQUENCE 2, DTSTART en date.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { parseIcs, unfoldIcs } from '../../src/core/connectors/ics';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

async function createSpace(page: Page, name: string, dir: string): Promise<void> {
  await page.getByLabel('Nom de l’Espace de travail').fill(name);
  await page.getByLabel('Dossier de l’Espace de travail').fill(dir);
  await page.getByLabel('Votre nom').fill('Claire');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(name);
  if (await page.getByRole('button', { name: 'Choisir « Complet »' }).isVisible()) await page.getByRole('button', { name: 'Choisir « Complet »' }).click();
}

test('heures de réunion : fin avant le début refusée ; heure dans la liste et Avant la séance ; agenda ICS relu, même UID, SEQUENCE 0, 1, 2', async () => {
  const zoneBefore = process.env.TZ;
  const zonePoste = Intl.DateTimeFormat().resolvedOptions().timeZone;
  process.env.TZ = 'Europe/Paris';
  const s = sandbox();
  const wsDir = join(s.workspaces, 'Espace de Claire');
  const { app, page } = await launch(s);
  try {
    await createSpace(page, 'Espace de Claire', wsDir);
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Partenariat', methodKey: 'builtin.simple' });
    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'Partenariat');
    await ongletProjet(page, 'Réunions', { exact: true });

    await page.getByRole('button', { name: 'Planifier une réunion' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Objet').fill('COPIL du partenaire');
    await dialog.getByLabel('Date de la réunion').fill('2026-12-15');
    // Panne : fin avant le début, refusée à l'écran, dite ; rien n'est envoyé.
    await dialog.getByLabel('Heure de début').fill('15:00');
    await dialog.getByLabel('Heure de fin').fill('14:00');
    await expect(dialog.getByRole('alert')).toHaveText('L’heure de fin doit être après l’heure de début.');
    await expect(dialog.getByRole('button', { name: 'Planifier' })).toBeDisabled();
    await dialog.getByLabel('Heure de début').fill('14:00');
    await dialog.getByLabel('Heure de fin').fill('15:30');
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    await shot(page, 'heures-01-planifier');
    await dialog.getByRole('button', { name: 'Planifier' }).click();
    await expect(dialog).toBeHidden();

    const meetings = await api<{ item: { id: string; ref: string; title: string }; hours: unknown }[]>(page, 'meetings.list', { projectId: project.id });
    const copil = meetings.find((m) => m.item.title === 'COPIL du partenaire')!;
    expect(copil.hours).toEqual({ start: '14:00', end: '15:30', timeZone: 'Europe/Paris' });
    await expect(page.locator(`.meetings-row[data-item-ref="${copil.item.ref}"]`)).toContainText('15/12/2026, 14 h 00 – 15 h 30');
    const m = page.locator(`.meetings-meeting[data-meeting-ref="${copil.item.ref}"]`);
    const before = m.locator('[data-before-session]');
    await expect(before.locator('[data-hours-line]')).toHaveText('14 h 00 – 15 h 30');

    // Agenda exporté (fichier ICS) : heure et fuseau.
    const file = join(s.root, 'echange', 'agenda.ics');
    mkdirSync(join(s.root, 'echange'), { recursive: true });
    const conn = await api<{ id: string }>(page, 'connectors.create', { projectId: project.id, kind: 'calendar', label: 'Agenda', filePath: file, calendar: { calendarName: 'Partenariat', include: { actions: false, milestones: false, meetings: true } } });
    const exportNow = async () => {
      const a = await api<{ fingerprint: string; problems: string[] }>(page, 'connectors.analyse', { id: conn.id });
      expect(a.problems).toEqual([]);
      await api(page, 'connectors.apply', { id: conn.id, fingerprint: a.fingerprint });
      const text = readFileSync(file, 'utf8');
      return { lines: unfoldIcs(text), events: parseIcs(text).events };
    };
    const uid = `${copil.item.id}@project-os`;
    let read = await exportNow();
    expect(read.lines).toEqual(expect.arrayContaining([`UID:${uid}`, 'SEQUENCE:0', 'DTSTART;TZID=Europe/Paris:20261215T140000', 'DTEND;TZID=Europe/Paris:20261215T153000', 'TZID:Europe/Paris']));

    // Claire déplace la réunion dans « Avant la séance » : refus d'abord, puis 16 h 00 – 17 h 00.
    await before.getByRole('button', { name: 'Modifier l’horaire' }).click();
    const form = before.locator('[data-before-hours-form]');
    await form.getByLabel('Heure de fin').fill('13:00');
    await expect(form.getByRole('alert')).toHaveText('L’heure de fin doit être après l’heure de début.');
    await expect(form.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
    await form.getByLabel('Heure de début').fill('16:00');
    await form.getByLabel('Heure de fin').fill('17:00');
    await form.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(before.locator('[data-hours-line]')).toHaveText('16 h 00 – 17 h 00');
    await shot(page, 'heures-02-avant-la-seance');
    read = await exportNow();
    expect(read.events).toHaveLength(1);
    expect(read.events[0]).toMatchObject({ uid, sequence: 1, date: '2026-12-15', time: '16:00', endTime: '17:00', timeZone: 'Europe/Paris' });

    // Retour à la journée entière : heures effacées.
    await before.getByRole('button', { name: 'Modifier l’horaire' }).click();
    await form.getByLabel('Heure de début').fill('');
    await form.getByLabel('Heure de fin').fill('');
    await form.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(before.locator('[data-hours-line]')).toHaveText('Journée entière : aucune heure de début ni de fin.');
    read = await exportNow();
    expect(read.events).toEqual([expect.objectContaining({ uid, sequence: 2, time: null })]);
    expect(read.lines).toContain('DTSTART;VALUE=DATE:20261215');
  } finally {
    await app.close();
    // Fuseau du processus remis par son nom plutôt que par `delete` (relu à coup sûr par Node) : un parcours suivant qui
    // pose des dates à l'heure locale ne doit pas hériter de Paris (soupçon, mandat-s06-versions, recette Windows du 18/12).
    process.env.TZ = zoneBefore ?? zonePoste;
  }
});
