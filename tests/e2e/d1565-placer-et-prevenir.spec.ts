/**
 * D-1565, D-1566 sur l'application assemblée : « Placer mes tâches » pose le plan autour d'une réunion et de la pause, se défait d'un geste ; le rappel à
 * l'heure est éteint au départ, puis prévient à l'écran et sur le poste, sans titre.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { launch, sandbox } from './app';
import { partie } from './helpers/espaces';
import { creerMesProjets } from './helpers/guide-exemple';
import { appelPont } from './helpers/pont';

const CAPTURES = process.env.D1565_CAPTURES;
/** Un mardi travaillé, loin de tout jour férié. */
const JOUR = '2027-03-09';

test('placer ses tâches, puis être prévenu à l’heure', async () => {
  test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'PROJECT_OS_FAKE_NOTIFICATION est ignorée par l’application installée');
  test.setTimeout(180_000);
  const s = sandbox();
  const file = join(s.root, 'notifications.jsonl');
  const notifiees = () => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter((l) => /tâches? prévues? maintenant/.test(l)).map((l) => (JSON.parse(l) as { body: string }).body) : []);
  const { app, page } = await launch(s, { env: { PROJECT_OS_FAKE_NOTIFICATION: file } });
  const capture = async (nom: string) => {
    if (CAPTURES) await page.screenshot({ path: `${CAPTURES}/${nom}.png` });
  };
  try {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1440, 1000));
    await creerMesProjets(page);
    const moi = (await appelPont<{ name: string }>(page, 'profile.get', undefined)).name;
    const projet = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Nouveau site', code: 'SITE', methodKey: 'builtin.simple', fields: {} });
    const zone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
    const { meeting } = await appelPont<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: projet.id, title: 'Comité de suivi', date: JOUR, hours: { start: '10:30', end: '11:30', timeZone: zone } });
    await appelPont(page, 'meetings.addParticipant', { meetingId: meeting.id, name: moi });
    const ajouter = (title: string, minutes: number | null) => appelPont(page, 'myday.addTask', { title, dueOn: null, high: false, minutes, day: JOUR });
    await ajouter('Relire le contrat', 60);
    await ajouter('Répondre à Nadia', null);
    await ajouter('Écrire le bilan', 180);
    await ajouter('Trier les archives', 240);
    const heures = async () => {
      const d = await appelPont<{ entries: { id: string; start: string | null; minutes: number | null }[]; tasks: { id: string; title: string }[] }>(page, 'myday.get', undefined);
      return d.entries.map((e) => [d.tasks.find((t) => t.id === e.id)!.title, e.start, e.minutes]);
    };

    await page.clock.install({ time: new Date(`${JOUR}T09:52:00`) });
    await page.reload();
    await partie(page, 'Ma journée');
    const plan = page.getByTestId('day-plan');
    // La liste, affichage de départ, ne change pas.
    await expect(plan.getByText('Relire le contrat')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Placer mes tâches' })).toHaveCount(0);
    await plan.getByRole('button', { name: 'Heures', exact: true }).click();
    await expect(page.locator('[data-hours-line]', { hasText: 'Comité de suivi' })).toHaveAttribute('data-from', '10 h 30');
    const placer = page.getByRole('button', { name: 'Placer mes tâches' });
    await placer.scrollIntoViewIfNeeded();
    await capture('d1565-avant');
    await placer.press('Enter');
    const attendu = [['Relire le contrat', '13:00', 60], ['Répondre à Nadia', '10:00', null], ['Écrire le bilan', '14:00', 180], ['Trier les archives', null, 240]];
    await expect.poll(heures).toEqual(attendu);
    const annonce = page.locator('.toast', { hasText: '3 tâches placées dans votre journée. 1 tâche ne tient pas et reste sans heure.' });
    await expect(annonce).toBeVisible();
    // Le clavier suit la première tâche placée.
    await expect(page.getByTestId('day-hours').getByRole('button', { name: 'Relire le contrat', exact: true })).toBeFocused();
    await capture('d1565-apres');
    // Ce qui reste ne tient pas : c'est dit, et rien ne change.
    await placer.click();
    await expect(page.locator('.toast', { hasText: 'Plus assez de temps libre aujourd’hui' })).toContainText('17 h 00');
    await expect.poll(heures).toEqual(attendu);
    await annonce.getByRole('button', { name: 'Annuler' }).click();
    await expect.poll(async () => (await heures()).map((h) => h[1])).toEqual([null, null, null, null]);
    await placer.click();
    await expect.poll(heures).toEqual(attendu);

    // Éteint au départ : 10 h passe sans un mot.
    await page.clock.runFor(10 * 60_000);
    await expect(page.getByText('C’est l’heure')).toHaveCount(0);
    expect(notifiees()).toEqual([]);
    // Allumé depuis « Vos heures » ; l'heure déjà passée ne sonne pas.
    await page.getByTestId('day-hours').getByRole('button', { name: '09 h 00 – 17 h 00' }).click();
    const journee = page.getByRole('dialog', { name: 'Votre journée' });
    await journee.getByLabel('Fin de votre journée').fill('17:30');
    await journee.getByRole('button', { name: 'Régler les rappels' }).click();
    // Ce qui venait d'être changé est enregistré.
    await expect(page.getByTestId('day-hours').getByRole('button', { name: '09 h 00 – 17 h 30' })).toBeVisible();
    const reglage = page.getByTestId('reminders-settings').getByLabel('Me prévenir à l’heure des tâches de mon plan du jour');
    await expect(reglage).not.toBeChecked();
    await reglage.click();
    await expect(reglage).toBeChecked();
    await capture('d1566-reglage');
    await page.keyboard.press('Escape');
    await page.clock.runFor(60_000);
    await expect(page.getByText('C’est l’heure')).toHaveCount(0);
    // 13 h : une fois à l'écran, une fois sur le poste, sans titre.
    await page.clock.pauseAt(new Date(`${JOUR}T12:59:30`));
    const message = page.locator('.toast', { hasText: 'C’est l’heure' });
    // Le message reste dix secondes : avancer par petits pas pour le voir.
    for (let pas = 0; pas < 10 && !(await message.isVisible()); pas++) await page.clock.runFor(5_000);
    await expect(message).toContainText(/«\sRelire le contrat\s», prévue à 13\sh\s00\./);
    await expect.poll(notifiees).toEqual(['1 tâche prévue maintenant']);
    await capture('d1566-message');
    await page.clock.runFor(5 * 60_000);
    expect(notifiees()).toHaveLength(1);
  } finally {
    await app.close();
  }
});
