import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { writeFakeConverter } from '../fixtures/formats/fake-converter';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';

import { autresGestes } from './helpers/autres-gestes';
import { plusVersion } from './helpers/documents-gestes';
async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(async ([m, p]) => {
    const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
    if (!r.ok) throw new Error(r.error.message);
    return r.data as T;
  }, [method, params] as const);
}

test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'convertisseur de test réservé au développement ; essai réel de conversion distinct');
test('audit formats : export Office depuis la version et avertissement MPP visible sans ouvrir les détails', async () => {
  const s = sandbox();
  const oldConverter = process.env['PROJECT_OS_CONVERTER'];
  const oldOutput = process.env['FAKE_CONVERTER_OUTPUT_DIR'];
  process.env['PROJECT_OS_CONVERTER'] = writeFakeConverter(s.root);
  process.env['FAKE_CONVERTER_OUTPUT_DIR'] = join(CORPUS_DIR, 'exports-office');
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Audit formats');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Audit formats'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Audit formats');
    await api(page, 'methods.importDefinition', { definition: noteMethod() });
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Projet fictif formats', code: 'F', methodKey: 'test.documents' });
    await api(page, 'documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: join(CORPUS_DIR, 'texte/note.docx'), title: 'Note à exporter' });
    const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
    await rubrique(nav, 'Projets');
    await ouvrirProjet(page, 'Projet fictif formats');
    await ongletProjet(page, 'Documents', { exact: true });
    await page.locator('.documents-row[data-item-ref="N-1"]').click();
    const destination = join(s.root, 'copie.dot');
    await app.evaluate(({ dialog }, filePath) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath }); }, destination);
    await plusVersion(page, 1);
    await page.getByRole('button', { name: 'Exporter la version 1 dans un autre format', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Exporter la version 1' });
    await expect(dialog).toContainText('La conversion peut modifier la mise en page');
    await dialog.getByLabel('Format de destination').selectOption('dot');
    await dialog.getByRole('button', { name: 'Choisir l’emplacement…' }).click();
    await expect(dialog).toBeHidden();
    expect(readFileSync(destination)).toEqual(readFileSync(join(CORPUS_DIR, 'exports-office/source.dot')));
    await expect(page.locator('.documents-document tr[data-version]')).toHaveCount(1);
    await rubrique(nav, 'Types de fichiers lus');
    await autresGestes(page, 'Tous les formats et leur détail');
    const cell = page.locator('.documents-formats-table tr[data-format="mpp"][data-module="imports"] td[data-operation="import"]');
    await expect(cell).toContainText('partiellement pris en charge');
    // IMP-MPP (D-253) : l'avertissement dit que le MPP binaire demande le lecteur facultatif préparé sur le poste.
    await expect(cell).toContainText('MPP binaire seulement avec le lecteur facultatif');
    await expect(cell.getByText('MPX et XML de projet ; MPP binaire seulement avec le lecteur facultatif préparé sur le poste (MPXJ 16.11.0, Java 21)')).toBeVisible();
  } finally {
    await app.close();
    if (oldConverter === undefined) delete process.env['PROJECT_OS_CONVERTER']; else process.env['PROJECT_OS_CONVERTER'] = oldConverter;
    if (oldOutput === undefined) delete process.env['FAKE_CONVERTER_OUTPUT_DIR']; else process.env['FAKE_CONVERTER_OUTPUT_DIR'] = oldOutput;
  }
});
