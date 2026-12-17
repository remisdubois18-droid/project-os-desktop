/**
 * Mandat D-288, tranche X-S, ligne S32-a — le geste du chef de projet, application assemblée, mode individuel, au clavier :
 * Ctrl + K, une phrase qui ne figure que dans la version 1 d'un procès-verbal (visée, puis changée en version 2 par l'éditeur natif),
 * groupe « Documents », ligne « Version 1 · 1 visa sur 1 », Entrée, onglet « Documents » du projet.
 *
 * Passage PI-3 (coordination, après doc-b3) : à l'arrivée, la version 1 est sélectionnée (`aria-current`) et la visionneuse est
 * ouverte sur elle (consommateur de `takeRequestedDocument` dans `DocumentsTab` et `DocumentView`).
 */
import { expect, type Page } from '@playwright/test';
import { test } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { DocumentDetail, NativeDocument, NativeEditBlock } from '../../src/core/contracts/api/documents';
import type { DocReviewList } from '../../src/core/contracts/api/docReviews';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { launch, sandbox, shot } from './app';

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

const TITLE = 'Chercher dans les projets, les éléments et les réunions';
const dialog = (page: Page) => page.getByRole('dialog', { name: TITLE });
const field = (page: Page) => dialog(page).getByRole('combobox', { name: TITLE });
const status = (page: Page) => dialog(page).getByRole('status');
const PHRASE = 'Le bordereau trimestriel des cotisations est transmis sans écart.';

test('Ctrl + K, phrase de la version 1, groupe « Documents », Entrée : onglet « Documents » du projet, au clavier', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Recette');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Recette'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();

  // Monde : PV importé (version 1, avec la phrase), visa reçu sur la version 1, version 2 écrite par l'éditeur natif.
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte paie', code: 'PAI', methodKey: 'builtin.simple', fields: {} });
  const source = writeDocx(join(s.root, 'pv.docx'), [p('Procès-verbal'), p(PHRASE), p('Paragraphe sans objet.'), '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>'].join(''), 'En-tête');
  const d = await api<DocumentDetail>(page, 'documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: source, title: 'PV de recette paie' });
  const opened = await api<DocReviewList>(page, 'docReview.open', { documentId: d.item.id, versionId: d.versions[0]!.id, version: 1, reviewers: [{ accountId: null, name: 'Maître Durand' }] });
  await api(page, 'docReview.inscribeVisa', { reviewerId: opened.circuits[0]!.reviewers[0]!.id, verdict: 'favorable', source: 'courriel du 10 octobre' });
  const native = await api<NativeDocument>(page, 'documents.readNative', { documentId: d.item.id });
  const at = native.blocks.findIndex((b) => b.kind === 'text' && b.text.includes('bordereau'));
  const edits: NativeEditBlock[] = native.blocks.map((_, i) => ({ kind: 'keep', from: i }));
  edits[at] = { kind: 'text', text: 'Le prestataire livre le correctif attendu.', from: at };
  const v2 = await api<DocumentDetail>(page, 'documents.saveNativeVersion', { documentId: d.item.id, baseVersion: 1, blocks: edits });
  expect(v2.currentVersion).toBe(2);

  // Au clavier : Ctrl + K, la phrase, la flèche, Entrée.
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+k');
  await expect(field(page)).toBeFocused();
  await page.keyboard.type('bordereau trimestriel');
  await expect(status(page)).toHaveText('1 résultat');
  const group = dialog(page).getByRole('group', { name: 'Documents' });
  await expect(group.getByRole('option')).toHaveCount(1);
  const line = group.getByRole('option').first();
  await expect(line).toContainText('PV de recette paie');
  await expect(line).toContainText('Version 1 · 1 visa sur 1');
  await expect(line).toContainText('Refonte paie');
  await expect(line).toContainText('bordereau trimestriel des cotisations');
  await expect(dialog(page)).not.toContainText('Version 2');
  await expect(dialog(page)).not.toContainText(/valid/i);
  await shot(page, 'mandat-x-s-01-documents', { hideNotifications: true });
  await page.keyboard.press('ArrowDown');
  await expect(field(page)).toHaveAttribute('aria-activedescendant', /-opt-0$/);
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toBeHidden();

  // Arrivée : onglet « Documents » du projet « Refonte paie », le PV listé.
  await expect(page.getByRole('heading', { name: 'Refonte paie' }).first()).toBeVisible();
  const docs = page.getByRole('navigation', { name: 'Documents du projet' });
  await expect(docs).toBeVisible();
  await expect(docs).toContainText('PV de recette paie');
  // Passage PI-3 de la coordination : le document est ouvert sur la version trouvée (la 1), visionneuse ouverte sur elle.
  await expect(page.locator('tr[data-version="1"]')).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('tr[data-version="2"]')).not.toHaveAttribute('aria-current', 'true');
  await expect(page.locator('[data-viewer]')).toBeVisible();
  await shot(page, 'mandat-x-s-02-onglet-documents', { hideNotifications: true });
  // L'ouverture n'a rien écrit : toujours deux versions, rien restauré ni désarchivé.
  const after = await api<DocumentDetail>(page, 'documents.get', { documentId: d.item.id });
  expect(after.versions).toHaveLength(2);
  expect(after.currentVersion).toBe(2);
  await app.close();
});
