/** Real Electron and official offline XLSB worker. Only the native destination dialog is answered by the harness. */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { ApiResult } from '../../src/core/contracts/api';
import { ZipReader } from '../../src/backend/util/zip';
import { sha256 } from '../../src/backend/util/hash';
import { simpleSheet, xlsbFixture } from '../../scripts/sheetjs/fixtures';
import { noteMethod } from '../fixtures/documents/method';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { plusVersion } from './helpers/documents-gestes';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(async ([m, p]) => {
    const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
    if (!r.ok) throw new Error(`${r.error.code}: ${r.error.message}`);
    return r.data as T;
  }, [method, params] as const);
}

/**
 * Dossiers de travail de l'export XLSB (`project-os-xlsb-*`, copie de la source, moteur, résultat) dans le dossier
 * temporaire, que l'application hérite de ce test (`scripts/run-e2e.mjs` en donne un propre au passage ; un parcours à la
 * fois).
 */
const workDirectories = (): Set<string> => new Set(readdirSync(tmpdir()).filter((name) => name.startsWith('project-os-xlsb-')));
const leftSince = (before: Set<string>): string[] => [...workDirectories()].filter((name) => !before.has(name));
/** Nom, taille et attribut lecture seule de chaque fichier d'un dossier de travail resté en place. */
const inventory = (names: string[]): string => names.map((name) => {
  const directory = join(tmpdir(), name);
  try {
    return `${name} [${readdirSync(directory).map((file) => { const st = statSync(join(directory, file)); return `${file} ${st.size} o${st.mode & 0o200 ? '' : ' lecture seule'}`; }).join(', ')}]`;
  } catch (error) { return `${name} [illisible : ${(error as NodeJS.ErrnoException).code ?? String(error)}]`; }
}).join(' ; ') || 'aucun';
const oneLine = (text: string, max: number): string => text.replace(/\s+/g, ' ').trim().slice(0, max);
/** Lignes de journal de Chromium (`[pid(:tid):MMJJ/HHMMSS.µs:NIVEAU:fichier(ligne)]`), écartées du diagnostic. */
const CHROMIUM_LOG = /^\s*\[\d+(?::\d+)?:\d{4}\/\d{6}(?:\.\d+)?:[A-Z]+:/;
/** Sorties du processus principal, bornées : l'erreur `[api]` d'un export qui échoue n'est écrite que là. */
function followMainLog(app: ElectronApplication): string[] {
  const log: string[] = [];
  for (const stream of [app.process().stdout, app.process().stderr]) stream?.on('data', (chunk: Buffer) => { log.push(String(chunk)); if (log.length > 200) log.shift(); });
  return log;
}

/**
 * Fin d'un export XLSB réussi : la fenêtre se ferme ET le dossier de travail a été retiré. Ce retrait n'est éprouvé
 * qu'ici sous le Node d'Electron : les essais unitaires et d'intégration (`readdirSync(root)`) tournent sous `node`.
 * Constat Windows du 2026-10-15 (windows-2022) : fenêtre « toujours visible après 40 s ». Cause probable, établie par les
 * sources et non vérifiée sous Windows : les entrées du dossier de travail sont écrites en 0o400 (`xlsb.ts`), soit
 * l'attribut lecture seule sous Windows, et le `rmSync` du processus principal (Node d'Electron, lié à libc++) ne lève pas
 * cet attribut, là où `node` (STL de Microsoft) le fait ; l'erreur du `finally` remplaçait le résultat (« Erreur interne
 * inattendue ») et laissait le verrou `running` armé. Corrigé par `runInWorkDirectory` (`util/files.ts` : `fs.promises.rm`
 * avec reprises, retrait avant le retour, échec final en avertissement ; tests/unit/documents-xlsb-cleanup.test.ts imite
 * ce refus). Un dossier resté en place fait toujours échouer ce parcours, avertissement ou non. En cas d'échec, l'erreur
 * rapporte sur UNE ligne (l'extrait borné du journal de recette ne garde que la première ligne d'une erreur) le bandeau
 * de la fenêtre, la dernière erreur `[api]` de l'application et les dossiers de travail restés en place. Rien n'est
 * toléré : attente de 40 s et assertions inchangées.
 */
async function expectExportDone(dialog: Locator, log: string[], before: Set<string>): Promise<void> {
  try { await expect(dialog).toBeHidden({ timeout: 40_000 }); }
  catch (cause) {
    const banner = await dialog.getByRole('alert').allInnerTexts().then((texts) => texts.join(' | '), () => '(illisible)');
    const text = log.join('').split(/\r?\n/).filter((line) => line.trim() && !CHROMIUM_LOG.test(line)).join(' ');
    const failure = text.lastIndexOf('[api]');
    throw new Error(`Export XLSB : fenêtre toujours ouverte après 40 s. Bandeau : « ${oneLine(banner, 300) || 'aucun'} ». Journal de l’application : « ${oneLine(failure >= 0 ? text.slice(failure) : text.slice(-500), 500) || 'rien'} ». Dossiers de travail restés : ${inventory(leftSince(before))}.`, { cause });
  }
  expect(leftSince(before), `dossier de travail XLSB resté dans le dossier temporaire : ${inventory(leftSince(before))}`).toEqual([]);
}

test('XLSB: explicit losses, cancellation, real offline export and formula refusal preserve the original', async () => {
  const s = sandbox(), { app, page } = await launch(s);
  const mainLog = followMainLog(app);
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace XLSB fictif');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'XLSB'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace XLSB fictif');
    await api(page, 'methods.importDefinition', { definition: noteMethod() });
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Projet XLSB fictif', code: 'XB', methodKey: 'test.documents' });
    const sourcePath = join(s.root, 'source.xlsx'), formulaPath = join(s.root, 'formula.xlsx'), numbersPath = join(s.root, 'numbers.xlsx');
    writeFileSync(sourcePath, xlsbFixture());
    writeFileSync(formulaPath, xlsbFixture({ sheets: 1, sheet: simpleSheet('<c r="A1"><f>1+1</f><v>2</v></c>') }));
    // Accepté à l'inspection, refusé par le moteur à la relecture (2^53 - 1) : refus APRÈS la copie privée.
    writeFileSync(numbersPath, xlsbFixture({ sheets: 1, sheet: simpleSheet('<c r="A1"><v>9007199254740991</v></c>') }));
    const document = await api<ApiResult<'documents.importFile'>>(page, 'documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath, title: 'Classeur fictif' });
    const formula = await api<ApiResult<'documents.importFile'>>(page, 'documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: formulaPath, title: 'Formules fictives' });
    const numbers = await api<ApiResult<'documents.importFile'>>(page, 'documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: numbersPath, title: 'Nombres fictifs' });
    const versionPath = document.versions[0]!.absolutePath, originalHash = sha256(readFileSync(versionPath));
    const formulaVersion = formula.versions[0]!.absolutePath, formulaHash = sha256(readFileSync(formulaVersion));
    const numbersVersion = numbers.versions[0]!.absolutePath, numbersHash = sha256(readFileSync(numbersVersion));
    const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
    await rubrique(nav, 'Projets');
    await ouvrirProjet(page, 'Projet XLSB fictif', { exact: true });
    await ongletProjet(page, 'Documents', { exact: true });
    await page.locator('.documents-row[data-item-ref="N-1"]').click();
    await plusVersion(page, 1);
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
    let before = workDirectories();
    await choose.click();
    await expectExportDone(dialog, mainLog, before);
    await expect(page.getByText(/Version 1 exportée par SheetJS CE 0.20.3/)).toBeVisible();
    const zip = ZipReader.open(destination);
    try { expect(zip.entries.map(entry => entry.name)).toContain('xl/workbook.bin'); }
    finally { zip.close(); }
    await expect(page.locator('.documents-document tr[data-version]')).toHaveCount(1);
    expect(sha256(readFileSync(versionPath))).toBe(originalHash);
    await shot(page, 'xlsb-real-export-completed');

    // A new copy needs a new acknowledgement; the existing destination replacement is separately confirmed.
    await exportButton.click(); await expect(consent).not.toBeChecked(); await expect(choose).toBeDisabled();
    before = workDirectories(); await consent.check(); await choose.click();
    await expectExportDone(dialog, mainLog, before);
    await expect(page.getByText(/SheetJS CE 0.20.3.*fichier existant remplacé/)).toBeVisible();
    expect(sha256(readFileSync(versionPath))).toBe(originalHash);

    // The exact same path/confirmation cannot turn unsupported formulas into a successful value-only export.
    await ongletProjet(page, 'Documents', { exact: true });
    await page.locator('.documents-row[data-item-ref="N-2"]').click();
    await plusVersion(page, 1);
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

    // Refus du moteur APRÈS la copie privée (dossier de travail créé et rempli en lecture seule, moteur lancé) : le
    // dossier est retiré avant que le refus ne s'affiche. Les formules ci-dessus sont refusées à l'inspection, avant toute
    // copie : seul ce refus-ci éprouve le retrait sur le chemin d'échec.
    await dialog.getByRole('button', { name: 'Annuler', exact: true }).click(); await expect(dialog).toBeHidden();
    await ongletProjet(page, 'Documents', { exact: true });
    await page.locator('.documents-row[data-item-ref="N-3"]').click();
    await plusVersion(page, 1);
    await exportButton.click(); await dialog.getByLabel('Format de destination').selectOption('xlsb');
    before = workDirectories(); await consent.check(); await choose.click();
    await expect(dialog.getByText(/Export XLSB refusé.*(valeur|numérique)/)).toBeVisible({ timeout: 40_000 });
    await expect(dialog).toBeVisible();
    expect(leftSince(before), `refus après copie : dossier de travail XLSB resté : ${inventory(leftSince(before))}`).toEqual([]);
    expect(sha256(readFileSync(destination))).toBe(destinationHash);
    expect(sha256(readFileSync(numbersVersion))).toBe(numbersHash);
    expect((await api<ApiResult<'documents.get'>>(page, 'documents.get', { documentId: numbers.item.id })).versions).toHaveLength(1);
  } finally { await app.close(); }
});
