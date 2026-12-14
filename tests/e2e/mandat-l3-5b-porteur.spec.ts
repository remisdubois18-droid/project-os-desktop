/**
 * MANDAT-AUTONOMIE, tranche l3-5b (D-288 ; D-291 Q26 : « Si c'est un document prévu par la méthodologie il compte » ; L3.8-e) —
 * application construite, poste seul (D-289).
 *
 * Parcours de Claire :
 * 1. « Diffuser… » le point de janvier, Word ; elle coche « Ranger comme nouvelle version de « Rapport de comité » (document prévu par
 *    la méthode) » et lit l'avertissement (« Documents à examiner », visa de la version courante).
 * 2. Dans Documents, « Rapport de comité » est en version 2 ; aucun document n'est ajouté.
 * 3. « Voir la photographie » montre l'édition ; l'encart « Avancement » est inchangé (l'édition est rangée dans le porteur).
 * 4. Seconde diffusion du même point en Word (relance 1, B1) : le porteur est repris, case cochée et grisée, avertissement ; version 3.
 * 5. Fermeture puis réouverture : la version 3 et les éditions sont là.
 * Panne : le porteur est archivé entre l'ouverture de la fenêtre et l'envoi — refus dit, avant l'export (aucun fichier écrit).
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

async function api<T = Json>(page: Page, method: string, params?: unknown): Promise<T> {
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
  await app.evaluate(({ dialog }, path) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: path });
  }, target);
}

const LABEL = 'Ranger comme nouvelle version de « Rapport de comité » (document prévu par la méthode)';
const WARNING =
  'Une nouvelle version de « Rapport de comité » sera enregistrée : si ce document a été validé, il apparaît dans « Documents à examiner » ; si la méthode exige le visa de la version courante, le jalon attendra le visa de cette version.';

/** Espace, méthode à étapes avec le document attendu « Rapport de comité » (sorte « Compte rendu »), porteur validé en version 1 (Word), point de janvier. */
async function start(page: Page, s: ReturnType<typeof sandbox>) {
  await page.getByLabel('Nom de l’espace').fill('Comité');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Comite'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Comité');
  const key = 'user.methode_comite';
  const source = (await api(page, 'methods.get', { key: 'builtin.phases', version: '1.3.0' })).definition as Json;
  Object.assign(source, { key, version: '1.0.0', name: 'Méthode du comité', formatVersion: 2 });
  source.workflows.push({
    key: 'cr',
    label: 'Cycle des comptes rendus',
    initial: 'brouillon',
    states: [
      { key: 'brouillon', label: 'Brouillon', category: 'todo' },
      { key: 'valide', label: 'Validé', category: 'done' },
    ],
  });
  source.objectTypes.push({ key: 'cr', label: 'Compte rendu', pluralLabel: 'Comptes rendus', refPrefix: 'CR', traits: ['document'], workflow: 'cr', fields: [] });
  source.deliverables = [{ id: 'doc_comite', label: 'Rapport de comité', phase: 'cadrage', typeKey: 'cr', obligation: 'required' }];
  source.phases[0].exit.checks = [];
  await api(page, 'methods.createDraft', { key, version: '1.0.0', name: source.name, definition: source });
  await api(page, 'methods.publish', { key, version: '1.0.0' });
  const project = await api(page, 'projects.create', { name: 'Tablettes', methodKey: key });
  const modele = await api(page, 'documents.importTemplate', { sourcePath: writeDocx(join(s.workspaces, 'Modele-CR.docx'), p('Rapport de comité'), 'CR'), name: 'CR', methodKey: key, typeKey: 'cr' });
  await api(page, 'documents.publishTemplateVersion', { versionId: modele.versions[0].id });
  const carrier = await api(page, 'items.create', { projectId: project.id, typeKey: 'cr', title: 'Rapport de comité', methodElement: 'doc_comite' });
  await api(page, 'documents.generate', { projectId: project.id, templateId: modele.id, documentId: carrier.id });
  await api(page, 'items.transition', { id: carrier.id, rev: (await api(page, 'items.get', { id: carrier.id })).rev, to: 'valide' });
  const point = await api(page, 'report.create', { projectId: project.id, reportDate: '2027-01-14', weather: 'watch', weatherNote: 'Comité de janvier' });
  await openProject(page);
  return { project, carrier, point };
}

