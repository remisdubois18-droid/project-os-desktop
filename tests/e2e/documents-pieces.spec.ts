/**
 * Chantier L, mission 4, part de L dans FMT-6 — message `.eml` importé comme pièce d'un projet, depuis l'application
 * assemblée : document géré, « Aperçu du texte » de sa version (en-têtes, texte, pièces jointes listées) ; écran
 * « Formats pris en charge » fidèle à la matrice.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { launch, sandbox } from './app';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

test('message .eml importé comme pièce : « Aperçu du texte » de la version (formats:msg:preview)', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Espace pièces');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace pièces'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await api(page, 'methods.importDefinition', { definition: noteMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: 'test.documents' });
  await api(page, 'documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: join(CORPUS_DIR, 'pieces', 'message.eml'), title: 'Message du comité' });

  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Refonte intranet' }).first().click();
  await page.getByRole('tab', { name: 'Documents', exact: true }).click();
  await page.locator('.documents-row[data-item-ref="N-1"]').click();
  const doc = page.locator('.documents-document[data-document-ref="N-1"]');
  await doc.locator('tr[data-version="1"]').getByRole('button', { name: 'Aperçu du texte' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('.documents-preview')).toContainText('Objet : Compte rendu du comité');
  await expect(dialog.locator('.documents-preview')).toContainText('Le comité a validé la phase 2.');
  await expect(dialog.locator('.documents-preview')).toContainText('Pièces jointes (jamais ouvertes) : compte-rendu.pdf');
  await dialog.getByRole('button', { name: 'Fermer' }).last().click();

  await nav.getByRole('button', { name: 'Formats pris en charge', exact: true }).click();
  await expect(page.locator('tr[data-format="msg"] td[data-operation="preview"]')).toHaveText('couvert F1');
  await app.close();
});
