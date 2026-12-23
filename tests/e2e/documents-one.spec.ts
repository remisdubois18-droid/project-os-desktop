/** Vrai composant ONE : import par le parcours Documents, erreurs, aperçu F1, recherche et relance. */
import { expect, test, type Page } from '@playwright/test';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { DocumentDetail } from '../../src/core/contracts/api/documents';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { MOTIF_LECTEUR_ONE, lecteurOnePret } from '../helpers/exigence-composants.mjs';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { versionLue } from './helpers/magasin';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(async ([method, params]) => {
    const result = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(method as never, params as never);
    if (!result.ok) throw new Error(result.error.message);
    return result.data as T;
  }, [method, params] as const);
}

test('ONE réel : import de dossier, refus, pages et pertes visibles, original et recherche après relance', async () => {
  test.skip(process.platform !== 'linux' || process.arch !== 'x64', 'Le composant ONE de ce parcours n’est qualifié que sous Linux x64.');
  // US-025 (même garde que tests/integration/documents-one.test.ts) : lecteur non préparé (clone propre), le parcours s'ignore
  // avec son motif ; PROJECT_OS_REQUIRE_ONE=1 (vérification qui l'a construit) le fait échouer à la place. Le lecteur doit
  // être construit AVANT l'application (`node scripts/build.mjs`), qui en embarque l'empreinte de confiance.
  test.skip(!lecteurOnePret(), MOTIF_LECTEUR_ONE);
  const s = sandbox(), directory = join(s.root, 'Notes fictives');
  mkdirSync(directory);
  const source = resolve('tests/fixtures/formats/one/multipage.one');
  const original = readFileSync(source);
  copyFileSync(source, join(directory, 'Carnet fictif.one'));
  writeFileSync(join(directory, 'Section cassée.one'), original.subarray(0, 100));
  let { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace OneNote fictif');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace OneNote fictif'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
    await api(page, 'methods.importDefinition', { definition: noteMethod() });
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Carnets du projet', methodKey: NOTE_METHOD_KEY });
    const status = await api<{ available: boolean; message: string }>(page, 'documents.oneStatus', { refresh: true });
    expect(status.available, status.message).toBe(true);
    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await rubrique(nav, 'Projets');
    await ouvrirProjet(page, 'Carnets du projet');
    await ongletProjet(page, 'Imports', { exact: true });
    await page.getByRole('button', { name: 'Importer des documents…' }).click();
    await page.getByRole('textbox', { name: /^Dossier/ }).fill(directory);
    await page.getByRole('button', { name: 'Lister les fichiers' }).click();
    await expect(page.getByLabel('Importer Carnet fictif.one')).toBeChecked();
    await page.getByRole('button', { name: 'Importer 2 documents' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'document importé' })).toHaveText('1 document importé, 0 ignoré, 1 en erreur.');
    await expect(page.locator('.imports-report')).toContainText('illisible');
    await page.getByRole('button', { name: 'Voir les documents' }).click();
    await page.locator('.documents-row[data-item-ref="N-1"]').click();
    const document = page.locator('.documents-document[data-document-ref="N-1"]');
    await expect(document).toContainText('Original entier conservé');
    await document.locator('tr[data-version="1"]').getByRole('button', { name: 'Aperçu du texte' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Page 1', exact: true })).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Page 2', exact: true })).toBeVisible();
    await expect(dialog.getByRole('region', { name: 'Page 1' })).toContainText('Élève, café, Ω, 日本語, 😀.');
    await expect(dialog.getByRole('region', { name: 'Page 1' })).toContainText('<script>Texte littéral</script>');
    await expect(dialog.locator('.documents-preview script')).toHaveCount(0);
    await expect(dialog.getByRole('list', { name: 'Limites de la lecture OneNote' })).toContainText('Mise en forme du texte non reproduite');
    await shot(page, 'one-docs-pages-pertes');
    await dialog.getByRole('button', { name: 'Fermer', exact: true }).first().click();
    await page.getByLabel('Rechercher (titre, statut, texte)').fill('日本語');
    await expect(page.locator('.documents-row')).toHaveCount(1);
    const docs = await api<{ item: { id: string } }[]>(page, 'documents.list', { projectId: project.id });
    expect(docs).toHaveLength(1);
    const saved = await api<DocumentDetail>(page, 'documents.get', { documentId: docs[0]!.item.id });
    expect(readFileSync(await versionLue(page, saved.versions[0]!))).toEqual(original);
    expect(readFileSync(source)).toEqual(original);
    await app.close();
    ({ app, page } = await launch(s));
    await ouvrirProjet(page, 'Carnets du projet');
    await ongletProjet(page, 'Documents', { exact: true });
    await page.getByLabel('Rechercher (titre, statut, texte)').fill('Deuxième page');
    await expect(page.locator('.documents-row[data-item-ref="N-1"]')).toBeVisible();
    const reopened = await api<DocumentDetail>(page, 'documents.get', { documentId: saved.item.id });
    expect(readFileSync(await versionLue(page, reopened.versions[0]!))).toEqual(original);
    expect(reopened.versions[0]!.note).toBe(saved.versions[0]!.note);
  } finally { await app.close(); }
});
