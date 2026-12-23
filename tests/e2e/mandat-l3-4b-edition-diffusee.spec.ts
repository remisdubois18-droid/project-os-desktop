/**
 * MANDAT-AUTONOMIE, tranche l3-4b (D-288 ; L3.8-e, L3.8-d, S31) — application construite, situation 31 complète : le chef de projet
 * fait le point de janvier, le **diffuse** (« Diffuser… », PDF par défaut, phrase « Ce n'est pas une approbation »), ajoute une pièce
 * après le point, consulte l'édition diffusée dans la visionneuse ; les données sont corrigées en mars ; l'application est fermée puis
 * rouverte : l'édition, la pièce ajoutée et la photographie de janvier sont là, identiques.
 * Relecture B1-B2 : seconde diffusion en Word — la fenêtre dit « nouvelle version » pour le PDF et « nouveau document » pour le Word,
 * et ce que le nouveau document change à l'avancement (tranche l3-5, Q26 : rien, il n'est pas prévu par la méthode) ; le Word est rangé comme nouveau document (aucune version refusée).
 * Panne : le point est modifié entre l'ouverture de la fenêtre et le rattachement (révision périmée) : refus dit, l'édition est rangée
 * mais pas rattachée ; « Réessayer le rattachement » la rattache sans second export ni second import.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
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

async function stubSave(app: ElectronApplication, target: string) {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, target);
}

interface Edition {
  documentId: string;
  versionId: string;
  version: number;
  sha256: string;
}
type Got = { rev: number; annex?: { editions: Edition[]; addedPieces: { id: string }[] } };

const lastSeq = async (page: Page) => (await api<{ seq: number }[]>(page, 'history.list', { limit: 1 }))[0]?.seq ?? 0;

/** Espace, méthode avec charge et documents, projet « Tablettes » (1 j terminée, 9 j), deux documents, point de janvier. */
async function start(page: Page, s: ReturnType<typeof sandbox>) {
  await page.getByLabel('Nom de l’Espace de travail').fill('Comité');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Comite'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: { ...withRecommendedDocuments(pilotageSimpleMethod()), key: 'essai.l34b', name: 'Méthode du comité' } });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Tablettes', methodKey: 'essai.l34b', fields: {} });
  const action = (title: string, charge: number) => api<{ id: string; rev: number }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title, fields: { responsable: 'Claire', charge } });
  const a1 = await action('Cadrer', 1);
  const a2 = await action('Réaliser', 9);
  await api(page, 'items.transition', { id: a1.id, rev: a1.rev, to: 'terminee' });
  const pdf = (name: string) => {
    const f = join(s.root, name);
    writeFileSync(f, makePdf(1));
    return f;
  };
  const plan = await api<{ item: { id: string } }>(page, 'documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: pdf('plan.pdf'), title: 'Plan de déploiement' });
  await api(page, 'documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: pdf('recette.pdf'), title: 'Cahier de recette' });
  const point = await api<{ id: string; rev: number }>(page, 'report.create', { projectId: project.id, reportDate: '2027-01-14', weather: 'watch', weatherNote: 'Comité de janvier', pieces: [plan.item.id] });
  await openPoints(page);
  return { project, a2, plan, point };
}

async function openPoints(page: Page) {
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Tablettes');
  await ongletProjet(page, 'Points d’avancement');
}

test('situation 31 : point de janvier diffusé, pièce ajoutée, édition consultée ; fermeture et réouverture : tout est gardé, identique', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  const { project, a2, point } = await start(page, s);
  const seq = await lastSeq(page);
  const tab = page.getByTestId('reports-tab');

  // « Diffuser… » : PDF par défaut, phrase « Ce n'est pas une approbation ».
  const out = join(s.root, 'edition-janvier.pdf');
  await stubSave(app, out);
  await tab.getByRole('button', { name: 'Diffuser le rapport du point du 14/01/2027' }).click();
  const dialog = page.getByRole('dialog', { name: 'Diffuser le rapport du point du 14/01/2027' });
  await expect(dialog).toContainText('Ce n’est pas une approbation');
  await expect(dialog.getByRole('radio', { name: 'PDF' })).toBeChecked();
  await expect(dialog.locator('[data-diffuse-place]')).toHaveAttribute('data-diffuse-place', 'new');
  await expect(dialog.locator('[data-diffuse-progress]')).toContainText('créé à l’état « En rédaction »');
  await expect(dialog.locator('[data-diffuse-progress]')).toContainText('Ce n’est pas un document prévu par la méthode');
  await shot(page, 'mandat-l3-4b-01-diffuser', { hideNotifications: true });
  await dialog.getByRole('button', { name: 'Diffuser', exact: true }).click();
  await expect(dialog.locator('[data-diffuse-done]')).toContainText('Édition rattachée au point');
  await expect(dialog.locator('[data-diffuse-done]')).toContainText('version 1');
  await dialog.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect(dialog).toBeHidden();

  // L'édition gardée est le fichier diffusé, à l'octet ; aucun état du document changé, aucun refus inscrit.
  const got = await api<Got>(page, 'report.get', { id: point.id });
  expect(got.annex!.editions).toHaveLength(1);
  expect(got.annex!.editions[0]!.sha256).toBe(createHash('sha256').update(readFileSync(out)).digest('hex'));

  // Photographie du point : l'édition, consultable dans la visionneuse.
  const photo = tab.getByTestId('report-photograph');
  await expect(photo.locator('[data-report-editions]')).toContainText('Version 1 — ');
  await photo.getByRole('button', { name: 'Consulter l’édition diffusée, version 1' }).click();
  const viewer = photo.locator('[data-viewer]');
  await expect(viewer).toBeVisible();
  await expect(viewer.locator('[data-viewer-error]')).toHaveCount(0);
  await expect(viewer.locator('canvas, img').first()).toBeVisible({ timeout: 30_000 });
  await shot(page, 'mandat-l3-4b-02-edition-consultee', { hideNotifications: true });
  await viewer.getByRole('button', { name: 'Fermer la visionneuse' }).click();

  // Pièce ajoutée après le point (distincte de la pièce figée).
  await photo.getByRole('button', { name: 'Ajouter des pièces…' }).click();
  const form = page.getByRole('form', { name: 'Ajouter des pièces au point' });
  await expect(form.getByRole('checkbox', { name: /Plan de déploiement/ })).toHaveCount(0);
  await form.getByRole('checkbox', { name: /Cahier de recette/ }).check();
  await form.getByRole('button', { name: 'Ajouter les pièces' }).click();
  await expect(form).toBeHidden();
  await expect(photo.locator('[data-report-added-pieces]')).toContainText('Cahier de recette (version 1)');
  await expect(photo.locator('[data-report-pieces]')).toContainText('Plan de déploiement (version 1)');
  await expect(photo.locator('[data-report-pieces]')).not.toContainText('Cahier de recette');
  const janvier = await photo.locator('.report-indicators').innerText();

  // Relecture B1-B2 : seconde diffusion, en Word. PDF choisi : « nouvelle version » ; Word : « nouveau document », compté dans
  // l'avancement. Le Word est rangé comme nouveau document : aucune version refusée après l'écriture du fichier.
  const outWord = join(s.root, 'edition-janvier.docx');
  await stubSave(app, outWord);
  await tab.getByRole('button', { name: 'Diffuser le rapport du point du 14/01/2027' }).click();
  await expect(dialog.locator('[data-diffuse-place]')).toHaveAttribute('data-diffuse-place', 'version');
  await expect(dialog.locator('[data-diffuse-progress]')).toContainText('Une nouvelle version ne change ni l’état du document ni l’encart « Avancement »');
  await dialog.getByRole('radio', { name: 'Word (DOCX)' }).check();
  await expect(dialog.locator('[data-diffuse-place]')).toContainText('Format Word (DOCX) : aucune édition de ce point dans ce format ne peut recevoir une version');
  await expect(dialog.locator('[data-diffuse-progress]')).toContainText('Ce n’est pas un document prévu par la méthode');
  await dialog.getByRole('button', { name: 'Diffuser', exact: true }).click();
  await expect(dialog.locator('[data-diffuse-done]')).toContainText('version 1');
  await dialog.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect(dialog).toBeHidden();
  const deux = (await api<Got>(page, 'report.get', { id: point.id })).annex!.editions;
  expect(deux).toHaveLength(2);
  expect(deux[1]!.documentId).not.toBe(deux[0]!.documentId);
  expect(deux[1]!.sha256).toBe(createHash('sha256').update(readFileSync(outWord)).digest('hex'));
  await expect(photo.locator('[data-report-editions] li[data-edition]')).toHaveCount(2);

  // Mars : temps saisis, l'autre action terminée.
  const claire = (await api<{ people: { id: string; name: string }[] }>(page, 'people.add', { name: 'Claire' })).people.find((x) => x.name === 'Claire')!.id;
  await api(page, 'timesheets.setFor', { projectId: project.id, personId: claire, entries: [{ itemId: a2.id, day: '2027-03-01', quantity: 3 }] });
  const fresh = await api<{ id: string; rev: number }>(page, 'items.get', { id: a2.id });
  await api(page, 'items.transition', { id: fresh.id, rev: fresh.rev, to: 'terminee' });
  const denied = (await api<{ seq: number; action: string }[]>(page, 'history.list', { limit: 1000 })).filter((e) => e.seq > seq && e.action === 'access.denied');
  expect(denied).toEqual([]);
  expect(erreurs).toEqual([]);
  await app.close();

  // Réouverture : l'édition, la pièce ajoutée et la photographie de janvier sont là, identiques.
  ({ app, page } = await launch(s));
  await page.setViewportSize({ width: 1440, height: 900 });
  page.on('pageerror', (e) => erreurs.push(e.message));
  await openPoints(page);
  const tab2 = page.getByTestId('reports-tab');
  await tab2.getByRole('button', { name: 'Voir la photographie du point du 14/01/2027' }).click();
  const photo2 = tab2.getByTestId('report-photograph');
  await expect(photo2.locator('[data-photograph-title]')).toHaveText('Photographie du 14/01/2027');
  expect(await photo2.locator('.report-indicators').innerText()).toBe(janvier);
  await expect(photo2.locator('[data-report-editions]')).toContainText('Version 1 — ');
  await expect(photo2.locator('[data-report-added-pieces]')).toContainText('Cahier de recette (version 1)');
  await expect(photo2.locator('[data-report-editions] li[data-edition]')).toHaveCount(2);
  await photo2.getByRole('button', { name: 'Consulter l’édition diffusée, version 1' }).first().click();
  await expect(photo2.locator('[data-viewer] canvas, [data-viewer] img').first()).toBeVisible({ timeout: 30_000 });
  await shot(page, 'mandat-l3-4b-03-reouverture', { hideNotifications: true });
  expect(erreurs).toEqual([]);
  await app.close();
});

