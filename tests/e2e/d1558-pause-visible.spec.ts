/**
 * D-1558 (UC-16, UC-21) dans l'application construite : l'interruption d'une tâche se voit dans la frise, le calendrier, le plan de l'équipe, le calendrier et
 * le planning de tous les projets, et dans les deux PDF. Semaines courantes, sans dépendre du jour : la tâche part du lundi de cette semaine.
 */
import { expect, test, type Locator } from '@playwright/test';
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { addDays, dayNumber, formatDateFr, fromDayNumber, toIsoDate } from '../../src/core/domain/dates';
import { launch, sandbox } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

test('une tâche interrompue se voit sur tous les écrans qui dessinent sa barre, et à l’impression', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  const vue = async (nom: string) => {
    const dir = process.env.CAPTURES;
    if (!dir) return;
    mkdirSync(dir, { recursive: true });
    const file = join(s.workspaces, `${nom}.png`);
    await page.screenshot({ path: file });
    copyFileSync(file, join(dir, `${nom}.png`));
  };
  await page.getByLabel('Nom de l’Espace de travail').fill('Arrêts');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Arrets'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Arrêts');

  // Lundi → vendredi ; arrêt le mardi. Une seule semaine : le mois affiché la montre toujours entière.
  const today = toIsoDate(new Date());
  const monday = fromDayNumber(Math.floor((dayNumber(today) + 3) / 7) * 7 - 3);
  const jour = (n: number) => addDays(monday, n);
  const pause = { from: jour(1), to: jour(1) };
  const dit = `interrompue le ${formatDateFr(pause.from)}`;
  const projet = async (name: string, code: string) => (await appelPont<{ id: string }>(page, 'projects.create', { name, code, methodKey: 'builtin.simple' })).id;
  const tache = async (projectId: string, title: string) => {
    const { id } = await appelPont<{ id: string }>(page, 'items.create', { projectId, typeKey: 'action', title, fields: { debut: jour(0), echeance: jour(4), responsable: 'Camille' } });
    await appelPont(page, 'items.setScheduling', { id, pauses: [pause] });
    return id;
  };
  const projectId = await projet('Refonte intranet', 'REF');
  const id = await tache(projectId, 'Rédiger le cahier');
  await tache(await projet('Autre chantier', 'AUT'), 'Poser les prises');

  /** Le trou est le 2e des cinq jours de la barre. */
  const troué = async (barre: Locator) => {
    await barre.scrollIntoViewIfNeeded();
    const b = (await barre.boundingBox())!;
    const h = (await barre.locator('.bar-pause').boundingBox())!;
    expect(Math.abs((h.x - b.x) / b.width - 1 / 5)).toBeLessThan(0.02);
    expect(Math.abs(h.width / b.width - 1 / 5)).toBeLessThan(0.02);
  };
  /** Calendrier : un jour en pointillé, les autres pleins ; le titre est après l'arrêt. */
  const calendrier = async () => {
    const ligne = (n: number) => page.locator(`td[data-date="${jour(n)}"] [data-span-of="${id}"] .calendar-tail`);
    for (const n of [0, 1, 2, 3]) await expect(ligne(n)).toHaveClass(n === 1 ? /is-paused/ : /^(?!.*is-paused)/);
    // La barre est vraiment vidée : sa couleur de fond a disparu.
    await expect(ligne(1)).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(ligne(0)).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(ligne(2)).toContainText('Rédiger le cahier');
    await expect(ligne(0)).not.toContainText('Rédiger le cahier');
    await expect(page.locator(`td[data-date="${jour(4)}"] li[data-item-id="${id}"] .calendar-chip`)).toContainText(dit);
  };

  await ouvrirProjet(page, 'Refonte intranet');
  await ongletProjet(page, 'Planning', { exact: true });
  await test.step('frise', async () => {
    const barre = page.locator('.timeline-bar', { has: page.locator('.bar-pause') });
    await expect(barre).toHaveAccessibleName(new RegExp(dit));
    await troué(barre);
    await lisibleClairEtSombre(page, 'frise, tâche interrompue');
    await vue('1-frise');
  });
  await test.step('plan de l’équipe, autres projets compris', async () => {
    await page.getByRole('radio', { name: 'Équipe' }).check();
    await page.getByLabel(/autres projets/i).check();
    const barres = page.locator('.team-bar', { has: page.locator('.bar-pause') });
    await expect(barres).toHaveCount(2);
    for (const b of await barres.all()) await troué(b);
    const titre = (await page.locator('button.team-bar .team-bar-title').boundingBox())!;
    const trou = (await page.locator('button.team-bar .bar-pause').boundingBox())!;
    expect(titre.x).toBeGreaterThan(trou.x + trou.width + 4);
    await expect(page.locator('button.team-bar')).toHaveAccessibleName(new RegExp(dit));
    // Deux tâches ensemble, sauf pendant l'arrêt.
    const jours = page.locator('section[data-person="Camille"] .team-day');
    await expect(jours.nth(0).or(jours.nth(2)).locator('b').first()).toHaveText('2');
    await expect(jours.nth(1).locator('b')).toHaveCount(0);
    await lisibleClairEtSombre(page, 'plan de l’équipe, tâche interrompue');
    await vue('2-equipe');
  });
  await test.step('calendrier du projet : mois, semaine, liste', async () => {
    await ongletProjet(page, 'Calendrier', { exact: true });
    await calendrier();
    await lisibleClairEtSombre(page, 'calendrier, tâche interrompue');
    await vue('3-calendrier');
    await page.getByRole('button', { name: 'Semaine', exact: true }).click();
    await expect(page.locator('.calendar-tail.is-paused')).toHaveCount(1);
    await vue('4-semaine');
    await page.getByRole('button', { name: 'Liste', exact: true }).click();
    await expect(page.getByTestId('calendar-list')).toContainText('Rédiger le cahier');
  });
  await test.step('les deux PDF', async () => {
    for (const [nom, method, more] of [
      ['gantt', 'documents.exportGanttPdf', { fit: 'page', rowIds: [id], links: false }],
      ['frise', 'documents.exportTimelinePdf', { groupBy: 'none', groups: [{ label: null, itemIds: [id] }], unplannedIds: [] }],
    ] as const) {
      const targetPath = join(s.workspaces, `${nom}.pdf`);
      const viewKey = (await appelPont<{ method: { definition: { views: { key: string; kind: string }[] } } }>(page, 'projects.get', { id: projectId })).method.definition.views.find((v) => v.kind === 'timeline')!.key;
      await appelPont(page, method, { projectId, viewKey, scale: 'day', targetPath, overwrite: false, ...more });
      expect(existsSync(targetPath)).toBe(true);
      if (process.env.CAPTURES) copyFileSync(targetPath, join(process.env.CAPTURES, `${nom}.pdf`));
    }
  });
  await test.step('tous les projets : calendrier et planning', async () => {
    await rubrique(page, 'Toutes les tâches');
    await page.getByRole('radio', { name: 'Calendrier' }).check();
    await calendrier();
    await vue('5-tous-calendrier');
    await page.getByRole('radio', { name: 'Planning' }).check();
    const barres = page.locator('.timeline-bar', { has: page.locator('.bar-pause') });
    await expect(barres).toHaveCount(2);
    for (const b of await barres.all()) await troué(b);
    await expect(barres.first()).toHaveAccessibleName(new RegExp(dit));
    await vue('6-tous-planning');
  });
  await app.close();
});
