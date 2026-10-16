/**
 * Copie de travail présente mais illisible (UC-26) : jamais remplacée ni figée sans avoir été relue.
 *
 * Défaut reproduit (relecture « docs-sha-cache » du 2026-10-16, réserve 5 (3)) : le relevé d'empreinte confondait une
 * copie absente et une copie présente qu'il n'arrive pas à ouvrir (droits, verrou de l'éditeur, autre chose qu'un
 * fichier ordinaire). Avant de remplacer la copie, une génération ou un import la croyaient absente, donc sans
 * modification à conserver, et l'écrasaient : la modification était perdue.
 *
 * L'ouverture refusée est simulée (boîte blanche, `openSync` du module `node:fs`) : le conteneur d'essai tourne en
 * superutilisateur, que `chmod 000` n'arrête pas. Elle figure un refus `EACCES` (poste Linux sans droit de lecture) ;
 * sous Windows, un refus de lecture par l'ACL ou un partage refusé par l'éditeur (`EPERM`, `EBUSY`) suit le même
 * chemin (lu dans le code, non exécuté sous Windows).
 */
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding, DocumentDetail } from '../../src/core/contracts/api/documents';
import { sha256 } from '../../src/backend/util/hash';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

/** Chemins dont l'ouverture est refusée (`EACCES`), quel que soit le mode. */
const unreadable = vi.hoisted(() => new Set<string>());

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>();
  const openSync = ((path: Parameters<typeof actual.openSync>[0], ...rest: unknown[]) => {
    if (typeof path === 'string' && unreadable.has(path)) {
      throw Object.assign(new Error(`EACCES: permission denied, open '${path}'`), { code: 'EACCES', errno: -13, syscall: 'open', path });
    }
    return (actual.openSync as (...a: unknown[]) => number)(path, ...rest);
  }) as typeof actual.openSync;
  return { ...actual, openSync, default: { ...actual, openSync } };
});

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let source: string;

async function publishedTemplate() {
  const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note de lancement.docx')), name: 'Note de lancement', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  return app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
}

/** Document importé dont la copie de travail est modifiée, puis rendue illisible : la modification n'est sur aucune version. */
async function lockedEdit(): Promise<{ d: DocumentDetail; edited: Buffer }> {
  const d = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: source, title: 'Compte rendu' });
  const edited = readFileSync(writeDocx(join(env.root, 'modifie.docx'), undefined, 'En-tête modifié dans l’éditeur'));
  writeFileSync(d.workingPath!, edited);
  unreadable.add(d.workingPath!);
  return { d, edited };
}

/** La copie de travail porte toujours la modification, et aucune version n'a été créée. */
async function untouched(d: DocumentDetail, edited: Buffer): Promise<void> {
  unreadable.clear();
  expect(sha256(readFileSync(d.workingPath!))).toBe(sha256(edited));
  const after = await app.call('documents.get', { documentId: d.item.id });
  expect(after.versions.map((v) => v.version)).toEqual([1]);
  expect(after.workingCopy).toBe('modified');
}

const refused = { code: 'INTERNAL', message: expect.stringContaining('n’a pas pu être relue') };

beforeEach(async () => {
  unreadable.clear();
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser l’intranet' } })).id;
  source = writeDocx(join(env.root, 'compte-rendu.docx'));
});
afterEach(() => {
  unreadable.clear();
  env.cleanup();
});

describe('copie de travail présente mais illisible (UC-26)', () => {
  it('génération refusée : la copie n’est pas remplacée', async () => {
    const t = await publishedTemplate();
    const { d, edited } = await lockedEdit();
    await expect(app.call('documents.generate', { projectId, templateId: t.id, documentId: d.item.id })).rejects.toMatchObject(refused);
    await untouched(d, edited);
  });

  it('import d’une version refusé : la copie n’est pas remplacée', async () => {
    const { d, edited } = await lockedEdit();
    await expect(app.call('documents.importVersion', { documentId: d.item.id, sourcePath: source })).rejects.toMatchObject(refused);
    await untouched(d, edited);
  });

  it('archivage refusé : le document n’est pas figé sans que sa copie ait été relue', async () => {
    const { d, edited } = await lockedEdit();
    await expect(app.call('documents.setArchived', { documentId: d.item.id, archived: true })).rejects.toMatchObject(refused);
    expect((await app.call('documents.get', { documentId: d.item.id })).archived).toBe(false);
    await untouched(d, edited);
  });

  it('relevé (« Relire », retour dans l’application) : copie passée sans erreur, relevée une fois lisible', async () => {
    const { d, edited } = await lockedEdit();
    expect(await app.call('documents.syncExternal', { documentId: d.item.id })).toEqual([]);
    expect(await app.call('documents.syncExternal', { projectId })).toEqual([]);
    await untouched(d, edited);
    expect(await app.call('documents.syncExternal', { projectId })).toEqual([{ documentId: d.item.id, ref: d.item.ref, version: 2 }]);
  });

  it('copie réellement absente : génération sans conservation, comme avant (rien à perdre)', async () => {
    const t = await publishedTemplate();
    const d = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: source, title: 'Compte rendu' });
    rmSync(d.workingPath!);
    const g = await app.call('documents.generate', { projectId, templateId: t.id, documentId: d.item.id });
    expect(g.document.versions.map((v) => [v.version, v.source])).toEqual([[1, 'imported'], [2, 'generated']]);
    expect(sha256(readFileSync(g.document.workingPath!))).toBe(g.version.sha256);
  });
});