test('panne : point modifié entre-temps — rattachement refusé et dit ; « Réessayer le rattachement » sans second export ni second import', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  const { project, point } = await start(page, s);
  const tab = page.getByTestId('reports-tab');
  const out = join(s.root, 'edition.pdf');
  await stubSave(app, out);
  await tab.getByRole('button', { name: 'Diffuser le rapport du point du 14/01/2027' }).click();
  const dialog = page.getByRole('dialog', { name: 'Diffuser le rapport du point du 14/01/2027' });
  await expect(dialog).toContainText('Ce n’est pas une approbation');
  // Pendant ce temps, une autre fenêtre change la météo du point : la révision vue par la fenêtre est périmée.
  await api(page, 'report.update', { id: point.id, weather: 'bad', weatherNote: 'Changé ailleurs', rev: point.rev });
  await dialog.getByRole('button', { name: 'Diffuser', exact: true }).click();
  await expect(dialog).toContainText('modifié entre-temps');
  await expect(dialog).toContainText('n’est pas encore rattaché au point');
  const docs = async () => (await api<{ item: { title: string }; currentVersion: number | null }[]>(page, 'documents.list', { projectId: project.id })).filter((d) => d.item.title.startsWith('Édition diffusée'));
  expect(await docs()).toHaveLength(1);
  expect((await api<Got>(page, 'report.get', { id: point.id })).annex).toBeUndefined();
  await shot(page, 'mandat-l3-4b-04-rattachement-refuse', { hideNotifications: true });
  // Reprise : seul le rattachement est rejoué ; aucun nouveau document, aucune nouvelle version.
  await stubSave(app, join(s.root, 'ne-doit-pas-servir.pdf'));
  await dialog.getByRole('button', { name: 'Réessayer le rattachement' }).click();
  await expect(dialog.locator('[data-diffuse-done]')).toContainText('Édition rattachée au point');
  const after = await docs();
  expect(after).toHaveLength(1);
  expect(after[0]!.currentVersion).toBe(1);
  const got = await api<Got & { weather: string; weatherNote: string }>(page, 'report.get', { id: point.id });
  expect(got.annex!.editions).toHaveLength(1);
  // Le rattachement ne change ni la météo ni le commentaire posés ailleurs.
  expect(got).toMatchObject({ weather: 'bad', weatherNote: 'Changé ailleurs' });
  expect(erreurs).toEqual([]);
  await app.close();
});
