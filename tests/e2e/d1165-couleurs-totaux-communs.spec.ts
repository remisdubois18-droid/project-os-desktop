/**
 * D-1165 à D-1169 sur le produit construit (UC-16) : couleurs et totaux de « Toutes les tâches » dans ses quatre affichages, gardés après un
 * redémarrage, puis dans le PDF et le classeur ; total en HT dans la liste d'un projet qui gère la TVA.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { addDays } from '../../src/core/domain/dates';
import { PROJECT_VAT } from '../../src/core/vat';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { isoToday, launch, sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { api, setupFree } from './helpers/t6-colonnes';

type Lite = { id: string; rev: number };
const fond = (page: Page, selector: string) => page.locator(selector).first().evaluate((e) => (globalThis as unknown as { getComputedStyle: (e: unknown) => { backgroundColor: string } }).getComputedStyle(e).backgroundColor);
const taille = (app: ElectronApplication) => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1440, 900));
const vers = (app: ElectronApplication, chemin: string) =>
  app.evaluate(({ dialog }, filePath) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath });
  }, chemin);
const feuille = (chemin: string) => zipEntries(chemin).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8').replace(/[\u00a0\u202f]/g, ' ');

test('couleurs et totaux de tous les projets, à l’écran et dans les fichiers', async () => {
  test.setTimeout(240_000);
  const box = sandbox();
  let { app, page, projectId } = await setupFree(box, 'Déménagement', 0, false, /Méthode simple/, 'action');
  await taille(app);
  const today = isoToday();
  const make = (project: string, typeKey: string, title: string, fields: Record<string, unknown> = {}) => api<Lite>(page, 'items.create', { projectId: project, typeKey, title, fields });
  const camion = await make(projectId, 'action', 'Réserver le camion', { charge: 2.5, priorite: 'haute', debut: addDays(today, -2), echeance: today });
  const cartons = await make(projectId, 'action', 'Emballer les archives', { charge: 4, priorite: 'normale', debut: addDays(today, -2), echeance: today });
  const travaux = (await api<{ id: string }>(page, 'projects.create', { name: 'Travaux', code: 'TRV', methodKey: 'builtin.simple' })).id;
  const peinture = await make(travaux, 'action', 'Peindre le hall', { charge: 1.25, priorite: 'haute', debut: addDays(today, -2), echeance: today });

  // Une couleur, réglée depuis la liste commune ; un total, à son pied et par groupe.
  await rubrique(page, 'Toutes les tâches');
  const main = page.locator('main');
  const affichage = (nom: string) => main.getByRole('radio', { name: nom, exact: true }).check({ force: true });
  // « Exporter… » arrive avec les tâches et pousse les affichages : attendu avant de cliquer (D-1286).
  await expect(page.locator('.page-header').getByRole('button', { name: 'Exporter…' })).toBeVisible();
  await affichage('Liste');
  await main.getByTestId('item-colors-open').click();
  const fenetre = page.getByRole('dialog');
  await expect(fenetre).toContainText('dans les quatre affichages de « Toutes les tâches »');
  await fenetre.getByRole('button', { name: 'Ajouter une couleur' }).click();
  await fenetre.getByRole('radio', { name: 'Rouge' }).check({ force: true });
  await fenetre.getByRole('button', { name: 'Ajouter une condition' }).click();
  await fenetre.getByLabel('Condition 1 : information').selectOption({ label: 'Priorité' });
  await fenetre.getByRole('checkbox', { name: 'Haute', exact: true }).check();
  await expect(fenetre).toContainText('2 éléments prennent une couleur');
  await fenetre.getByRole('button', { name: 'Fermer', exact: true }).last().click();
  const legende = main.getByTestId('item-colors-legend');
  await expect(legende).toContainText('Priorité est Haute');
  const ligne = (i: Lite) => `tr[data-item-id="${i.id}"]`;
  await expect(main.locator('tr[data-item-color="rouge"]')).toHaveCount(2);
  expect(await fond(page, `${ligne(camion)} > td`)).not.toBe(await fond(page, `${ligne(cartons)} > td`));

  await main.getByRole('button', { name: 'Affichage…' }).click();
  await fenetre.getByRole('checkbox', { name: 'Charge (j)', exact: true }).check();
  await fenetre.getByLabel('Regrouper par').selectOption({ label: 'Projet' });
  await fenetre.getByRole('button', { name: 'Fermer', exact: true }).last().click();
  const pied = main.getByTestId('list-totals');
  await pied.getByLabel('Total de Charge (j)').selectOption('sum');
  await expect(pied).toContainText('7,75');
  await expect(main.locator('.list-group', { hasText: 'Travaux' })).toContainText('Charge (j), somme : 1,25');
  await shot(page, 'd1165-liste');
  await lisibleClairEtSombre(page, 'main');

  // Le fichier est la liste de l'écran.
  const classeur = join(box.root, 'taches.xlsx');
  await vers(app, classeur);
  await main.getByRole('button', { name: 'Exporter…' }).click();
  await fenetre.getByRole('radio', { name: /Excel/ }).check({ force: true });
  await expect(fenetre).toContainText('Vos couleurs y sont aussi');
  await shot(page, 'd1169-export');
  await fenetre.getByRole('button', { name: /exporter/i }).last().click();
  await expect(fenetre).toContainText('écrit');
  await page.keyboard.press('Escape');
  const xml = feuille(classeur);
  expect(xml).toContain('Somme : 7,75');
  expect(xml).toContain('Rouge : Priorité est Haute');
  expect(xml.indexOf('Emballer les archives')).toBeLessThan(xml.indexOf('Peindre le hall'));
  expect(xml).toContain('<v>1.25</v>');

  await affichage('Kanban');
  await expect(main.locator('.kanban-card[data-item-color="rouge"]')).toHaveCount(2);
  expect(await fond(page, `.kanban-card[data-item-id="${peinture.id}"]`)).not.toBe(await fond(page, `.kanban-card[data-item-id="${cartons.id}"]`));
  await expect(legende).toBeVisible();
  await shot(page, 'd1165-kanban');
  await affichage('Calendrier');
  await expect(main.locator('.calendar-items > li[data-item-color="rouge"]').first()).toBeVisible();
  expect(await fond(page, '.calendar-items > li[data-item-color] > .calendar-chip')).not.toBe(await fond(page, '.calendar-items > li[data-item-id]:not([data-item-color]) > .calendar-chip'));
  await shot(page, 'd1165-calendrier');
  await main.locator('.calendar').getByRole('button', { name: 'Liste', exact: true }).click();
  await expect(main.locator('.calendar-list li[data-item-color="rouge"]')).toHaveCount(2);
  expect(await fond(page, '.calendar-list li[data-item-color] > button')).not.toBe(await fond(page, '.calendar-list li[data-item-id]:not([data-item-color]) > button'));
  await shot(page, 'd1165-calendrier-liste');
  await affichage('Planning');
  await expect(main.locator('.timeline-bar[data-item-color="rouge"]')).toHaveCount(2);
  expect(await fond(page, `li[data-item-id="${camion.id}"] .timeline-bar`)).not.toBe(await fond(page, `li[data-item-id="${cartons.id}"] .timeline-bar`));
  await shot(page, 'd1165-planning');

  // Tout revient après un redémarrage ; les couleurs d'un projet restent les siennes.
  await app.close();
  ({ app, page } = await launch(box));
  await taille(app);
  await rubrique(page, 'Toutes les tâches');
  await expect(page.locator('.page-header').getByRole('button', { name: 'Exporter…' })).toBeVisible();
  await page.locator('main').getByRole('radio', { name: 'Liste', exact: true }).check({ force: true });
  await expect(page.locator('main tr[data-item-color="rouge"]')).toHaveCount(2);
  await expect(page.locator('main').getByTestId('list-totals')).toContainText('7,75');

  // Projet qui suit ses montants en HT, saisis en TTC.
  const achats = (await api<{ id: string }>(page, 'projects.create', { name: 'Achats du hall', methodKey: 'builtin.phases' })).id;
  const { project } = await api<{ project: { rev: number } }>(page, 'projects.get', { id: achats });
  await api(page, 'projects.update', { id: achats, rev: project.rev, fields: { [PROJECT_VAT.tracked]: 'ht', [PROJECT_VAT.entered]: 'ttc', [PROJECT_VAT.rate]: 20 } });
  for (const [titre, montant] of [['Peinture', 1200], ['Éclairage', 600]] as const) await make(achats, 'changement', titre, { impact_cout: montant });
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Achats du hall');
  await ongletProjet(page, 'Changements', { exact: true });
  const total = page.getByTestId('list-totals');
  await total.getByLabel(/^Total de Impact sur le coût/).selectOption('sum');
  await expect(total).toContainText('1 500 € HT');
  await shot(page, 'd1167-liste-ht');
  const pdf = join(box.root, 'changements.pdf');
  await vers(app, pdf);
  await page.locator('[data-view-export]').click();
  await expect(page.getByTestId('view-export-looks')).toHaveText('Le fichier garde vos totaux.');
  await page.getByLabel('Format').selectOption('csv');
  await expect(page.getByTestId('view-export-looks')).toHaveText('Ce format ne garde pas vos totaux.');
  await page.getByLabel('Format').selectOption('pdf');
  await page.getByRole('button', { name: 'Choisir l’emplacement et exporter' }).click();
  await expect.poll(() => { try { return readFileSync(pdf).subarray(0, 5).toString('latin1'); } catch { return ''; } }).toBe('%PDF-');
  if (process.env.D1165_FICHIERS) for (const [f, n] of [[pdf, 'changements.pdf'], [classeur, 'taches.xlsx']] as const) (await import('node:fs')).copyFileSync(f, join(process.env.D1165_FICHIERS, n));
  await app.close();
});
