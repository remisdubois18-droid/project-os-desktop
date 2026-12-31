/**
 * D-1394 (UC-16, UC-19), dans l'application construite : sans référence, « Jalons qui glissent » relit les dates dans l'historique. L'horloge de la partie locale
 * part soixante jours en arrière, puis revient à aujourd'hui.
 */
import { expect, test } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

test.skip(Boolean(process.env.PROJECT_OS_E2E_EXECUTABLE), 'Horloge décalée : sources seulement');

const DAY = 24 * 60 * 60 * 1000;
const fr = (offset: number) => new Date(Date.now() + offset * DAY).toLocaleDateString('fr-FR');

test('sans référence, le glissement se lit dans l’historique ; une référence passe ensuite devant', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const horloge = join(s.root, 'horloge.txt');
  const jour = async (offset: number) => {
    writeFileSync(horloge, String(offset * DAY));
    await expect.poll(() => readFileSync(`${horloge}.lu`, 'utf8')).toBe(String(offset * DAY));
  };
  writeFileSync(horloge, String(-60 * DAY));
  const { app, page } = await launch(s, { env: { PROJECT_OS_E2E_BACKEND_REQUIRE: join(__dirname, 'helpers', 'horloge-decalee.cjs'), POS_E2E_CLOCK_FILE: horloge } });
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’Espace de travail').fill('Mes projets');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Essais'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const projectId = (await appelPont<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
  const { method } = await appelPont<{ method: { definition: { objectTypes: { key: string; traits: string[]; roles?: Record<string, string> }[] } } }>(page, 'projects.get', { id: projectId });
  const type = method.definition.objectTypes.find((t) => t.traits.includes('milestone'))!;
  const key = (type.roles!.date ?? type.roles!.due)!;
  const mk = (title: string, date: string) => appelPont<{ id: string; rev: number }>(page, 'items.create', { projectId, typeKey: type.key, title, fields: { [key]: date } });
  const move = async (i: { id: string; rev: number }, date: string) => Object.assign(i, await appelPont<{ rev: number }>(page, 'items.update', { id: i.id, rev: i.rev, fields: { [key]: date } }));
  const a = await mk('Cahier validé', '2031-10-13');
  const b = await mk('Site ouvert', '2031-12-01');
  await mk('Budget accordé', '2031-09-15');
  await jour(-30);
  await move(a, '2031-10-20');
  // Un essai annulé le jour même ne compte pas.
  await move(b, '2032-03-01');
  await move(b, '2031-12-01');
  await jour(-10);
  await move(a, '2031-11-03');

  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Refonte intranet');
  await ongletProjet(page, 'Planning');
  await page.getByTestId('planning-switch').getByText('Gantt').click();
  await page.getByTestId('plan-analyse').click();
  await page.getByTestId('gantt-trend').click();
  const dialog = page.getByRole('dialog', { name: 'Jalons qui glissent' });
  await expect(page.getByTestId('trend-source')).toContainText('viennent de l’historique');
  await expect(page.getByTestId('trend-answer')).toContainText('1 jalon a reculé depuis la première date connue');
  const rows = page.getByTestId('trend-table').locator('tbody tr');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText('Cahier validé');
  await expect(rows.nth(0).locator('td')).toHaveText(['13/10/2031', '03/11/2031', '+ 21 j', '2', fr(-30)]);
  await expect(rows.filter({ hasText: 'Site ouvert' }).locator('td')).toHaveText(['01/12/2031', '01/12/2031', 'tenu', '0', '—']);
  await shot(page, 'd1394-jalons-historique');

  // Une référence, puis un jalon ajouté et repoussé depuis : la référence reste la source, l'historique ne dit que ce qu'elle ignore.
  await appelPont(page, 'baselines.capture', { projectId, label: 'Point de rentrée' });
  await jour(-5);
  const c = await mk('Formation finie', '2031-11-10');
  await jour(0);
  await move(c, '2031-11-14');
  await expect(page.getByTestId('trend-table')).toContainText('Point de rentrée');
  await expect(rows.nth(0)).toContainText('Fin du planning');
  const added = rows.filter({ hasText: 'Formation finie' }).locator('td').last();
  await expect(added).toContainText('+ 4 j');
  await expect(added).toContainText('d’après l’historique');
  await expect(rows.filter({ hasText: 'Cahier validé' }).locator('td').last()).toHaveText('tenu');
  await shot(page, 'd1394-jalons-reference');

  // Le jalon s'ouvre depuis la liste.
  await dialog.getByRole('button', { name: /Cahier validé/ }).click();
  await expect(dialog).toBeHidden();
  await app.close();
});