async function openProject(page: Page) {
  await page.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Tablettes' }).first().click();
}

const progressText = (page: Page) => page.locator('[data-cockpit="avancement"]').innerText();

test('Q26 : l’édition Word devient la version 2 du « Rapport de comité » ; elle compte, aucun document ajouté ; réouverture', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  const { project, carrier, point } = await start(page, s);
  await ongletProjet(page, 'Tableau de bord');
  await expect(page.locator('[data-cockpit="avancement"]')).toBeVisible();
  const avant = await progressText(page);
  const docsAvant = (await api<Json[]>(page, 'documents.list', { projectId: project.id })).length;

  // 1. « Diffuser… », Word, case du porteur cochée, avertissement lu.
  await ongletProjet(page, 'Points d’avancement');
  const tab = page.getByTestId('reports-tab');
  const out = join(s.root, 'edition-janvier.docx');
  await stubSave(app, out);
  await tab.getByRole('button', { name: 'Diffuser le rapport du point du 14/01/2027' }).click();
  const dialog = page.getByRole('dialog', { name: 'Diffuser le rapport du point du 14/01/2027' });
  await expect(dialog).toContainText('« Rapport de comité » : non proposé (sans fichier ou autre format).');
  await dialog.getByRole('radio', { name: 'Word (DOCX)' }).check();
  const box = dialog.getByRole('checkbox', { name: LABEL });
  await expect(box).not.toBeChecked();
  await expect(dialog.locator('[data-diffuse-carrier-warning]')).toHaveCount(0);
  // Changer de format décoche le porteur ; revenir au Word ne le recoche pas sans geste (relecture).
  await box.check();
  await dialog.getByRole('radio', { name: 'PDF' }).check();
  await expect(dialog.locator('[data-diffuse-carrier-warning]')).toHaveCount(0);
  await dialog.getByRole('radio', { name: 'Word (DOCX)' }).check();
  await expect(box).not.toBeChecked();
  await box.check();
  await expect(dialog.locator('[data-diffuse-carrier-warning]')).toHaveText(WARNING);
  await expect(dialog.locator('[data-diffuse-place]')).toHaveAttribute('data-diffuse-place', 'carrier');
  await expect(dialog.locator('[data-diffuse-progress]')).toHaveCount(0);
  await shot(page, 'mandat-l3-5b-01-porteur-coche', { hideNotifications: true });
  await dialog.getByRole('button', { name: 'Diffuser', exact: true }).click();
  await expect(dialog.locator('[data-diffuse-done]')).toContainText('Rapport de comité, version 2');
  await dialog.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect(dialog).toBeHidden();
  expect(existsSync(out)).toBe(true);
  expect((await api(page, 'report.get', { id: point.id })).annex.editions.map((e: Json) => [e.documentId, e.version])).toEqual([[carrier.id, 2]]);
  expect((await api<Json[]>(page, 'documents.list', { projectId: project.id })).length).toBe(docsAvant);

  // 3. « Voir la photographie » montre l'édition (version 2).
  const photo = tab.getByTestId('report-photograph');
  await expect(photo.locator('[data-report-editions]')).toContainText('Version 2 — ');

  // 2. Documents : « Rapport de comité » en version 2, à examiner (il était validé).
  await ongletProjet(page, 'Documents');
  await page.getByRole('button', { name: /CR-1 Rapport de comité/ }).first().click();
  await expect(page.getByText('Version 2', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Version 2 à examiner', { exact: true }).first()).toBeVisible();
  await shot(page, 'mandat-l3-5b-02-documents-v2', { hideNotifications: true });
  await page.keyboard.press('Escape');

  // Avancement inchangé : l'édition est dans le porteur, rien n'est ajouté ni retiré.
  await ongletProjet(page, 'Tableau de bord');
  await expect(page.locator('[data-cockpit="avancement"]')).toBeVisible();
  expect(await progressText(page)).toBe(avant);
  await expect(page.getByTestId('avancement-editions')).toHaveCount(0);

  // Relance 1 (B1) : seconde diffusion du même point en Word — le porteur est repris, case cochée et grisée, avec l'avertissement.
  await ongletProjet(page, 'Points d’avancement');
  await stubSave(app, join(s.root, 'edition-janvier-2.docx'));
  await tab.getByRole('button', { name: 'Diffuser le rapport du point du 14/01/2027' }).click();
  await dialog.getByRole('radio', { name: 'Word (DOCX)' }).check();
  const locked = dialog.getByRole('checkbox', { name: 'Rangée comme nouvelle version de « Rapport de comité » (déjà choisi pour ce point)' });
  await expect(locked).toBeChecked();
  await expect(locked).toBeDisabled();
  await expect(dialog.locator('[data-diffuse-carrier-warning]')).toHaveText(WARNING);
  await shot(page, 'mandat-l3-5b-05-seconde-diffusion', { hideNotifications: true });
  await dialog.getByRole('button', { name: 'Diffuser', exact: true }).click();
  await expect(dialog.locator('[data-diffuse-done]')).toContainText('Rapport de comité, version 3');
  await dialog.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  expect((await api<Json[]>(page, 'documents.list', { projectId: project.id })).length).toBe(docsAvant);
  expect(erreurs).toEqual([]);
  await app.close();

  // 4. Réouverture : version 2, édition dans la photographie, avancement identique.
  ({ app, page } = await launch(s));
  await page.setViewportSize({ width: 1440, height: 900 });
  page.on('pageerror', (e) => erreurs.push(e.message));
  await openProject(page);
  await ongletProjet(page, 'Tableau de bord');
  await expect(page.locator('[data-cockpit="avancement"]')).toBeVisible();
  expect(await progressText(page)).toBe(avant);
  await ongletProjet(page, 'Points d’avancement');
  const tab2 = page.getByTestId('reports-tab');
  await tab2.getByRole('button', { name: 'Voir la photographie du point du 14/01/2027' }).click();
  await expect(tab2.getByTestId('report-photograph').locator('[data-report-editions]')).toContainText('Version 3 — ');
  expect((await api(page, 'documents.get', { documentId: carrier.id })).currentVersion).toBe(3);
  await shot(page, 'mandat-l3-5b-03-reouverture', { hideNotifications: true });
  expect(erreurs).toEqual([]);
  await app.close();
});

test('panne : porteur archivé entre l’ouverture et l’envoi — refus dit avant l’export, aucun fichier écrit, rien de rangé', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  const { carrier, point } = await start(page, s);
  await ongletProjet(page, 'Points d’avancement');
  const tab = page.getByTestId('reports-tab');
  const out = join(s.root, 'edition-refusee.docx');
  await stubSave(app, out);
  await tab.getByRole('button', { name: 'Diffuser le rapport du point du 14/01/2027' }).click();
  const dialog = page.getByRole('dialog', { name: 'Diffuser le rapport du point du 14/01/2027' });
  await dialog.getByRole('radio', { name: 'Word (DOCX)' }).check();
  await dialog.getByRole('checkbox', { name: LABEL }).check();
  // Pendant ce temps, le porteur est archivé (autre fenêtre).
  await api(page, 'documents.setArchived', { documentId: carrier.id, archived: true });
  await dialog.getByRole('button', { name: 'Diffuser', exact: true }).click();
  await expect(dialog).toContainText('« Rapport de comité » ne peut plus recevoir l’édition : il a été archivé ou supprimé. Rien n’a été exporté');
  await shot(page, 'mandat-l3-5b-04-porteur-archive', { hideNotifications: true });
  expect(existsSync(out)).toBe(false);
  expect((await api(page, 'documents.get', { documentId: carrier.id })).currentVersion).toBe(1);
  expect((await api(page, 'report.get', { id: point.id })).annex).toBeUndefined();
  expect(erreurs).toEqual([]);
  await app.close();
});
