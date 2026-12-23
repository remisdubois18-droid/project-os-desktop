/**
 * Chantier L, relance 2 de la mission 3 (revue `docs/chantiers/controle/revues/2026-09-29-moment-C-relance1-mission3-L.md`)
 * par l'API réelle : R1-L-1 (export `.xlsx` et `.ods` d'une vue au libellé piégé : chaque partie bien formée), R1-L-4
 * (coupe à 32 767 sans séparer une paire de substitution), R1-L-7 (export d'un modèle sans anonymisation vers un
 * dossier absent), R1-L-10 (modèle `.docm` sans type à macros, importé sous l'ancienne règle : génération refusée avec
 * un message clair).
 */
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { sha256 } from '../../src/backend/util/hash';
import type { Binding } from '../../src/core/contracts/api/documents';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { hasXml10ForbiddenChar, parseXml } from '../../src/core/documents/xml';
import { readSheet } from '../../src/core/imports/xlsx';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { openWorkspaceDb, testEnv, type TestEnv } from '../helpers/backend';
import { copyFileSync, existsSync, readFileSync } from '../../src/backend/util/fs';

let env: TestEnv;
let app: BackendApp;
let wsDir: string;
let projectId: string;
const bindings = NOTE_BINDINGS as unknown as Binding[];

function method(): MethodDefinition {
  const def = noteMethod();
  // Libellé piégé : saut de ligne manuel (U+000B) et contrôle (U+0001), acceptés par le schéma des libellés.
  def.views.push({ key: 'piege', label: 'Vue\u000Bpiégée\u0001X', kind: 'list', typeKeys: ['action'], columns: ['ref', 'title', 'description'] });
  return def;
}

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  wsDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  await app.call('methods.importDefinition', { definition: method() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY })).id;
});
afterEach(() => env.cleanup());

describe('R1-L-1 : libellé de vue piégé, chaque partie de l’export bien formée', () => {
  it.each(['xlsx', 'ods'] as const)('export .%s : aucune partie avec un caractère interdit par XML 1.0 ; nom de feuille nettoyé (formats:%s:export)', async (format) => {
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Action', fields: {} });
    const target = join(env.root, `piege.${format}`);
    await app.call('documents.exportView', { projectId, viewKey: 'piege', format, targetPath: target });
    const parts = zipEntries(target).filter((e) => /\.(xml|rels)$/.test(e.name) || e.name === '[Content_Types].xml');
    expect(parts.length).toBeGreaterThan(2);
    for (const e of parts) {
      const text = e.data.toString('utf8');
      expect(hasXml10ForbiddenChar(text), e.name).toBe(false);
      expect(() => parseXml(text), e.name).not.toThrow();
    }
    const naming = format === 'xlsx' ? zipEntries(target).find((e) => e.name === 'xl/workbook.xml')! : zipEntries(target).find((e) => e.name === 'content.xml')!;
    expect(naming.data.toString('utf8')).toContain(format === 'xlsx' ? 'name="Vue piégéeX"' : 'table:name="Vue piégéeX"');
  });
});

describe('R1-L-4 : coupe à 32 767 sans séparer une paire de substitution', () => {
  it('32 766 « a » puis un émoji : cellule .xlsx de 32 766 caractères, sans U+FFFD (formats:xlsx:export)', async () => {
    const value = `${'a'.repeat(32_766)}\u{1F600}suite`;
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Longue', fields: { description: value } });
    const target = join(env.root, 'emoji.xlsx');
    const r = await app.call('documents.exportView', { projectId, viewKey: 'piege', format: 'xlsx', targetPath: target });
    expect(r.truncated).toBe(1);
    const sheet = zipEntries(target).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
    const cell = readSheet(sheet, [], new Set(), false).records.flatMap((x) => x.cells).find((c) => c.startsWith('aaaa'))!;
    expect(cell).toBe('a'.repeat(32_766));
    expect(cell).not.toContain('�');
  });
});

