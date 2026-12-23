/**
 * Écart EC-21 (réponse D-8) dans l'application assemblée : un projet migré vers une version de méthode dont le type
 * « Document » a perdu son trait garde l'onglet « Documents » et y retrouve ses documents ; un projet sans document
 * sur cette version ne l'a pas.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { documentsSimpleMethod } from '../fixtures/example-methods';
import { launch, sandbox, shot } from './app';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet, ongletsProjet } from './helpers/onglets-projet';

test('onglet « Documents » conservé pour un projet qui a des documents, même si la méthode ne les gère plus', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Données de module');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Donnees'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const def = documentsSimpleMethod();
  const next: MethodDefinition = {
    ...def,
    version: '1.1.0',
    objectTypes: def.objectTypes.map((t) => (t.key === 'document' ? { ...t, traits: t.traits.filter((x) => x !== 'document') } : t)),
  };
  const source = writeDocx(join(s.root, 'note-existante.docx'));
  // Préparation par l'API réelle : projet avec un document, puis migration explicite vers la version sans trait.
  await page.evaluate(
    async ({ def, next, source }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const call = async <T,>(method: string, params: unknown): Promise<T> => {
        const r = await b.invoke(method as never, params as never);
        if (!r.ok) throw new Error(r.error.message);
        return r.data as T;
      };
      await call('methods.importDefinition', { definition: def });
      await call('methods.importDefinition', { definition: next });
      const archives = await call<{ id: string; rev: number }>('projects.create', { name: 'Archives', methodKey: def.key, methodVersion: '1.0.0' });
      await call('documents.importFile', { projectId: archives.id, typeKey: 'document', sourcePath: source, title: 'Note existante' });
      const current = await call<{ project: { rev: number } }>('projects.get', { id: archives.id });
      await call('projects.migrate', { id: archives.id, rev: current.project.rev, toVersion: '1.1.0' });
      await call('projects.create', { name: 'Sans document', methodKey: def.key, methodVersion: '1.1.0' });
    },
    { def, next, source },
  );

  await page.reload();
  await ouvrirProjet(page, 'Archives');
  await expect.poll(async () => (await ongletsProjet(page)).flatMap((f) => f.onglets)).toContain('Documents');
  await ongletProjet(page, 'Documents', { exact: true });
  await expect(page.getByText('Note existante').first()).toBeVisible();
  await shot(page, 'ec21-documents-conserves');

  await ouvrirProjet(page, 'Sans document');
  await expect.poll(async () => (await ongletsProjet(page)).flatMap((f) => f.onglets).join('\n')).toContain('Fiche projet');
  await expect.poll(async () => (await ongletsProjet(page)).flatMap((f) => f.onglets)).not.toContain('Documents');
  await app.close();
});
