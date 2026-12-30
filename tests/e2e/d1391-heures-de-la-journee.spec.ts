/** D-1391 — une journée en heures : l'heure écrite dans la phrase, la grille à la souris et au clavier, un chevauchement, « Annuler », le lendemain. */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { launch, optionsCreation, sandbox } from './app';
import { partie } from './helpers/espaces';
import { appelPont } from './helpers/pont';

const jour = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const MOI = 'Camille Martin';
/** Une heure de la grille, en pixels, se lit sur la grille elle-même : 8 h à 18 h au départ. */
const DEBUT = 8;
const FIN = 18;

test('l’heure se dit, se pose et se déplace', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1440, 1000));
  await optionsCreation(page);
  await page.getByLabel('Nom de l’espace').fill('Mon espace');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Mon espace'));
  await page.getByLabel('Votre nom').fill(MOI);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Mon espace');
  const later = page.getByRole('button', { name: 'Plus tard' });
  if (await later.count()) await later.first().click();
  await appelPont(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  const project = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Nouveau site', code: 'SITE', methodKey: 'exemple.simple_pilotage', fields: {} });
  const zone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  const { meeting } = await appelPont<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité de suivi', date: jour(0), hours: { start: '14:30', end: '16:00', timeZone: zone } });
  await appelPont(page, 'meetings.addParticipant', { meetingId: meeting.id, name: MOI });
  await partie(page, 'Ma journée');
  if (await later.count()) await later.first().click();

  type Jour = { entries: { id: string; day: string; start: string | null; minutes: number | null; item?: { title: string } }[]; tasks: { id: string; title: string; dueOn: string | null; start: string | null; minutes: number | null }[] };
  const lire = () => appelPont<Jour>(page, 'myday.get', undefined);
  /** « jour, heure, durée » d'une ligne du plan. */
  const place = async (titre: string) => {
    const d = await lire();
    const id = d.tasks.find((t) => t.title === titre)?.id;
    const e = d.entries.find((x) => x.id === id || x.item?.title === titre);
    return e ? [e.day, e.start, e.minutes] : null;
  };

  // L'heure se dit dans la phrase ; ce qui est compris se lit, et se retire d'un clic.
  const plan = page.getByTestId('day-plan');
  const quick = plan.getByLabel('Ajouter une tâche');
  await quick.fill('Appeler Nadia demain à 14 h');
  await expect(plan.locator('[data-part="time"]')).toContainText('Heure : 14 h 00');
  await quick.press('Enter');
  await expect(quick).toHaveValue('');
  expect((await lire()).tasks).toMatchObject([{ title: 'Appeler Nadia', dueOn: jour(1), start: '14:00' }]);
  await quick.fill('Relire la note de 13 h à 14 h');
  await expect(plan.locator('[data-part="time"]')).toContainText('aujourd’hui, de 13 h 00 à 14 h 00');
  await plan.locator('[data-part="time"]').click();
  await expect(plan.locator('[data-part]')).toHaveCount(0);
  await quick.fill('Relire le ticket 14');
  await expect(plan.locator('[data-part]')).toHaveCount(0);
  await quick.fill('Relire le contrat aujourd’hui de 13 h à 14 h #site');
  await quick.press('Enter');
  await expect(quick).toHaveValue('');
  await expect.poll(() => place('Relire le contrat')).toEqual([jour(0), '13:00', 60]);
  await quick.fill('Préparer la démonstration 1h30');
  await quick.press('Enter');
  await expect(plan.locator('[data-day-line]', { hasText: 'Relire le contrat' })).toContainText('13 h 00 – 14 h 00');

  // La liste reste le départ ; les heures sont au choix, et la réunion y est déjà.
  await expect(plan.getByRole('button', { name: 'Liste', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await plan.getByRole('button', { name: 'Heures', exact: true }).click();
  const grille = page.getByTestId('day-hours');
  const ligne = (titre: string) => grille.locator('[data-hours-line]', { hasText: titre });
  await expect(ligne('Comité de suivi')).toHaveAttribute('data-from', '14 h 30');
  await expect(ligne('Relire le contrat')).toHaveAttribute('data-from', '13 h 00');
  await expect(grille.locator('.day-hours-loose')).toContainText('Préparer la démonstration');
  await expect(grille.getByRole('button', { name: '09 h 00 – 17 h 00' })).toBeVisible();

  const heure = async (h: number) => {
    const b = (await grille.locator('.hours-body').boundingBox())!;
    return { x: b.x + b.width / 2, y: b.y + ((h - DEBUT) / (FIN - DEBUT)) * b.height };
  };
  /** Prend une ligne à `dy` pixels de son haut (négatif : de son bas), et la lâche à une heure de la grille. */
  const glisser = async (titre: string, vers: { x: number; y: number }, dy = 8, lacher = true) => {
    const b = (await ligne(titre).boundingBox())!;
    await page.mouse.move(b.x + b.width * 0.6, dy < 0 ? b.y + b.height + dy : b.y + dy);
    await page.mouse.down();
    await page.mouse.move(vers.x, vers.y - 20, { steps: 4 });
    await page.mouse.move(vers.x, vers.y, { steps: 4 });
    if (lacher) await page.mouse.up();
  };
  await grille.locator('.hours-body').scrollIntoViewIfNeeded();
  await grille.evaluate((el) => el.scrollIntoView({ block: 'start' }));

  // À la souris : poser, allonger, et tout défaire.
  await glisser('Préparer la démonstration', await heure(10.05));
  await expect.poll(() => place('Préparer la démonstration')).toEqual([jour(0), '10:00', 90]);
  await glisser('Préparer la démonstration', await heure(12.5), -3);
  await expect.poll(() => place('Préparer la démonstration')).toEqual([jour(0), '10:00', 150]);
  // Échap repose la ligne ; une réunion ne se prend pas.
  await glisser('Préparer la démonstration', await heure(9), 8, false);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await glisser('Comité de suivi', await heure(9));
  await expect(ligne('Comité de suivi')).toHaveAttribute('data-from', '14 h 30');
  await expect.poll(() => place('Préparer la démonstration')).toEqual([jour(0), '10:00', 150]);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect.poll(() => place('Préparer la démonstration')).toEqual([jour(0), '10:00', 90]);
  await page.keyboard.press('Control+z');
  await expect.poll(() => place('Préparer la démonstration')).toEqual([jour(0), null, 90]);

  // Au clavier : l'élément de projet descend sur la réunion, le chevauchement s'écrit, le titre garde la touche.
  const titre = ligne('Relire le contrat').getByRole('button', { name: 'Relire le contrat', exact: true });
  await titre.focus();
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Shift+ArrowDown');
  await expect(titre).toBeFocused();
  await expect.poll(() => place('Relire le contrat')).toEqual([jour(0), '14:30', 75]);
  await expect(grille.getByRole('status')).toContainText(/«\sRelire le contrat\s» .*se chevauchent à 14 h 30\./);
  // Une seule annulation pour toute la suite de flèches.
  await page.locator('.toast', { hasText: 'Relire le contrat' }).getByRole('button', { name: 'Annuler' }).click();
  await expect.poll(() => place('Relire le contrat')).toEqual([jour(0), '13:00', 60]);
  await expect(grille.getByRole('status')).toHaveText('');

  // Par la fenêtre, sans souris du début à la fin.
  await ligne('Préparer la démonstration').getByRole('button', { name: /^Actions pour/ }).press('Enter');
  await page.getByRole('menuitem', { name: 'Choisir l’heure…' }).press('Enter');
  const fenetre = page.getByRole('dialog', { name: 'Quelle heure ?' });
  await fenetre.locator('#hour-dialog-start').fill('09:20');
  await fenetre.getByLabel('Durée prévue').fill('40 min');
  await fenetre.getByLabel('Durée prévue').press('Enter');
  await expect.poll(() => place('Préparer la démonstration')).toEqual([jour(0), '09:20', 40]);
  await expect(ligne('Préparer la démonstration').getByRole('button', { name: 'Préparer la démonstration', exact: true })).toBeFocused();

  // Reportée au lendemain, la tâche garde son heure ; l'affichage choisi et les heures de travail restent après une relance.
  await ligne('Préparer la démonstration').getByRole('button', { name: /^Actions pour/ }).click();
  await page.getByRole('menuitem', { name: 'Faire demain' }).click();
  await expect.poll(() => place('Préparer la démonstration')).toEqual([jour(1), '09:20', 40]);
  await grille.getByRole('button', { name: '09 h 00 – 17 h 00' }).click();
  await page.getByLabel('Début de votre journée').fill('08:30');
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(grille.getByRole('button', { name: '08 h 30 – 17 h 00' })).toBeVisible();
  await app.close();
  ({ app, page } = await launch(s));
  await partie(page, 'Ma journée');
  await expect(page.getByTestId('day-hours').getByRole('button', { name: '08 h 30 – 17 h 00' })).toBeVisible();
  await expect(page.getByTestId('day-hours').locator('[data-hours-line]', { hasText: 'Relire le contrat' })).toHaveAttribute('data-from', '13 h 00');
  await page.getByTestId('day-plan').getByRole('button', { name: 'Liste', exact: true }).click();
  await expect(page.getByTestId('day-plan').locator('[data-day-line]', { hasText: 'Relire le contrat' })).toContainText('13 h 00 – 14 h 00');
  await app.close();
});
