/**
 * MANDAT-AUTONOMIE, tranche l3-4 (D-288 ; L3.7-b, L3.8-d, S31) — application construite, situation 31 « KPI et décisions dans le
 * temps » : le chef de projet fait le point de janvier en y liant une pièce (le plan de déploiement) ; la photographie du point
 * montre ses indicateurs de comité (valeur, unité, date d'arrêté, règle, exclusions, sources) et sa pièce. Les données sont
 * corrigées ensuite (temps saisis, action terminée, nouvelle version de la pièce) : rouverte, la photographie est identique, et
 * le tableau de bord montre le pilotage du jour, sous « Aujourd'hui ».
 * Panne : la pièce cochée est supprimée avant l'enregistrement : refus dit, aucun point créé ; reprise (relecture R1) : la pièce
 * disparue reste montrée, cochée, avec ce qui lui arrive ; décochée, le point s'enregistre avec sa météo et son commentaire.
 */
import { expect, test, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { formatDateFr, toIsoDate } from '../../src/core/domain/dates';
import { withRecommendedDocuments } from '../../src/core/documents/recommended';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

/** Espace, méthode avec charge et documents, projet « Tablettes » : deux actions à 1 j et 9 j (la première terminée), une pièce. */
async function start(page: Page, s: ReturnType<typeof sandbox>) {
  await page.getByLabel('Nom de l’espace').fill('Comité');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Comite'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: { ...withRecommendedDocuments(pilotageSimpleMethod()), key: 'essai.l34', name: 'Méthode du comité' } });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Tablettes', methodKey: 'essai.l34', fields: {} });
  const action = (title: string, charge: number) => api<{ id: string; rev: number }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title, fields: { responsable: 'Claire', charge } });
  const a1 = await action('Cadrer', 1);
  const a2 = await action('Réaliser', 9);
  await api(page, 'items.transition', { id: a1.id, rev: a1.rev, to: 'terminee' });
  const pdf = join(s.root, 'plan.pdf');
  writeFileSync(pdf, makePdf(1));
  const doc = await api<{ item: { id: string } }>(page, 'documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: pdf, title: 'Plan de déploiement' });
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Tablettes');
  await ongletProjet(page, 'Points d’avancement');
  return { project, a2, doc, pdf };
}

test('situation 31 : point de janvier avec sa pièce ; données corrigées ; photographie identique, pilotage du jour distinct', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  const { project, a2, doc } = await start(page, s);

  // Le point de janvier, avec la pièce cochée dans le formulaire.
  const tab = page.getByTestId('reports-tab');
  await tab.getByRole('button', { name: 'Nouveau point' }).click();
  const form = page.getByRole('form', { name: 'Enregistrer le point' });
  await form.getByLabel('Date du point').fill('2027-01-14');
  await form.getByRole('radio', { name: 'À surveiller' }).check();
  await form.getByLabel('Commentaire').fill('Comité de janvier');
  await form.getByRole('checkbox', { name: /Plan de déploiement/ }).check();
  await form.getByRole('button', { name: 'Enregistrer le point' }).click();
  await expect(form).toBeHidden();

  // Photographie du point : indicateurs de comité au 14/01/2027 et pièce.
  const show = tab.getByRole('button', { name: 'Voir la photographie du point du 14/01/2027' });
  await show.click();
  const photo = tab.getByTestId('report-photograph');
  await expect(photo.locator('[data-photograph-title]')).toHaveText('Photographie du 14/01/2027');
  const value = (key: string) => photo.locator(`[data-indicator="${key}"] [data-indicator-value]`);
  const meta = (key: string) => photo.locator(`[data-indicator="${key}"] [data-indicator-meta]`);
  await expect(value('termines:action')).toHaveText('50 % (1 sur 2)');
  await expect(value('part-charge')).toHaveText('10 % (1 j sur 10 j prévus)');
  await expect(value('charge-realisee')).toHaveText('Aucun temps saisi');
  await expect(value('reste')).toHaveText('9 j');
  await expect(meta('part-charge')).toContainText('Unité : % de la charge prévue (j)');
  await expect(meta('part-charge')).toContainText('Arrêté au 14/01/2027');
  await expect(meta('part-charge')).toContainText('Exclusions : éléments annulés ou supprimés');
  await expect(meta('part-charge')).toContainText('Sources : charge prévue des éléments du projet');
  await expect(photo.locator('[data-report-pieces]')).toContainText('Plan de déploiement (version 1)');
  await shot(page, 'mandat-l3-4-01-photographie-janvier', { hideNotifications: true });
  const before = await photo.locator('.report-indicators').innerText();

  // Correction des données en mars : temps saisis, l'autre action terminée, nouvelle version de la pièce.
  const claire = (await api<{ people: { id: string; name: string }[] }>(page, 'people.add', { name: 'Claire' })).people.find((x) => x.name === 'Claire')!.id;
  await api(page, 'timesheets.setFor', { projectId: project.id, personId: claire, entries: [{ itemId: a2.id, day: '2027-03-01', quantity: 3 }] });
  const fresh = await api<{ id: string; rev: number }>(page, 'items.get', { id: a2.id });
  await api(page, 'items.transition', { id: fresh.id, rev: fresh.rev, to: 'terminee' });
  const pdf2 = join(s.root, 'plan-v2.pdf');
  writeFileSync(pdf2, makePdf(2));
  await api(page, 'documents.importVersion', { documentId: doc.item.id, sourcePath: pdf2 });

  // Rouverte : la photographie est identique (valeurs, date d'arrêté, pièce en version 1).
  await tab.getByRole('button', { name: 'Masquer la photographie du point du 14/01/2027' }).click();
  await expect(photo).toBeHidden();
  await show.click();
  await expect(value('part-charge')).toHaveText('10 % (1 j sur 10 j prévus)');
  expect(await photo.locator('.report-indicators').innerText()).toBe(before);
  await expect(photo.locator('[data-report-pieces]')).toContainText('Plan de déploiement (version 1)');

  // Pilotage du jour : le tableau de bord a les données d'aujourd'hui, sous « Aujourd'hui ».
  await ongletProjet(page, 'Tableau de bord');
  const card = page.locator('[data-cockpit="avancement"]');
  await expect(card.locator('[data-measure="part-charge"]')).toHaveText('100 % (10 j sur 10 j prévus)');
  await expect(card.locator('[data-measure="charge-realisee"]')).toHaveText('3 j');
  // D2 (audit du 18/12/2026) : la charge et les indicateurs du jour sont sous « Détail par type et charge ».
  await card.getByTestId('avancement-detail').locator('summary').first().click();
  const details = card.getByTestId('indicateurs-comite');
  await details.locator('summary').click();
  await expect(details.locator('[data-indicators-title]')).toContainText(`Aujourd’hui, arrêté au ${formatDateFr(toIsoDate(new Date()))}`);
  await expect(details.locator('[data-indicator="part-charge"]')).toContainText('Unité : % de la charge prévue (j)');
  await shot(page, 'mandat-l3-4-02-aujourdhui', { hideNotifications: true });
  expect(erreurs).toEqual([]);
  await app.close();
});

