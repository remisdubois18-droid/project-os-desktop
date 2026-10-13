/** Real Electron and official offline XLSB worker. Only the native destination dialog is answered by the harness. */
import { expect, test, type Page } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { ApiResult } from '../../src/core/contracts/api';
import { ZipReader } from '../../src/backend/util/zip';
import { sha256 } from '../../src/backend/util/hash';
import { simpleSheet, xlsbFixture } from '../../scripts/sheetjs/fixtures';
import { noteMethod } from '../fixtures/documents/method';
import { launch, sandbox, shot } from './app';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(async ([m, p]) => {
    const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
    if (!r.ok) throw new Error(`${r.error.code}: ${r.error.message}`);
    return r.data as T;
  }, [method, params] as const);
}

test('XLSB: explicit losses, cancellation, real offline export and formula refusal preserve the original', async () => {
  const s = sandbox(), { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace XLSB fictif');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'XLSB'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace XLSB fictif');
    await api(page, 'methods.importDefinition', { definition: noteMethod() });
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Projet XLSB fictif', code: 'XB', methodKey: 'test.documents' });
    const sourcePath = join(s.root, 'source.xlsx'), formulaPath = join(s.root, 'formula.xlsx');
    writeFileSync(sourcePath, xlsbFixture());
    writeFileSync(formulaPath, xlsbFixture({ sheets: 1, sheet: simpleSheet('<c r="A1"><f>1+1</f><v>2</v></c>') }));
    const document = await api<ApiResult<'documents.importFile'>>(page, 'documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath, title: 'Classeur fictif' });
    const formula = await api<ApiResult<'documents.importFile'>>(page, 'documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: formulaPath, title: 'Formules fictives' });
    const versionPath = document.versions[0]!.absolutePath, originalHash = sha256(readFileSync(versionPath));
    const formulaVersion = formula.versions[0]!.absolutePath, formulaHash = sha256(readFileSync(formulaVersion));
    const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
    await nav.getByRole('button', { name: 'Projets', exact: true }).click();
    await page.getByRole('button', { name: 'Projet XLSB fictif', exact: true }).first().click();
    await page.getByRole('tab', { name: 'Documents', exact: true }).click();
    await page.locator('.documents-row[data-item-ref="N-1"]').click();
    const exportButton = page.getByRole('button', { name: 'Exporter la version 1 dans un autre format', exact: true });
    const dialog = page.getByRole('dialog', { name: 'Exporter la version 1', exact: true });
    const choose = dialog.getByRole('button', { name: 'Choisir l’emplacement…', exact: true });
    const consent = dialog.getByLabel('J’accepte ces limites pour cette copie XLSB.');
    await exportButton.click();
    await dialog.getByLabel('Format de destination').selectOption('xlsb');
    await expect(dialog).toContainText('Les formules, plages nommées, protections et fonctions complexes sont refusées');
    await expect(dialog).toContainText('l’ouverture dans Excel n’est pas qualifiée');
    await expect(choose).toBeDisabled();
    await shot(page, 'xlsb-losses-before-export');
    await dialog.getByRole('button', { name: 'Annuler', exact: true }).click();
    const destination = join(s.root, 'copie.xlsb'); expect(existsSync(destination)).toBe(false);

    await exportButton.click();
    await expect(consent).not.toBeChecked();
    await consent.check();
    await app.evaluate(({ dialog }) => { dialog.showSaveDialog = async () => ({ canceled: true, filePath: '' }); });
    await choose.click(); await expect(dialog).toBeVisible(); expect(existsSync(destination)).toBe(false);
    await app.evaluate(({ dialog }, filePath) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath }); }, destination);
    await choose.click();
    await expect(dialog).toBeHidden({ timeout: 40_000 });
    await expect(page.getByText(/Version 1 exportée par SheetJS CE 0.20.3/)).toBeVisible();
    const zip = ZipReader.open(destination);
    try { expect(zip.entries.map(entry => entry.name)).toContain('xl/workbook.bin'); }
    finally { zip.close(); }
    await expect(page.locator('.documents-document tr[data-version]')).toHaveCount(1);
    expect(sha256(readFileSync(versionPath))).toBe(originalHash);
    await shot(page, 'xlsb-real-export-completed');

    // A new copy needs a new acknowledgement; the existing destination replacement is separately confirmed.
    await exportButton.click(); await expect(consent).not.toBeChecked(); await expect(choose).toBeDisabled();
    await consent.check(); await choose.click();
    await expect(dialog).toBeHidden({ timeout: 40_000 });
    await expect(page.getByText(/SheetJS CE 0.20.3.*fichier existant remplacé/)).toBeVisible();
    expect(sha256(readFileSync(versionPath))).toBe(originalHash);

    // The exact same path/confirmation cannot turn unsupported formulas into a successful value-only export.
    await page.getByRole('tab', { name: 'Documents', exact: true }).click();
    await page.locator('.documents-row[data-item-ref="N-2"]').click();
    const destinationHash = sha256(readFileSync(destination));
    await exportButton.click(); await dialog.getByLabel('Format de destination').selectOption('xlsb');
    await consent.check(); await choose.click();
    // The refusal must be readable inside the modal, not hidden behind its overlay in the document page.
    await expect(dialog.getByText(/Export XLSB refusé.*formules/)).toBeVisible({ timeout: 40_000 });
    await expect(dialog).toBeVisible();
    expect(sha256(readFileSync(destination))).toBe(destinationHash);
    expect(sha256(readFileSync(formulaVersion))).toBe(formulaHash);
    expect((await api<ApiResult<'documents.get'>>(page, 'documents.get', { documentId: formula.item.id })).versions).toHaveLength(1);
    await shot(page, 'xlsb-formulas-explicit-refusal');
  } finally { await app.close(); }
});
