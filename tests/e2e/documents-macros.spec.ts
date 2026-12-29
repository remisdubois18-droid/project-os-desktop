/**
 * Chantier L, relance 2 de la mission 3 (R1-L-8) — dans l'application assemblée : un document généré depuis un modèle
 * avec macros (`.docm`, importé sur confirmation) affiche au compte rendu de génération l'information « contient les
 * macros du modèle » (ADR-L3-1, option (a) ; M3-L-9).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { NOTE_BINDINGS, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ajouterDocument } from './helpers/documents';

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

test('modèle .docm : le document généré signale qu’il contient les macros du modèle', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace macros');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace macros'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: noteMethod() });
  await api(page, 'projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: 'test.documents', fields: { objectif: 'Moderniser l’intranet' } });
  const t = await api<{ versions: { id: string }[] }>(page, 'documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'texte', 'note.docm'), name: 'Note à macros', methodKey: 'test.documents', typeKey: 'note', metadata: 'keep', acceptActiveContent: true });
  await api(page, 'documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS });
  await api(page, 'documents.publishTemplateVersion', { versionId: t.versions[0]!.id });

  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  await rubrique(nav, 'Projets');
  await ouvrirProjet(page, 'Refonte intranet');
  await ongletProjet(page, 'Documents', { exact: true });
  await ajouterDocument(page, 'Générer un document');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Générer' }).click();
  await expect(dialog).toBeHidden();
  const notice = page.locator('[data-generation-notice="true"]');
  await expect(notice).toContainText('Ce document contient les macros du modèle (Macros (word/vbaProject.bin))');
  await expect(notice).toContainText('Project OS ne les exécute jamais');
  await app.close();
});
