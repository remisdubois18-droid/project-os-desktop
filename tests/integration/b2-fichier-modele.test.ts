/**
 * B2 (UC-23) — le fichier d'un modèle par l'API réelle : renommer, récupérer les octets exacts, corriger un brouillon
 * (orchestration de `replace-draft.ts` appelée sur l'API réelle), reprise des liens par la règle commune `keptBindings`.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import { sha256 } from '../../src/backend/util/hash';
import { replaceDraft } from '../../src/renderer/features/documents/replace-draft';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { writeZip, zipEntries } from '../fixtures/formats/odf-builder';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
const bindings = NOTE_BINDINGS as unknown as Binding[];

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser' } })).id;
});
afterEach(() => env.cleanup());

const call = ((m: string, p: unknown) => app.call(m as never, p as never)) as never;

describe('renommer', () => {
  it('change le nom et la description partout, y compris le nom du modèle des documents déjà générés', async () => {
    const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note.docx')), name: 'Note', description: 'Avant', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings });
    await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Doc' });
    const renamed = await app.call('documents.updateTemplate', { templateId: t.id, name: 'Note de lancement', description: 'Après' });
    expect(renamed).toMatchObject({ name: 'Note de lancement', description: 'Après' });
    expect((await app.call('documents.listTemplates')).map((x) => x.name)).toEqual(['Note de lancement']);
    expect((await app.call('documents.get', { documentId: g.document.item.id })).templateName).toBe('Note de lancement');
  });
});

describe('récupérer le fichier', () => {
  it('rend les octets exacts d’une version publiée et d’un brouillon, hors de l’espace', async () => {
    const source = writeDocx(join(env.root, 'Note.docx'));
    const t = await app.call('documents.importTemplate', { sourcePath: source, name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings });
    const draftOut = join(env.root, 'copie-brouillon.docx');
    const r1 = await app.call('documents.exportTemplateFile', { versionId: t.versions[0]!.id, targetPath: draftOut });
    expect(r1).toMatchObject({ replaced: false });
    expect(sha256(readFileSync(draftOut))).toBe(t.versions[0]!.sha256);
    await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    const pubOut = join(env.root, 'copie-publiee.docx');
    await app.call('documents.exportTemplateFile', { versionId: t.versions[0]!.id, targetPath: pubOut });
    expect(readFileSync(pubOut)).toEqual(readFileSync(source));
  });
});

describe('corriger un brouillon (replace-draft sur l’API réelle)', () => {
  async function draftWithBindings() {
    const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note.docx')), name: 'Note', description: 'Ma note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings });
    return app.call('documents.getTemplate', { templateId: t.id });
  }

  it('le modèle est recréé avec les liens des emplacements conservés ; l’ancien n’a plus ni ligne ni fichier', async () => {
    const old = await draftWithBindings();
    const oldVersion = old.versions[0]!;
    const fixed = writeDocx(join(env.root, 'Corrigé.docx'), `<w:p><w:r><w:t>{{projet}} — {{objectif}} — {{nouveau}}</w:t></w:r></w:p>`, 'x');
    const r = await replaceDraft(call, { template: old, draft: oldVersion, sourcePath: fixed, acceptActiveContent: false });
    expect(r).toMatchObject({ ok: true });
    const list = await app.call('documents.listTemplates');
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ name: 'Note', description: 'Ma note', methodKey: NOTE_METHOD_KEY, typeKey: 'note', draftVersion: 1, publishedVersion: null });
    expect(list[0]!.id).not.toBe(old.id);
    const fresh = await app.call('documents.getTemplate', { templateId: list[0]!.id });
    expect(fresh.versions[0]!.bindings.map((b) => b.slot).sort()).toEqual(['objectif', 'projet']);
    expect(existsSync(oldVersion.absolutePath)).toBe(false);
    await expect(app.call('documents.getTemplate', { templateId: old.id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('brouillon à macros : accepté à l’import, remplacé par un fichier du même genre (refusé sans acceptation, accepté avec)', async () => {
    const docm = join(CORPUS_DIR, 'texte', 'note.docm');
    const t = await app.call('documents.importTemplate', { sourcePath: docm, name: 'Avec macros', methodKey: NOTE_METHOD_KEY, typeKey: 'note', acceptActiveContent: true });
    const copy = join(env.root, 'autre.docm');
    writeZip(copy, zipEntries(docm).map(({ name, data }) => ({ name, data })));
    const refused = await replaceDraft(call, { template: t, draft: t.versions[0]!, sourcePath: copy, acceptActiveContent: false });
    expect(refused).toMatchObject({ ok: false, stage: 'inspect' });
    expect(await app.call('documents.listTemplates')).toHaveLength(1);
    const done = await replaceDraft(call, { template: t, draft: t.versions[0]!, sourcePath: copy, acceptActiveContent: true });
    expect(done).toMatchObject({ ok: true });
    const list = await app.call('documents.listTemplates');
    expect(list).toHaveLength(1);
    expect(list[0]!.id).not.toBe(t.id);
  });

  it('keptBindings : mêmes résultats que la reprise de importTemplateVersion et de copyTemplate', async () => {
    const t = await draftWithBindings();
    await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id }).catch(() => undefined);
    const v2 = writeDocx(join(env.root, 'v2.docx'), `<w:p><w:r><w:t>{{projet}} — {{sponsor}}</w:t></w:r></w:p>`, 'x');
    const withV2 = await app.call('documents.importTemplateVersion', { templateId: t.id, sourcePath: v2 });
    expect(withV2.versions.at(-1)!.bindings).toEqual([bindings[0]]);
    const copy = await app.call('documents.copyTemplate', { templateId: t.id, versionId: withV2.versions[0]!.id, name: 'Copie' });
    expect(copy.versions[0]!.bindings.map((b) => b.slot).sort()).toEqual(bindings.map((b) => b.slot).sort());
  });
});
