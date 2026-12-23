/**
 * Chantier L, lot FMT-1 — modèle Word `.dotx` par l'API réelle : accepté comme modèle, prévisualisé, produit un
 * document `.docx` (type du paquet converti), relisible (divergences), exporté sans métadonnées identifiantes.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import { sha256 } from '../../src/backend/util/hash';
import { editDocx, readPart, setControlText } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { testEnv, type TestEnv } from '../helpers/backend';
import { readFileSync } from '../../src/backend/util/fs';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
const dotx = join(CORPUS_DIR, 'texte', 'note.dotx');

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser l’intranet' } })).id;
});
afterEach(() => env.cleanup());

describe('modèle Word .dotx', () => {
  it('importé comme modèle, aperçu, génération d’un .docx relisible (formats:dotx:import, formats:dotx:preview, formats:dotx:generate)', async () => {
    const inspected = await app.call('documents.inspectFile', { sourcePath: dotx });
    expect(inspected.format).toBe('docx');
    expect(inspected.slots).toHaveLength(8);
    const t = await app.call('documents.importTemplate', { sourcePath: dotx, name: 'Modèle Word', methodKey: NOTE_METHOD_KEY, typeKey: 'note', metadata: 'keep' });
    expect(t.versions[0]!.relativePath).toMatch(/\.dotx$/);
    expect(sha256(readFileSync(t.versions[0]!.absolutePath))).toBe(sha256(readFileSync(dotx)));
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
    await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });

    const preview = await app.call('documents.previewTemplate', { versionId: t.versions[0]!.id, projectId });
    expect(preview.paragraphs.join('\n')).toContain('Moderniser l’intranet');

    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Depuis un modèle Word' });
    expect(g.version.absolutePath).toMatch(/\.docx$/);
    const types = readPart(g.version.absolutePath, '[Content_Types].xml');
    expect(types).toContain('wordprocessingml.document.main+xml');
    expect(types).not.toContain('template.main+xml');
    expect(readPart(g.version.absolutePath)).toContain('pos:objectif');

    editDocx(g.document.workingPath!, (x, name) => (name === 'word/document.xml' ? setControlText(x, 'pos:objectif', 'Objectif revu') : x));
    await app.call('documents.syncExternal', { projectId });
    const div = await app.call('documents.divergences', { documentId: g.document.item.id });
    expect(div.divergences.find((d) => d.key === 'objectif')).toMatchObject({ kind: 'document_changed', documentValue: 'Objectif revu' });
  });

  it('export d’une copie sans métadonnées identifiantes ; import par défaut sans elles (formats:dotx:export)', async () => {
    const t = await app.call('documents.importTemplate', { sourcePath: dotx, name: 'Modèle Word', metadata: 'keep' });
    const target = join(env.root, 'partage.dotx');
    const out = await app.call('documents.exportTemplateFile', { versionId: t.versions[0]!.id, targetPath: target, anonymize: true });
    expect(out.removed).toEqual(expect.arrayContaining(['Auteur : Camille Martin', 'Société : Exemple SA']));
    expect((await app.call('documents.inspectFile', { sourcePath: target })).identifying).toEqual([]);
    const plain = await app.call('documents.importTemplate', { sourcePath: dotx, name: 'Sans métadonnées' });
    expect(plain.versions[0]!.notices.join(' ')).toContain('Métadonnées identifiantes retirées de cette copie');
  });
});
