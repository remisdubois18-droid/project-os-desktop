/**
 * SM-19 (STU-5 b, ARB-E-06, ARB-R-16) — modèle de document dans l'application assemblée (Electron réel). Parcours : méthode de test
 * au format 2 et modèle publié, copie de la méthode, projet passé à la copie ; à l'écran, « Générer un document » propose le modèle
 * d'origine et dit « Modèle de la méthode d’origine « … » », la génération réussit ; dans le Studio, la fiche d'un document attendu
 * propose « Modèle de document » et le lien se pose et se retire, sans que la définition de méthode bouge. Aucune clé à l'écran.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { Binding } from '../../src/core/contracts/api/documents';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { NOTE_BINDINGS } from '../fixtures/documents/method';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { methodeV2, NOTE_METHOD_KEY } from '../helpers/sm19-modeles';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ajouterDocument } from './helpers/documents';

type Json = Record<string, any>;
async function api<T = Json>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

test('modèle d’origine à la génération après une copie ; modèle d’un document attendu dans le Studio', async () => {
  const s = sandbox();
  const { page } = await launch(s);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.getByLabel('Nom de l’Espace de travail').fill('Modèles');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Modèles'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Modèles');

  // Méthode au format 2, modèle publié, copie, projet passé à la copie (par l'API : ce n'est pas l'objet du parcours).
  await api(page, 'methods.importDefinition', { definition: methodeV2() });
  const modele = writeDocx(join(s.root, 'Note de lancement.docx'));
  const t = await api(page, 'documents.importTemplate', { sourcePath: modele, name: 'Note de lancement', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await api(page, 'documents.setBindings', { versionId: t.versions[0].id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await api(page, 'documents.publishTemplateVersion', { versionId: t.versions[0].id });
  const copie = await api(page, 'methods.createDraft', { from: { key: NOTE_METHOD_KEY, version: '1.0.0' }, key: 'user.copie_modeles', name: 'Copie des modèles' });
  await api(page, 'methods.publish', { key: 'user.copie_modeles', version: copie.version });
  const projet = await api(page, 'projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser l’intranet' } });
  const courant = (await api(page, 'projects.get', { id: projet.id })).project;
  await api(page, 'projects.migrate', { id: projet.id, rev: courant.rev, toVersion: copie.version, toKey: 'user.copie_modeles' });

  // 1. Génération : le modèle de la méthode d'origine est proposé et la phrase le dit.
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Refonte intranet');
  await ongletProjet(page, 'Documents', { exact: true });
  await ajouterDocument(page, 'Générer un document');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Modèle')).toContainText('Note de lancement');
  await expect(dialog.locator('[data-template-origin]')).toHaveText('Modèle de la méthode d’origine « Méthode de test documentaire »');
  expect(await dialog.innerText()).not.toMatch(/user\.copie_modeles|test\.documents/);
  await dialog.getByRole('button', { name: 'Générer' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.documents-document[data-document-ref="N-1"]')).toBeVisible();

  // 2. Studio : « Modèle de document » sur la fiche d'un document attendu ; le lien se pose et se retire.
  const brouillon = await api(page, 'methods.createDraft', { from: { key: NOTE_METHOD_KEY, version: '1.0.0' }, version: '1.1.0' });
  const definitionAvant = JSON.stringify((await api(page, 'methods.get', { key: NOTE_METHOD_KEY, version: brouillon.version })).definition);
  await rubrique(page, 'Méthodes');
  await page.locator(`tr[data-method="${NOTE_METHOD_KEY}@1.1.0"]`).getByRole('button', { name: /Modifier/ }).click();
  // D-763 : le document de la fin du projet a sa case dans le schéma, même dans une méthode sans étape.
  await page.getByRole('region', { name: 'Frise des étapes' }).locator('.studio-map-card').filter({ hasText: 'Note de lancement' }).click();
  const liste = page.getByLabel('Modèle de document du document « Note de lancement »');
  await expect(liste).toBeVisible();
  await liste.selectOption({ label: 'Note de lancement' });
  await expect.poll(async () => (await api<Json[]>(page, 'documents.listTemplates', {}))[0]?.deliverables).toEqual(['doc_note']);
  expect(JSON.stringify((await api(page, 'methods.get', { key: NOTE_METHOD_KEY, version: '1.1.0' })).definition)).toBe(definitionAvant);
  await liste.selectOption({ label: 'Aucun' });
  await expect.poll(async () => (await api<Json[]>(page, 'documents.listTemplates', {}))[0]?.deliverables ?? []).toEqual([]);
  expect(await page.locator('.studio-step-deliverables').first().innerText()).not.toMatch(/\bdoc_[a-z]+|\btpl-|[0-9a-f]{8}-[0-9a-f]{4}-/);
  expect(await page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')).toBe(true);
});
