/** D-562, D-563, D-564 — « Ma journée » : ajout en une phrase, plan du jour, cocher, reporter ; minuteur ; répétition fine depuis la fiche. */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { launch, optionsCreation, sandbox } from './app';
import { partie } from './helpers/espaces';
import { appelPont } from './helpers/pont';

const day = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const ME = 'Camille Martin';

test('une journée de travail, de l’ajout au temps passé', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s, { ...(process.env.CAP_OUT ? { args: ['--force-device-scale-factor=2'] } : {}) } as never);
  const shot = async (name: string) => {
    if (!process.env.CAP_OUT) return;
    await page.screenshot({ path: `${process.env.CAP_OUT}/${name}.png`, animations: 'disabled' });
  };
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1440, 900));
  await optionsCreation(page);
  await page.getByLabel('Nom de l’espace').fill('Mon espace');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Mon espace'));
  await page.getByLabel('Votre nom').fill(ME);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Mon espace');
  const later = page.getByRole('button', { name: 'Plus tard' });
  if (await later.count()) await later.first().click();
  await appelPont(page, 'people.add', { name: 'Nadia Benali' });
  await appelPont(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  const project = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Nouveau site', code: 'SITE', methodKey: 'exemple.simple_pilotage', fields: {} });
  const create = (title: string, due: number) => appelPont<{ id: string; ref: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title, fields: { responsable: ME, echeance: day(due) } });
  const first = await create('Rédiger le cahier des charges', -9);
  await create('Relire les textes', -3);
  await create('Répondre au comité', 0);
  await partie(page, 'Ma journée');
  if (await later.count()) await later.first().click();

  // Ajouter : ce qui est compris se voit, puis Entrée.
  const plan = page.getByTestId('day-plan');
  const quick = plan.getByLabel('Ajouter une tâche');
  await quick.fill('Préparer la démonstration demain #site !haute 1h30');
  await expect(plan.locator('[data-part]')).toHaveCount(4);
  await shot('ajout-rapide');
  await quick.press('Enter');
  await expect(page.getByText(/ajouté dans «\sNouveau site\s»/)).toBeVisible();
  const made = await appelPont<{ title: string; fields: Record<string, unknown> }[]>(page, 'items.list', { projectId: project.id });
  expect(made.find((i) => i.title === 'Préparer la démonstration')?.fields).toMatchObject({ responsable: ME, echeance: day(1), priorite: 'haute' });
  await expect(quick).toHaveValue('');

  // Une tournure courante : le jour est écrit en toutes lettres, et ce qui est enregistré dit la même chose.
  const inWords = new Date(`${day(1)}T00:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  await quick.fill('Point client demain matin');
  await expect(plan.locator('[data-part]')).toHaveCount(1);
  await expect(plan.locator('[data-part="date"]')).toContainText(`Échéance : ${inWords}`);
  await expect(plan.locator('[data-part="date"]')).toHaveAccessibleName(`Échéance : ${inWords}. Ne pas comprendre « demain matin » ainsi`);
  await shot('phrase-rapide');
  await quick.press('Enter');
  await expect(quick).toHaveValue('');
  const mine = async () => (await appelPont<{ tasks: { title: string; dueOn: string | null }[] }>(page, 'myday.get', undefined)).tasks.map((t) => [t.title, t.dueOn]);
  expect(await mine()).toEqual([['Point client', day(1)]]);
  await plan.getByText('Plus tard (1)').click();
  await expect(plan.locator('.day-plan-fold [data-day-line="own"]')).toContainText('Point client');
  await expect(plan.locator('.day-plan-fold [data-day-line="own"]')).toContainText('échéance');
  await shot('phrase-rapide-enregistree');
  await quick.fill('Livrer le rapport à la fin du mois');
  await expect(plan.locator('[data-part="date"]')).toHaveCount(1);
  // Un doute ne devine rien ; un refus rend les mots au titre, et aucun n'est relu autrement.
  await quick.fill('Formation lundi et mardi');
  await expect(plan.locator('[data-part]')).toHaveCount(0);
  await quick.fill('Point fournisseur après-demain matin');
  await plan.locator('[data-part="date"]').click();
  await expect(plan.locator('[data-part]')).toHaveCount(0);
  await expect(quick).toBeFocused();
  await quick.press('Enter');
  await expect(quick).toHaveValue('');
  expect(await mine()).toContainEqual(['Point fournisseur après-demain matin', null]);
  for (const title of ['Point client', 'Point fournisseur']) {
    const line = plan.locator('[data-day-line="own"]', { hasText: title });
    await line.getByRole('button', { name: /^Actions pour/ }).click();
    await page.getByRole('menuitem', { name: 'Supprimer', exact: true }).click();
    await expect(line).toHaveCount(0);
  }

  // Une tâche personnelle, dont un mot mal compris revient dans le titre.
  await quick.fill('Lire le point de mardi 20 min');
  await expect(plan.locator('[data-part]')).toHaveCount(1);
  await quick.fill('Appeler Paul lundi 20 min');
  await plan.locator('[data-part="date"]').click();
  await expect(plan.locator('[data-part]')).toHaveCount(1);
  await quick.press('Enter');
  const own = plan.locator('[data-day-line="own"]');
  await expect(own).toContainText('Appeler Paul lundi');
  await expect(plan.getByTestId('day-plan-total')).toHaveText('20 min à faire');

  // Un retard entre dans le plan : il n'est plus listé deux fois.
  const today = page.locator('[data-cockpit="my-work-today"]');
  const late = today.locator(`[data-item-ref="${first.ref}"]`);
  await late.getByRole('button', { name: /^Actions pour/ }).click();
  await page.getByRole('menuitem', { name: 'Mettre dans mon plan du jour' }).click();
  const planned = plan.locator(`[data-day-line="${first.ref}"]`);
  await expect(planned).toBeVisible();
  await expect(late).toHaveCount(0);
  await planned.getByLabel(/^Durée prévue/).fill('2h');
  await planned.getByLabel(/^Durée prévue/).press('Enter');
  await expect(plan.getByTestId('day-plan-total')).toHaveText('2 h 20 à faire');
  await planned.getByRole('button', { name: /^Actions pour/ }).click();
  await page.getByRole('menuitem', { name: 'Monter' }).click();
  await expect(plan.locator('.day-line').first()).toHaveAttribute('data-day-line', first.ref);
  await shot('ma-journee');

  // Minuteur : il se voit partout, et son temps s'enregistre sur l'élément.
  await planned.getByRole('button', { name: /^Actions pour/ }).click();
  await page.getByRole('menuitem', { name: 'Démarrer le minuteur' }).click();
  const banner = page.getByTestId('timer-banner');
  await expect(banner).toContainText('Rédiger le cahier des charges');
  await banner.getByRole('button', { name: /Rédiger le cahier/ }).click();
  const time = page.getByTestId('item-time');
  await expect(time).toContainText('Le minuteur tourne');
  await page.keyboard.press('Escape');
  await banner.getByRole('button', { name: 'Arrêter', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Enregistrer le temps du minuteur' });
  await dialog.getByLabel('Durée').fill('3 h 30');
  await expect(dialog.getByTestId('time-result')).toHaveText('Compté 0,5 j.');
  await shot('minuteur');
  await dialog.getByRole('button', { name: 'Enregistrer le temps' }).click();
  await expect(banner).toHaveCount(0);

  // Dans la fiche : le temps est là, on en ajoute ; la tâche se répète le 2e mardi du mois.
  await partie(page, 'Ma journée');
  await planned.locator('.day-line-name').click();
  await expect(time).toContainText('Passé 0,5 j');
  await time.getByRole('button', { name: 'Ajouter un temps' }).click();
  const add = page.getByRole('dialog', { name: 'Ajouter un temps passé' });
  await add.getByLabel('Durée').fill('1h45');
  await expect(add.getByTestId('time-result')).toHaveText('Compté 0,25 j, en plus des 0,5 j déjà saisis ce jour-là.');
  await add.getByRole('button', { name: 'Enregistrer le temps' }).click();
  await expect(time).toContainText('Passé 0,75 j');
  await time.scrollIntoViewIfNeeded();
  await shot('fiche-temps');
  await page.keyboard.press('Escape');

  // Cocher et reporter sans ouvrir de fiche.
  await partie(page, 'Ma journée');
  await own.getByRole('checkbox').click();
  await expect(own).toHaveClass(/is-done/);
  const two = today.locator('.cockpit-entry', { hasText: 'Relire les textes' });
  await two.getByRole('button', { name: /^Actions pour/ }).click();
  await page.getByRole('menuitem', { name: /^Reporter l’échéance (à demain|au prochain jour de travail)$/ }).click();
  await expect(today.locator('.my-work-later-list')).toContainText('Relire les textes');
  await today.locator('.cockpit-entry', { hasText: 'Répondre au comité' }).getByRole('checkbox').click();
  await expect(today.locator('.cockpit-entry', { hasText: 'Répondre au comité' })).toHaveCount(0);
  const after = await appelPont<{ title: string; state: string }[]>(page, 'items.list', { projectId: project.id });
  expect(after.find((i) => i.title === 'Répondre au comité')?.state).toBe('terminee');
  await shot('fin-de-journee');
  await app.close();
});
