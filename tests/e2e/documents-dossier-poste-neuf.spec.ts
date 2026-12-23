/**
 * P4C (UC-02, UC-27, UC-42 ; décision D-33) — poste neuf et « Dossier des documents » : une sauvegarde d'un espace dont les
 * documents sont dans le dossier partagé de l'entreprise est restaurée, à l'accueil d'un autre poste (autres réglages),
 * par l'écran « Restaurer une sauvegarde » : l'écran demande le dossier partagé au lieu de rester bloqué, refuse un dossier
 * introuvable, puis règle le dossier et l'espace s'ouvre en relisant les documents dans le partage.
 * Le dialogue natif est simulé comme dans documents-dossier-partage.spec.ts (`dialog.showOpenDialog`) ; il n'est pas éprouvé
 * ici, pas plus que Windows ni la jonction d'équipe par l'écran (couverte par l'essai d'intégration, faute de point de
 * synchronisation dans ce parcours).
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, noteMethod } from '../fixtures/documents/method';
import { launch, sandbox } from './app';
import { archiveInitiale } from './helpers/archive-initiale';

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

async function stubChoose(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, dir) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
  }, path);
}

test('poste neuf : la restauration demande le dossier des documents, refuse un dossier introuvable, puis ouvre l’espace sur le partage', async () => {
  const a = sandbox();
  const wsDir = join(a.workspaces, 'Espace partage');
  const share = join(a.root, 'partage');
  mkdirSync(share, { recursive: true });
  const archive = join(a.root, 'complete.zip');
  let documentId = '';

  // Poste d'origine : espace dont les documents sont dans le partage, puis sauvegarde (sans les documents).
  {
    const { app, page } = await launch(a);
    try {
      await page.getByLabel('Nom de l’Espace de travail').fill('Espace partage');
      await page.getByLabel('Dossier de l’Espace de travail').fill(wsDir);
      await page.locator('#ws-password').fill('essai-chiffrement');
      await page.locator('#ws-password2').fill('essai-chiffrement');
      await page.locator('#ws-remember').check();
      await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
      await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace partage');
      await api(page, 'methods.importDefinition', { definition: noteMethod() });
      const project = await api<{ id: string }>(page, 'projects.create', { name: 'Projet', methodKey: 'test.documents' });
      const template = writeDocx(join(a.root, 'Note.docx'));
      const t = await api<{ id: string; versions: { id: string }[] }>(page, 'documents.importTemplate', { sourcePath: template, name: 'Note', methodKey: 'test.documents', typeKey: 'note' });
      await api(page, 'documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS });
      await api(page, 'documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
      await api(page, 'documents.setFolder', { folderPath: share });
      const g = await api<{ document: { item: { id: string } } }>(page, 'documents.generate', { projectId: project.id, templateId: t.id, title: 'Note' });
      documentId = g.document.item.id;
      await archiveInitiale(page, archive);
    } finally {
      await app.close();
    }
  }
  expect(existsSync(join(share, documentId))).toBe(true);

  // Poste neuf : autres réglages, aucun espace, aucun dossier réglé.
  const b = sandbox();
  const { app, page } = await launch(b);
  try {
    await page.getByRole('button', { name: 'Restaurer une sauvegarde…' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Fichier de sauvegarde').fill(archive);
    await dialog.getByRole('button', { name: 'Vérifier la sauvegarde' }).click();
    // Sauvegarde sans clé jointe d'un espace chiffré (D-315) : le mot de passe de l'espace est demandé.
    await dialog.getByLabel('Mot de passe de l’Espace de travail sauvegardé').fill('essai-chiffrement');
    await dialog.getByRole('button', { name: 'Vérifier la sauvegarde' }).click();
    await expect(dialog.getByText('Sauvegarde valide.')).toBeVisible();
    await dialog.getByRole('radio', { name: 'À l’identique' }).check();

    // 1. Sans dossier : plus d'impasse, l'écran demande le dossier partagé (sans erreur affichée) et ne laisse rien créé.
    await dialog.getByRole('button', { name: 'Restaurer', exact: true }).click();
    const folder = dialog.getByLabel('Dossier des documents partagé de l’entreprise');
    await expect(folder).toBeVisible();
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: 'Restaurer', exact: true })).toBeDisabled();

    // 2. Dossier introuvable : refus en français, le dossier reste demandé.
    await folder.fill(join(b.root, 'absent'));
    await dialog.getByRole('button', { name: 'Restaurer', exact: true }).click();
    await expect(dialog.getByRole('alert')).toContainText('injoignable');
    await expect(dialog.getByRole('alert')).toContainText('Rien n’a été créé');
    await expect(folder).toBeVisible();

    // 3. Dossier partagé choisi (dialogue simulé) : restauration, puis ouverture de l'espace.
    await stubChoose(app, share);
    await dialog.getByRole('button', { name: 'Parcourir…' }).last().click();
    await expect(folder).toHaveValue(share);
    await dialog.getByRole('button', { name: 'Restaurer', exact: true }).click();
    await expect(dialog.getByRole('heading', { name: 'Espace de travail restauré' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Ouvrir l’Espace de travail restauré' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace partage');

    // 4. Les documents sont relus dans le partage ; aucun fichier de document dans l'espace restauré.
    const doc = await api<{ versions: { absolutePath: string; intact: boolean }[] }>(page, 'documents.get', { documentId });
    expect(doc.versions[0]!.absolutePath.startsWith(share)).toBe(true);
    expect(doc.versions[0]!.intact).toBe(true);
    const restoredDocs = join(b.workspaces, 'Espace partage (restauré)', 'files', 'documents');
    expect(existsSync(restoredDocs) ? readdirSync(restoredDocs).filter((n) => n === documentId) : []).toEqual([]);
    const state = await api<{ folder: string | null; status: string }>(page, 'documents.getFolder', {});
    expect(state).toMatchObject({ folder: share, status: 'reachable' });
  } finally {
    await app.close();
  }
});