describe('R1-L-7 : export d’un modèle vers un dossier absent (aide commune R-41, MC17-L-2)', () => {
  it('dossier absent refusé, avec ou sans anonymisation, rien d’écrit ; dossier existant : fichier identique au modèle conservé', async () => {
    const t = await app.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'texte/note.odt'), name: 'Note', metadata: 'keep' });
    const target = join(env.root, 'absent', 'plus-loin', 'note.odt');
    for (const anonymize of [false, true]) {
      await expect(app.call('documents.exportTemplateFile', { versionId: t.versions[0]!.id, targetPath: target, anonymize })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    }
    expect(existsSync(join(env.root, 'absent'))).toBe(false);
    const out = await app.call('documents.exportTemplateFile', { versionId: t.versions[0]!.id, targetPath: join(env.root, 'note.odt') });
    expect(out).toMatchObject({ replaced: false, sha256: sha256(readFileSync(join(CORPUS_DIR, 'texte/note.odt'))) });
  });
});

describe('R1-L-10 : modèle .docm sans type à macros importé sous l’ancienne règle', () => {
  it('génération refusée avec un message clair, rien de généré', async () => {
    const t0 = await app.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'texte/note.docm'), name: 'Ancien', methodKey: NOTE_METHOD_KEY, typeKey: 'note', metadata: 'keep', acceptActiveContent: true });
    await app.call('documents.setBindings', { versionId: t0.versions[0]!.id, bindings });
    const t = await app.call('documents.publishTemplateVersion', { versionId: t0.versions[0]!.id });
    // Ancienne règle : le fichier conservé est en réalité un .docx renommé (type principal sans macros).
    const stored = join(wsDir, ...t.versions[0]!.relativePath.split('/'));
    app.dispose();
    mkdirSync(dirname(stored), { recursive: true });
    copyFileSync(join(CORPUS_DIR, 'texte/note.docx'), stored);
    // Simulation de l'état hérité : le déclencheur qui fige une version publiée est levé le temps de la mise à jour, puis
    // recréé à l'identique (migration du module).
    const db = openWorkspaceDb(wsDir, env.settingsDir);
    const trigger = db.get<{ sql: string }>("SELECT sql FROM sqlite_master WHERE type = 'trigger' AND name = 'document_template_versions_frozen'")!.sql;
    db.exec('DROP TRIGGER document_template_versions_frozen');
    db.run('UPDATE document_template_versions SET sha256 = ?, size = ? WHERE id = ?', sha256(readFileSync(stored)), readFileSync(stored).length, t.versions[0]!.id);
    db.exec(trigger);
    db.close();
    app = env.makeApp();
    await app.call('workspace.open', { directory: wsDir });
    await expect(app.call('documents.generate', { projectId, templateId: t.id, title: 'Refusé' })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringMatching(/^Ce fichier n’est pas un document Word avec macros \(\.docm, \.dotm\) exploitable : le type de sa partie principale \(application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document\.main\+xml\) ne correspond pas à son extension\.$/u),
    });
    expect(await app.call('documents.list', { projectId })).toEqual([]);
  });
});

describe('LL3-1 (relance 3) : la borne des cellules est appliquée par l’API', () => {
  it('borne abaissée pour l’essai : export refusé par documents.exportView, rien d’écrit ; borne rétablie', async () => {
    const { exportViewLimits, MAX_EXPORT_CELLS } = await import('../../src/backend/modules/documents/export-view');
    await app.call('items.create', { projectId, typeKey: 'action', title: 'A', fields: {} });
    await app.call('items.create', { projectId, typeKey: 'action', title: 'B', fields: {} });
    const target = join(env.root, 'borne.csv');
    exportViewLimits.maxCells = 8;
    try {
      // 2 lignes + en-tête, 3 colonnes : 9 cellules, au-delà de 8.
      await expect(app.call('documents.exportView', { projectId, viewKey: 'piege', format: 'csv', targetPath: target })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^Export impossible : la vue compte 9 cellules/u) });
      expect(existsSync(target)).toBe(false);
      exportViewLimits.maxCells = 9;
      await app.call('documents.exportView', { projectId, viewKey: 'piege', format: 'csv', targetPath: target });
      expect(existsSync(target)).toBe(true);
    } finally {
      exportViewLimits.maxCells = MAX_EXPORT_CELLS;
    }
  });
});

