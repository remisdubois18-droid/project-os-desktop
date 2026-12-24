/**
 * Relecture « Documents » : G-documents-13 (les valeurs d'une présentation se relisent en `.pptx`, pas en `.odp`) et G-documents-14
 * (quelles images empêchent la fusion de deux versions Word).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding, NativeBlock } from '../../src/core/contracts/api/documents';
import { mergeSavedVersions } from '../../src/core/documents/native-merge';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { testEnv, type TestEnv } from '../helpers/backend';

describe('G-documents-13 : écarts d’une présentation', () => {
  let env: TestEnv;
  let app: BackendApp;
  beforeEach(async () => {
    env = testEnv();
    app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    await app.call('methods.importDefinition', { definition: noteMethod() });
  });
  afterEach(() => env.cleanup());

  it('.odp : le motif cite son format, et dit que le .pptx se relit ; .pptx : aucun motif', async () => {
    const projectId = (await app.call('projects.create', { name: 'P', code: 'P', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'But' } })).id;
    const reason = async (file: string) => {
      const t = await app.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'presentation', file), name: file, methodKey: NOTE_METHOD_KEY, typeKey: 'note', metadata: 'keep' });
      await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
      await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
      const g = await app.call('documents.generate', { projectId, templateId: t.id, title: file });
      return (await app.call('documents.divergences', { documentId: g.document.item.id })).unavailable;
    };
    const odp = await reason('note.odp');
    expect(odp).toContain('La relecture des valeurs d’un document .odp n’est pas prise en charge');
    expect(odp).toContain('seul le format .pptx les relit');
    expect(odp).not.toContain('une présentation ne reçoit aucun repère fiable');
    expect(await reason('note.pptx')).toBeNull();
  });
});

describe('G-documents-14 : fusion refusée', () => {
  const locked = (preview: string): NativeBlock => ({ kind: 'locked', reason: 'image', preview, links: [] }) as unknown as NativeBlock;
  const text = (t: string): NativeBlock => ({ kind: 'text', text: t, links: [], spans: [{ kind: 'text', text: t }] }) as unknown as NativeBlock;

  it('le refus dit quelles images, sans viser toute image', () => {
    const side = (version: number, last: string) => ({ version, blocks: [text('Début'), locked(last)] }) as never;
    const r = mergeSavedVersions(side(1, 'a'), side(2, 'b'), side(3, 'c'));
    if (!('refusal' in r)) throw new Error('refus attendu');
    expect(r.refusal).toContain('une image placée dans le texte, rognée ou tournée');
    expect(r.refusal).not.toMatch(/\(image,/);
    for (const sentence of r.refusal.split(/(?<=\.) /)) expect(sentence.split(/\s+/).filter((w) => /\p{L}/u.test(w)).length, sentence).toBeLessThanOrEqual(25);
  });
});
