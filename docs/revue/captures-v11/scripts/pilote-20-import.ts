/** UC-06 — assistant d'import, profils d'outils : menu, export Redmine français, second export, annulation du lot, export anglais. */
import { test, type ElectronApplication, type Page } from '@playwright/test';
import { join, resolve } from 'node:path';
import { sandbox } from '../../../../tests/e2e/app';
import { api, createSpace, launch, log, snap, snapAt, step } from './lib';

const FIX = resolve(__dirname, '../../../../tests/fixtures/imports/redmine');
const PROFILE = 'Redmine (liste des demandes exportée en CSV, français ou anglais)';

async function stubOpen(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => { (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] }); }, path);
}

test('UC-06 : import Redmine', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await createSpace(page, s, 'Espace import');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Portail Redmine', methodKey: 'builtin.simple' });
    const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
    const open = async (file: string, label: string, shotName?: string) => {
      await nav.getByRole('button', { name: 'Import', exact: true }).click();
      await page.getByLabel(/^Projet/).first().selectOption(project.id);
      if (shotName) await snap(page, `${shotName}-0-accueil-assistant`);
      await stubOpen(app, file);
      await page.getByRole('button', { name: 'Parcourir…' }).click();
      await page.getByLabel('Type d’élément à importer').selectOption('action');
      await page.getByRole('button', { name: 'Analyser le fichier' }).click();
      await page.getByRole('heading', { name: '2. Correspondances' }).waitFor();
      if (shotName) await snap(page, `${shotName}-1-correspondances-avant-profil`);
    };
    // 1. Menu « Profil d'outil »
    await step('assistant: ouverture, export-1 (français)', async () => {
      await open(join(FIX, 'export-1.csv'), 'e1', 'uc06-01');
      const sel = page.getByLabel('Profil d’outil', { exact: true });
      const opts = await sel.locator('option').allInnerTexts();
      log(`      options du menu Profil d’outil (${opts.length}) : ${JSON.stringify(opts)}`);
      await snapAt(page, 'uc06-02-menu-profil-outil', sel, 'center');
      await sel.selectOption({ label: PROFILE });
      await page.getByRole('button', { name: 'Appliquer le profil' }).click();
      await page.getByText(/Profil « .* » appliqué/).waitFor();
      await snapAt(page, 'uc06-03-profil-applique-haut', page.getByText(/Profil « .* » appliqué/), 'start');
      await snapAt(page, 'uc06-04-profil-applique-correspondances', page.getByRole('heading', { name: '2. Correspondances' }), 'start');
    }, page, 'uc06-02-echec');
    await step('aperçu + import 1', async () => {
      await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
      await page.getByRole('list', { name: 'Synthèse de l’aperçu' }).waitFor();
      await snapAt(page, 'uc06-05-apercu-premier-export', page.getByRole('list', { name: 'Synthèse de l’aperçu' }), 'start');
      await page.getByRole('button', { name: /^Importer \d+ lignes?$/ }).click();
      await page.getByRole('status').filter({ hasText: 'Import terminé' }).waitFor();
      await snap(page, 'uc06-06-import-1-termine');
    }, page, 'uc06-06-echec');
    await step('second export modifié', async () => {
      await page.getByRole('button', { name: 'Ouvrir le projet' }).click();
      await snap(page, 'uc06-07-projet-apres-import');
      await open(join(FIX, 'export-2.csv'), 'e2');
      await page.getByLabel('Profil d’outil', { exact: true }).selectOption({ label: PROFILE });
      await page.getByRole('button', { name: 'Appliquer le profil' }).click();
      await page.getByText(/Profil « .* » appliqué/).waitFor();
      await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
      await page.getByRole('list', { name: 'Synthèse de l’aperçu' }).waitFor();
      await snapAt(page, 'uc06-08-apercu-second-export', page.getByRole('list', { name: 'Synthèse de l’aperçu' }), 'start');
      await snapAt(page, 'uc06-09-apercu-second-export-detail', page.locator('.imports-preview'), 'center');
      await page.getByRole('button', { name: /^Importer \d+ lignes?$/ }).click();
      await page.getByRole('status').filter({ hasText: 'Import terminé' }).waitFor();
      await snap(page, 'uc06-10-import-2-termine');
      const items = await api<unknown[]>(page, 'items.list', { projectId: project.id, typeKeys: ['action'] });
      log(`      éléments après second export : ${items.length}`);
    }, page, 'uc06-10-echec');
    await step('lots : changement de statut non annulable', async () => {
      await page.getByRole('button', { name: 'Ouvrir le projet' }).click();
      await page.getByRole('tab', { name: 'Imports' }).click();
      await snapAt(page, 'uc06-11-lots-liste', page.locator('.imports-batch').first(), 'center');
    }, page, 'uc06-11-echec');
    await step('troisième export puis annulation du lot', async () => {
      await open(join(FIX, 'export-3.csv'), 'e3');
      await page.getByLabel('Profil d’outil', { exact: true }).selectOption({ label: PROFILE });
      await page.getByRole('button', { name: 'Appliquer le profil' }).click();
      await page.getByText(/Profil « .* » appliqué/).waitFor();
      await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
      await page.getByRole('button', { name: /^Importer \d+ lignes?$/ }).click();
      await page.getByRole('status').filter({ hasText: 'Import terminé' }).waitFor();
      await page.getByRole('button', { name: 'Ouvrir le projet' }).click();
      await page.getByRole('tab', { name: 'Imports' }).click();
      const lot = page.locator('.imports-batch[data-batch="export-3.csv"]');
      await snapAt(page, 'uc06-12-lot-3-avant-annulation', lot, 'center');
      await lot.getByRole('button', { name: 'Annuler ce lot…' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Motif de l’annulation').fill('Essai de revue d’écrans');
      await snap(page, 'uc06-13-dialogue-annulation');
      await dialog.getByRole('button', { name: 'Annuler le lot' }).click();
      await dialog.waitFor({ state: 'hidden' });
      await snapAt(page, 'uc06-14-lot-annule', page.locator('.imports-batch').first(), 'center');
    }, page, 'uc06-14-echec');
    await step('export en anglais', async () => {
      await page.getByRole('button', { name: 'Ouvrir le projet' }).click().catch(() => undefined);
      await open(join(FIX, 'export-en.csv'), 'en');
      await page.getByLabel('Profil d’outil', { exact: true }).selectOption({ label: PROFILE });
      await page.getByRole('button', { name: 'Appliquer le profil' }).click();
      await page.getByText(/Profil « .* » appliqué/).waitFor();
      await snapAt(page, 'uc06-15-export-anglais-correspondances', page.getByRole('heading', { name: '2. Correspondances' }), 'start');
      await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
      await snapAt(page, 'uc06-16-export-anglais-apercu', page.locator('.imports-preview'), 'start');
    }, page, 'uc06-16-echec');
  } finally { await app.close(); }
});
