/**
 * Chantier L, mission 3, point 3 — variantes avec macros (`.docm`, `.dotm`, `.xlsm`, `.xltm`, `.pptm`, `.potm`) par l'API
 * réelle du module Documents : traitement natif (même adaptateur que la variante sans macros), macros jamais exécutées,
 * signalées ; import refusé sans confirmation explicite (rien d'écrit), accepté explicitement ; génération dans la même
 * variante, macros du modèle conservées à l'identique (ADR de la fiche L) ; export anonymisé. UC-23 à UC-28.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let wsDir: string;
let projectId: string;

const bindings = NOTE_BINDINGS as unknown as Binding[];
const part = (file: string, name: string) => zipEntries(file).find((e) => e.name === name)?.data;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  wsDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser l’intranet' } })).id;
});
afterEach(() => env.cleanup());

const CASES = [
  { format: 'docm', file: 'texte/note.docm', template: 'texte/note.dotm', folder: 'word', out: '.docm', type: 'ms-word.document.macroEnabled.main+xml', readsBack: true, expected: 'Objectif : Moderniser l’intranet' },
  { format: 'xlsm', file: 'tableur/note.xlsm', template: 'tableur/note.xltm', folder: 'xl', out: '.xlsm', type: 'ms-excel.sheet.macroEnabled.main+xml', readsBack: true, expected: 'Objectif | Moderniser l’intranet' },
  { format: 'pptm', file: 'presentation/note.pptm', template: 'presentation/note.potm', folder: 'ppt', out: '.pptm', type: 'ms-powerpoint.presentation.macroEnabled.main+xml', readsBack: false, expected: 'Objectif : Moderniser l’intranet' },
] as const;

describe.each(CASES)('variante avec macros $format', (k) => {
  it(`import refusé sans confirmation (rien d’écrit), accepté explicitement ; aperçu ; génération dans la même variante, macros conservées ; export anonymisé (formats:${k.format}:import, formats:${k.format}:preview, formats:${k.format}:generate, formats:${k.format}:export)`, async () => {
    const source = join(CORPUS_DIR, k.file);
    const inspected = await app.call('documents.inspectFile', { sourcePath: source });
    expect(inspected.format).toBe(k.format);
    expect(inspected.activeContent).toEqual([`Macros (${k.folder}/vbaProject.bin) : du code que l’application qui ouvre le fichier peut exécuter.`]);

    await expect(app.call('documents.importTemplate', { sourcePath: source, name: 'X' })).rejects.toMatchObject({ code: 'VALIDATION', details: { activeContent: inspected.activeContent } });
    expect(await app.call('documents.listTemplates')).toEqual([]);
    expect(existsSync(join(wsDir, 'files', 'documents', 'modeles'))).toBe(false);

    const t0 = await app.call('documents.importTemplate', { sourcePath: source, name: `Note ${k.format}`, methodKey: NOTE_METHOD_KEY, typeKey: 'note', metadata: 'keep', acceptActiveContent: true });
    expect(t0.format).toBe(k.format);
    expect(t0.versions[0]!.notices.join(' ')).toContain('Contenu actif : Macros');
    await app.call('documents.setBindings', { versionId: t0.versions[0]!.id, bindings });
    const t = await app.call('documents.publishTemplateVersion', { versionId: t0.versions[0]!.id });

    const preview = await app.call('documents.previewTemplate', { versionId: t.versions[0]!.id, projectId });
    expect(preview.paragraphs.join('\n')).toContain(k.expected);

    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Généré' });
    expect(g.version.absolutePath.endsWith(k.out)).toBe(true);
    expect(part(g.version.absolutePath, '[Content_Types].xml')!.toString('utf8')).toContain(k.type);
    // Macros du modèle reprises à l'identique, jamais exécutées ni retirées.
    expect(part(g.version.absolutePath, `${k.folder}/vbaProject.bin`)!.equals(part(source, `${k.folder}/vbaProject.bin`)!)).toBe(true);
    // M3-L-9 (ADR-L3-1 (a)) : information « contient les macros du modèle » sur la version générée.
    expect(g.report.notices).toEqual([expect.stringMatching(new RegExp(`^Ce document contient les macros du modèle \\(Macros \\(${k.folder}/vbaProject\\.bin\\)\\) : Project OS ne les exécute jamais`))]);
    expect(g.version.report?.notices).toEqual(g.report.notices);
    const div = await app.call('documents.divergences', { documentId: g.document.item.id });
    expect(div.unavailable === null).toBe(k.readsBack);

    // Un modèle avec macros produit un document de la même variante (type converti).
    const tm = await app.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, k.template), name: `Modèle ${k.format}`, methodKey: NOTE_METHOD_KEY, typeKey: 'note', metadata: 'keep', acceptActiveContent: true });
    await app.call('documents.setBindings', { versionId: tm.versions[0]!.id, bindings });
    const tp = await app.call('documents.publishTemplateVersion', { versionId: tm.versions[0]!.id });
    const g2 = await app.call('documents.generate', { projectId, templateId: tp.id, title: 'Depuis le modèle' });
    expect(g2.version.absolutePath.endsWith(k.out)).toBe(true);
    expect(part(g2.version.absolutePath, '[Content_Types].xml')!.toString('utf8')).toContain(k.type);
    expect(part(g2.version.absolutePath, '[Content_Types].xml')!.toString('utf8')).not.toMatch(/template/i);

    const target = join(env.root, `export${k.out}`);
    const out = await app.call('documents.exportTemplateFile', { versionId: t.versions[0]!.id, targetPath: target, anonymize: true });
    expect(out.removed).toContain('Dernière modification par : Dominique Durand');
    expect((await app.call('documents.inspectFile', { sourcePath: target })).identifying).toEqual([]);
    expect(part(target, `${k.folder}/vbaProject.bin`)!.equals(part(source, `${k.folder}/vbaProject.bin`)!)).toBe(true);
    expect(readFileSync(source).length).toBeGreaterThan(0);
  });
});

describe('variantes sans macros : un fichier à macros renommé n’est jamais traité en silence', () => {
  it('classeur .xlsm renommé .xlsx : refus expliqué ; document .docm renommé .docx : macros signalées (formats:xlsm:import)', async () => {
    const { copyFileSync } = await import('node:fs');
    const renamed = join(env.root, 'renomme.xlsx');
    copyFileSync(join(CORPUS_DIR, 'tableur/note.xlsm'), renamed);
    await expect(app.call('documents.inspectFile', { sourcePath: renamed })).rejects.toMatchObject({ code: 'VALIDATION', details: { detail: expect.stringContaining('sans macros attendu') } });
    const docx = join(env.root, 'renomme.docx');
    copyFileSync(join(CORPUS_DIR, 'texte/note.docm'), docx);
    expect((await app.call('documents.inspectFile', { sourcePath: docx })).activeContent).toEqual(['Macros (word/vbaProject.bin) : du code que l’application qui ouvre le fichier peut exécuter.']);
  });
});

describe('M3-L-9 : témoin sans macros', () => {
  it('modèle sans macros : aucune information de macros sur la version générée', async () => {
    const t0 = await app.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'texte/note.docx'), name: 'Sans macros', methodKey: NOTE_METHOD_KEY, typeKey: 'note', metadata: 'keep' });
    await app.call('documents.setBindings', { versionId: t0.versions[0]!.id, bindings });
    const t = await app.call('documents.publishTemplateVersion', { versionId: t0.versions[0]!.id });
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Sans macros' });
    expect(g.report.notices).toEqual([]);
  });
});

