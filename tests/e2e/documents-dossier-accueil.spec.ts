/**
 * P4D (UC-02, UC-27 ; décision D-33) — accueil : un espace déjà présent sur ce poste, dont les documents sont dans le dossier
 * partagé de l'entreprise (non réglé ici), s'ouvre par l'invite « Les documents de cet espace sont-ils dans un dossier partagé
 * de l'entreprise ? » au lieu de l'impasse : dossier qui ne contient pas les documents refusé, puis dossier choisi, espace ouvert.
 * Le dialogue natif est simulé comme dans documents-dossier-poste-neuf.spec.ts (`dialog.showOpenDialog`) ; il n'est pas éprouvé
 * ici, pas plus que Windows ni un vrai lecteur réseau.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, noteMethod } from '../fixtures/documents/method';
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

async function stubChoose(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, dir) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
  }, path);
}

test('accueil : l’espace dont les documents sont dans un dossier partagé non réglé s’ouvre par l’invite du dossier des documents', async () => {
  const a = sandbox();
  const wsDir = join(a.workspaces, 'Espace partage');
  const share = join(a.root, 'partage');
  mkdirSync(share, { recursive: true });
  let documentId = '';

  // Poste d'origine : espace dont les documents sont rangés dans le dossier partagé.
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
    } finally {
      await app.close();
    }
  }
  expect(existsSync(join(share, documentId))).toBe(true);

  // Autre poste : autres réglages, dossier partagé non réglé ; l'espace est ouvert depuis l'accueil.
  const b = sandbox();
  const elsewhere = join(b.root, 'autre-partage');
  mkdirSync(elsewhere, { recursive: true });
  const { app, page } = await launch(b);
  try {
    await page.getByLabel('Chemin d’un Espace de travail existant').fill(wsDir);
    await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
    // Espace chiffré venu d'un autre poste (D-315) : mot de passe de l'espace d'abord, puis l'invite du dossier.
    const keyPrompt = page.locator('[data-workspace-key-prompt]');
    await keyPrompt.getByLabel('Mot de passe de l’Espace de travail').fill('essai-chiffrement');
    await keyPrompt.getByRole('button', { name: 'Ouvrir l’Espace de travail' }).click();

    // 1. Plus d'impasse : l'invite remplace le message d'erreur, qui reste lisible à part.
    const prompt = page.getByRole('region', { name: 'Les documents de cet Espace de travail sont-ils dans un dossier partagé de l’entreprise ?' });
    await expect(prompt).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await prompt.getByText('Message d’origine').click();
    await expect(prompt.getByRole('alert')).toContainText('absent');
    const folder = prompt.getByLabel('Dossier des documents partagé de l’entreprise');

    // 2. Dossier qui ne contient pas les documents de l'espace : refus en français, rien n'est réglé, l'invite reste.
    await folder.fill(elsewhere);
    await prompt.getByRole('button', { name: 'Ouvrir l’Espace de travail avec ce dossier' }).click();
    await expect(page.getByRole('alert').first()).toContainText('ne contient pas les documents de cet Espace de travail');
    await expect(prompt).toBeVisible();

    // 3. Dossier partagé choisi (dialogue simulé) : l'espace s'ouvre.
    await stubChoose(app, share);
    await prompt.getByRole('button', { name: 'Parcourir…' }).click();
    await expect(folder).toHaveValue(share);
    await prompt.getByRole('button', { name: 'Ouvrir l’Espace de travail avec ce dossier' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace partage');

    // 4. Les documents sont relus dans le partage, qui est réglé pour ce poste.
    const doc = await api<{ versions: { absolutePath: string; intact: boolean }[] }>(page, 'documents.get', { documentId });
    expect(doc.versions[0]!.absolutePath.startsWith(share)).toBe(true);
    expect(doc.versions[0]!.intact).toBe(true);
    const state = await api<{ folder: string | null; status: string }>(page, 'documents.getFolder', {});
    expect(state).toMatchObject({ folder: share, status: 'reachable' });
  } finally {
    await app.close();
  }
});