test('situation 31, panne : la pièce cochée est supprimée avant l’enregistrement — refus dit, aucun point créé ; décochée, le point s’enregistre', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  const { project, doc } = await start(page, s);
  const tab = page.getByTestId('reports-tab');
  await tab.getByRole('button', { name: 'Nouveau point' }).click();
  const form = page.getByRole('form', { name: 'Enregistrer le point' });
  await form.getByRole('radio', { name: 'Bon' }).check();
  await form.getByLabel('Commentaire').fill('Point de reprise');
  await form.getByRole('checkbox', { name: /Plan de déploiement/ }).check();
  // Pendant ce temps, la pièce est supprimée (autre fenêtre, autre geste).
  const d = await api<{ id: string; rev: number }>(page, 'items.get', { id: doc.item.id });
  await api(page, 'items.delete', { id: d.id, rev: d.rev });
  await form.getByRole('button', { name: 'Enregistrer le point' }).click();
  await expect(form).toContainText('Une pièce choisie n’est plus un document lisible de ce projet');
  await expect(form).toBeVisible();
  expect(await api<unknown[]>(page, 'report.list', { projectId: project.id })).toEqual([]);
  // Reprise (relecture R1) : la pièce disparue reste montrée, cochée, avec ce qui lui arrive ; la personne la décoche.
  const gone = form.locator('[data-piece-gone]');
  await expect(gone).toHaveCount(1);
  await expect(gone).toContainText('Plan de déploiement');
  await expect(gone).toContainText('n’est plus un document que votre compte lit dans ce projet');
  await shot(page, 'mandat-l3-4-03-piece-disparue', { hideNotifications: true });
  // Un clic décoche : la case quitte la liste (elle n'est plus choisie), d'où un clic plutôt que `uncheck` qui relit son état.
  await gone.getByRole('checkbox').click();
  await expect(gone).toHaveCount(0);
  await expect(form.getByLabel('Commentaire')).toHaveValue('Point de reprise');
  await form.getByRole('button', { name: 'Enregistrer le point' }).click();
  await expect(form).toBeHidden();
  const points = await api<{ id: string; weather: string; weatherNote: string }[]>(page, 'report.list', { projectId: project.id });
  expect(points).toHaveLength(1);
  expect(points[0]).toMatchObject({ weather: 'good', weatherNote: 'Point de reprise' });
  const saved = await api<{ frozen: { pieces?: unknown[] } | null }>(page, 'report.get', { id: points[0]!.id });
  expect(saved.frozen?.pieces ?? []).toEqual([]);
  expect(erreurs).toEqual([]);
  await app.close();
});
