/**
 * G-documents-3 (relecture de la version 2) : une saisie faite dans Project OS garde les repères du modèle ; « Régénérer » en propose les
 * valeurs, au lieu de dire la version « importée ». Un fichier vraiment importé reste dit tel, même avec une note trompeuse.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { NativeBlock, NativeEditBlock } from '../../src/core/contracts/api/documents';
import { slotsAvailability } from '../../src/core/documents/reuse';
import { editDocx, setControlText, writeDocx } from '../fixtures/documents/docx-builder';
import { montage, type Montage } from '../fixtures/reprise/montage';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let m: Montage;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  m = await montage(app, env.root);
});
afterEach(() => env.cleanup());

const generated = async () => (await app.call('documents.generate', { projectId: m.projectId, templateId: m.templateId, title: 'Note 1', fields: { auteur: 'Alice' } })).document.item.id;
const plan = (documentId: string) => app.call('documents.reusePlan', { projectId: m.projectId, templateId: m.templateId, documentId, fromDocumentId: documentId });
const objectif = async (documentId: string) => (await plan(documentId)).slots.find((l) => l.key === 'objectif');

/** Saisie dans Project OS : le bloc qui porte `before` reçoit `after`, les autres sont gardés. */
async function typedHere(documentId: string, before: string, after: string, versions: { base: number; source?: number } = { base: 1 }) {
  const rows = (await app.call('documents.get', { documentId })).versions;
  const doc = await app.call('documents.readNative', { documentId, versionId: rows[(versions.source ?? versions.base) - 1]!.id });
  const edited = (b: NativeBlock, from: number): NativeEditBlock => {
    if (!('text' in b) || !b.text.includes(before)) return { kind: 'keep', from };
    const text = b.text.replace(before, after);
    return b.kind === 'field' ? { kind: 'field', label: b.label, text, from } : ({ kind: b.kind, text, from } as NativeEditBlock);
  };
  const blocks = doc.blocks.map(edited);
  expect(blocks.some((b) => b.kind !== 'keep')).toBe(true);
  return app.call('documents.saveNativeVersion', { documentId, baseVersion: versions.base, ...(versions.source ? { sourceVersion: versions.source } : {}), blocks });
}

const OBJECTIF = 'Moderniser l’intranet';

describe('G-documents-3 : valeurs saisies dans Project OS', () => {
  it('proposées à la régénération, et reprises dans la nouvelle version', async () => {
    const id = await generated();
    await typedHere(id, OBJECTIF, 'Objectif saisi ici');
    const r = await plan(id);
    expect(r).toMatchObject({ fromVersion: 2, notes: [] });
    expect(r.slots.find((l) => l.key === 'objectif')).toMatchObject({ state: 'will', value: 'Objectif saisi ici', dataValue: OBJECTIF });
    const g = await app.call('documents.generate', { projectId: m.projectId, templateId: m.templateId, title: 'Note 1', documentId: id, carryOver: { fromDocumentId: id, fromVersionId: r.fromVersionId!, slots: ['objectif'] } });
    const text = await app.call('documents.readNative', { documentId: id, versionId: g.version.id });
    expect(JSON.stringify(text.blocks)).toContain('Objectif saisi ici');
  });

  it('encore après une modification dans l’éditeur du poste, et depuis une version plus ancienne', async () => {
    const id = await generated();
    await typedHere(id, OBJECTIF, 'Saisi ici');
    const open = await app.call('documents.pathToOpen', { documentId: id });
    editDocx(open.path, (x, name) => (name === 'word/document.xml' ? setControlText(x, 'pos:objectif', 'Puis dans Word') : x));
    await app.call('documents.syncExternal', { documentId: id });
    expect(await objectif(id)).toMatchObject({ state: 'will', value: 'Puis dans Word' });
    await typedHere(id, OBJECTIF, 'Reparti de la version 1', { base: 3, source: 1 });
    expect(await objectif(id)).toMatchObject({ state: 'will', value: 'Reparti de la version 1' });
  });

  it('un fichier venu d’ailleurs reste dit importé, même noté « Modifiée dans Project OS », et même complété ici ensuite', async () => {
    const id = await generated();
    const elsewhere = writeDocx(join(env.root, 'ailleurs.docx'), '<w:p><w:r><w:t>Texte libre</w:t></w:r></w:p>', 'x');
    await app.call('documents.importVersion', { documentId: id, sourcePath: elsewhere, note: 'Modifiée dans Project OS' });
    for (const base of [2, 3]) {
      const r = await plan(id);
      expect(r).toMatchObject({ fromVersion: base, slots: [] });
      expect(r.notes.join(' ')).toContain('importé');
      if (base === 2) await typedHere(id, 'Texte libre', 'Texte complété', { base: 2 });
    }
    // Reparti de la version générée : les repères sont là de nouveau.
    await typedHere(id, OBJECTIF, 'Reparti du modèle', { base: 3, source: 1 });
    expect(await objectif(id)).toMatchObject({ state: 'will', value: 'Reparti du modèle' });
  });

  it('une page écrite dans Project OS n’est pas dite importée', async () => {
    const page = await app.call('documents.createPage', { projectId: m.projectId, typeKey: 'note', title: 'Page', fields: { auteur: 'Alice' } } as never);
    const r = await app.call('documents.reusePlan', { projectId: m.projectId, templateId: m.templateId, fromDocumentId: page.item.id });
    expect(r.slots).toEqual([]);
    expect(r.notes.join(' ')).toContain('ne vient pas d’un modèle');
    expect(r.notes.join(' ')).not.toContain('importé');
  });
});

describe('G-documents-3 : lignée des versions', () => {
  it('une version repartie d’avant la dernière génération n’est pas relue : la section des écarts la comparerait à une autre', () => {
    const rows = [{ version: 1, source: 'generated' }, { version: 2, source: 'generated' }, { version: 3, source: 'imported', startedFrom: 1 }];
    const r = slotsAvailability(rows, 3, true);
    expect(r).toMatchObject({ available: false, reason: expect.stringContaining('dernière génération') });
    expect(slotsAvailability([...rows.slice(0, 2), { version: 3, source: 'imported', startedFrom: 2 }], 3, true)).toEqual({ available: true });
  });

  it('un départ impossible (lui-même, ou plus récent) ne tourne pas en rond', () => {
    expect(slotsAvailability([{ version: 1, source: 'imported', startedFrom: 1 }], 1, true).available).toBe(false);
    expect(slotsAvailability([{ version: 1, source: 'generated' }, { version: 2, source: 'imported', startedFrom: 9 }], 2, true).available).toBe(true);
  });
});
