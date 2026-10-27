/** UC-23 / UC-25 — import OneNote (.one) par le parcours Documents : liste, refus d'un fichier cassé, aperçu, recherche. */
import { test } from '@playwright/test';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { NOTE_METHOD_KEY, noteMethod } from '../../../../tests/fixtures/documents/method';
import { sandbox } from '../../../../tests/e2e/app';
import { api, createSpace, launch, log, snap, snapAt, step } from './lib';

test('UC-23/25 : OneNote', async () => {
  const s = sandbox(), directory = join(s.root, 'Notes fictives');
  mkdirSync(directory);
  const source = resolve(__dirname, '../../../../tests/fixtures/formats/one/multipage.one');
  copyFileSync(source, join(directory, 'Carnet fictif.one'));
  writeFileSync(join(directory, 'Section cassée.one'), readFileSync(source).subarray(0, 100));
  const { app, page } = await launch(s);
  try {
    await step('espace, méthode de notes, projet', async () => {
      await createSpace(page, s, 'Espace OneNote');
      await api(page, 'methods.importDefinition', { definition: noteMethod() });
      await api(page, 'projects.create', { name: 'Carnets du projet', methodKey: NOTE_METHOD_KEY });
      const st = await api<{ available: boolean; message: string }>(page, 'documents.oneStatus', { refresh: true });
      log(`      documents.oneStatus : available=${st.available} message=« ${st.message} »`);
    }, page, 'uc23-00-echec');
    await step('import du dossier', async () => {
      const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
      await nav.getByRole('button', { name: 'Projets', exact: true }).click();
      await page.getByRole('button', { name: 'Carnets du projet' }).first().click();
      await page.getByRole('tab', { name: 'Imports', exact: true }).click();
      await snap(page, 'uc23-01-onglet-imports');
      await page.getByRole('button', { name: 'Importer des documents…' }).click();
      await snap(page, 'uc23-02-assistant-documents');
      await page.getByRole('textbox', { name: /^Dossier/ }).fill(directory);
      await page.getByRole('button', { name: 'Lister les fichiers' }).click();
      await page.getByLabel('Importer Carnet fictif.one').waitFor();
      await snap(page, 'uc23-03-liste-fichiers');
      await page.getByRole('button', { name: 'Importer 2 documents' }).click();
      await page.getByRole('status').filter({ hasText: 'document importé' }).waitFor();
      await snap(page, 'uc23-04-rapport-import');
      await page.getByRole('button', { name: 'Voir les documents' }).click();
      await snap(page, 'uc23-05-liste-documents');
    }, page, 'uc23-05-echec');
    await step('document, aperçu, pertes, recherche', async () => {
      await page.locator('.documents-row[data-item-ref="N-1"]').click();
      const document = page.locator('.documents-document[data-document-ref="N-1"]');
      await document.waitFor();
      await snapAt(page, 'uc25-01-fiche-document', document, 'start');
      await document.locator('tr[data-version="1"]').getByRole('button', { name: 'Aperçu du texte' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('heading', { name: 'Page 1', exact: true }).waitFor();
      await snap(page, 'uc25-02-apercu-page-1');
      await dialog.locator('.documents-preview').evaluate((e) => { (e as HTMLElement).scrollTop = (e as HTMLElement).scrollHeight; }).catch(() => undefined);
      await snap(page, 'uc25-03-apercu-pages-et-pertes');
      await snapAt(page, 'uc25-04-limites-lecture', dialog.getByRole('list', { name: 'Limites de la lecture OneNote' }), 'center');
      await dialog.getByRole('button', { name: 'Fermer', exact: true }).first().click();
      for (const [name, shot] of [['Aperçu fidèle (PDF)', 'uc25-06-apercu-fidele-pdf'], ['Consulter', 'uc25-07-consulter'], ['Exporter en PDF…', 'uc25-08-exporter-pdf']] as const) {
        const button = document.locator('tr[data-version="1"]').getByRole('button', { name });
        // « Aperçu fidèle (PDF) » est désactivé voulu sur un `.one` (pas de rendu fidèle) : constaté, pas cliqué.
        if (await button.isDisabled()) {
          log(`      « ${name} » : bouton désactivé voulu (non cliqué)`);
          await snap(page, shot);
          continue;
        }
        await button.click();
        await page.waitForTimeout(2500);
        log(`      « ${name} » : alertes=${JSON.stringify(await page.getByRole('alert').allInnerTexts())} statuts=${JSON.stringify(await page.getByRole('status').allInnerTexts())} dialogues=${await page.getByRole('dialog').count()}`);
        await snap(page, shot);
        if ((await page.getByRole('dialog').count()) > 0) await page.keyboard.press('Escape');
      }
      await page.getByLabel('Rechercher (titre, statut, texte)').fill('日本語');
      await page.waitForTimeout(500);
      await snap(page, 'uc25-05-recherche-japonais');
    }, page, 'uc25-05-echec');
  } finally { await app.close(); }
});
