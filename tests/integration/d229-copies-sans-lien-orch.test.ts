/**
 * D229-COPIES-SANS-LIEN (UC-26, UC-42 ; décision du propriétaire du 2026-11-15, point 8, option (a)) — corrections d'ORCH
 * après la revue de la relance 2 :
 * - B1 (réception d'une opération, `displaceLocalVersions`) : retiré avec le rejeu (D-428, lot 3).
 * - I2 (garde contre un faux refus général) : une racine des documents désignée par un lien — dossier des documents réglé
 *   sur un lien (P1), ou `files/documents` de l'espace remplacé par un lien (P2) — n'est jamais prise pour un lien de
 *   dossier : relevé demandé, relevé du projet, import d'une version, ouverture d'une copie absente et archivage passent.
 * Windows simulé par `NO_FOLLOW_OPEN.flag = 0`. Les essais qui posent un lien de fichier s'ignorent, avec leur motif, sur un poste qui refuse
 * d'en créer.
 */
import { lstatSync, mkdirSync, mkdtempSync, renameSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { removeTreeSync } from '../../src/backend/util/files';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { DocumentDetail } from '../../src/core/contracts/api/documents';
import { NO_FOLLOW_OPEN } from '../../src/backend/util/bounded-file';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

const REAL_FLAG = NO_FOLLOW_OPEN.flag;
const PLATFORMS = [['drapeau de la plate-forme', REAL_FLAG], ['Windows simulé (sans O_NOFOLLOW)', 0]] as const;
const linkRefusal = ((): string | null => {
  const dir = mkdtempSync(join(tmpdir(), 'pos-lien-'));
  try {
    writeFileSync(join(dir, 'cible'), 'x');
    symlinkSync(join(dir, 'cible'), join(dir, 'lien'));
    return null;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code ?? 'refus';
  } finally {
    removeTreeSync(dir);
  }
})();
const IGNORE = linkRefusal ? ` — ignoré : ce poste refuse de créer un lien symbolique (${linkRefusal})` : '';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

async function importDocx(title: string, body = 'Texte de départ'): Promise<DocumentDetail> {
  return app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: writeDocx(join(env.root, `${title}.docx`), p(body)), title });
}

describe.each(PLATFORMS)('ORCH — %s', (_label, flag) => {
  beforeEach(async () => {
    NO_FOLLOW_OPEN.flag = flag;
    env = testEnv();
    app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    await app.call('methods.importDefinition', { definition: noteMethod() });
    projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'x' } })).id;
    mkdirSync(join(env.root, 'ailleurs'));
  });
  afterEach(() => {
    NO_FOLLOW_OPEN.flag = REAL_FLAG;
    vi.restoreAllMocks();
    env.cleanup();
  });

  /** Parcours complet sans aucun refus : relevé demandé, relevé du projet, import d'une version, ouverture d'une copie absente, archivage. */
  async function noFalseRefusal(): Promise<void> {
    const doc = await importDocx('Compte rendu');
    writeDocx(doc.workingPath!, p('Modifiée hors de l’application'));
    expect(await app.call('documents.syncExternal', { documentId: doc.item.id })).toEqual([{ documentId: doc.item.id, ref: doc.item.ref, version: 2 }]);
    writeDocx(doc.workingPath!, p('Modifiée encore'));
    expect(await app.call('documents.syncExternal', { projectId })).toEqual([{ documentId: doc.item.id, ref: doc.item.ref, version: 3 }]);
    const source = writeDocx(join(env.root, 'Nouvelle.docx'), p('Version importée'));
    expect((await app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: source })).versions.map((v) => v.version)).toEqual([1, 2, 3, 4]);
    unlinkSync(doc.workingPath!);
    const opened = await app.call('documents.pathToOpen', { documentId: doc.item.id });
    expect(opened.readOnly).toBe(false);
    expect(lstatSync(opened.path).isFile()).toBe(true);
    expect((await app.call('documents.setArchived', { documentId: doc.item.id, archived: true })).archived).toBe(true);
  }

  it.skipIf(linkRefusal !== null)(`(I2, P1) dossier des documents réglé sur un chemin qui est un lien : aucun faux refus${IGNORE}`, async () => {
    const real = join(env.root, 'partage-reel');
    mkdirSync(real);
    const viaLink = join(env.root, 'partage-lien');
    symlinkSync(real, viaLink);
    await app.call('documents.setFolder', { folderPath: viaLink });
    await noFalseRefusal();
  });

  it.skipIf(linkRefusal !== null)(`(I2, P2) « files/documents » de l’espace déplacé et remplacé par un lien : aucun faux refus${IGNORE}`, async () => {
    const root = join(app.requireSession().info.directory, 'files', 'documents');
    mkdirSync(root, { recursive: true });
    const moved = join(env.root, 'documents-deplaces');
    renameSync(root, moved);
    symlinkSync(moved, root);
    await noFalseRefusal();
  });
});
