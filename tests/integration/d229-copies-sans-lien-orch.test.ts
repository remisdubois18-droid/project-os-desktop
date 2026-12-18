/**
 * D229-COPIES-SANS-LIEN (UC-26, UC-42 ; décision du propriétaire du 2026-11-15, point 8, option (a)) — corrections d'ORCH
 * après la revue de la relance 2 :
 * - B1 (réception d'une opération, `displaceLocalVersions`) : retiré avec le rejeu (D-428, lot 3).
 * - I1 (imports, `removeQuietly`) : un dossier de lot que `lstat` voit comme un dossier mais dont le chemin réel n'est pas à
 *   sa place (jonction vers un chemin de volume sous Windows, que Node ne voit pas comme un lien) n'est jamais parcouru :
 *   seule l'entrée elle-même est retirée, le dossier visé et ses fichiers restent intacts.
 * - I2 (garde contre un faux refus général) : une racine des documents désignée par un lien — dossier des documents réglé
 *   sur un lien (P1), ou `files/documents` de l'espace remplacé par un lien (P2) — n'est jamais prise pour un lien de
 *   dossier : relevé demandé, relevé du projet, import d'une version, ouverture d'une copie absente et archivage passent.
 * Windows simulé par `NO_FOLLOW_OPEN.flag = 0` ; chemin réel des imports injecté par `IMPORT_PLACE` (jamais une variable
 * d'environnement). Les essais qui posent un lien de fichier s'ignorent, avec leur motif, sur un poste qui refuse d'en créer.
 */
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, renameSync, statSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { removeTreeSync } from '../../src/backend/util/files';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { DocumentDetail } from '../../src/core/contracts/api/documents';
import { PosError } from '../../src/core/contracts/errors';
import { ImportService } from '../../src/backend/modules/imports/service';
import { IMPORT_PLACE } from '../../src/backend/modules/imports/service-support';
import { NO_FOLLOW_OPEN } from '../../src/backend/util/bounded-file';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';
import { onFakeDisk } from '../helpers/remplacer-fichier';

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

async function rejection(p: Promise<unknown>): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    return e as PosError;
  }
  throw new Error('L’appel devait être refusé.');
}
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

describe('(I1) imports : dossier d’un lot qui n’est pas à sa place (jonction suivie par Node) : jamais parcouru', () => {
  const SETTINGS = { mapping: ['externalKey', 'title'], externalSource: 'jira' };
  beforeEach(async () => {
    env = testEnv();
    app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    projectId = (await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  });
  afterEach(() => {
    IMPORT_PLACE.realpath = undefined;
    IMPORT_PLACE.platform = undefined;
    IMPORT_PLACE.deviceOf = undefined;
    vi.restoreAllMocks();
    env.cleanup();
  });

  async function failingImport(plant: (batchDir: string) => void): Promise<PosError> {
    const sourcePath = join(env.root, 'tickets.csv');
    writeFileSync(sourcePath, 'Clé;Titre\nPRJ-1;Premier ticket\n', 'utf8');
    const preview = await app.call('imports.preview', { target: { projectId }, sourcePath, typeKey: 'action', settings: SETTINGS });
    const directory = app.requireSession().info.directory;
    vi.spyOn(ImportService.prototype as unknown as { applyBatch: (p: unknown, storedPath: string | null) => void }, 'applyBatch').mockImplementation((_p, storedPath) => {
      plant(dirname(join(directory, storedPath!)));
      throw new PosError('CONFLICT', 'Échec simulé du lot.');
    });
    return rejection(app.call('imports.execute', { target: { projectId }, sourcePath, typeKey: 'action', settings: SETTINGS, fingerprint: preview.fingerprint }));
  }

  it('chemin réel ailleurs (jonction vers un chemin de volume, jouée par injection) : le dossier et ses fichiers restent intacts', async () => {
    let batchDir = '';
    let inside: string[] = [];
    const e = await failingImport((dir) => {
      batchDir = dir;
      writeFileSync(join(dir, 'garde.txt'), 'octets du dossier visé');
      chmodSync(join(dir, 'garde.txt'), 0o444);
      inside = readdirSync(dir).sort();
      // Le dossier est vu comme un dossier par lstat (comme une jonction vers un chemin de volume sous Windows), mais
      // son chemin réel n'est pas sous le dossier parent : il désigne un autre endroit.
      IMPORT_PLACE.realpath = (p) => (p === dir ? join(env.root, 'ailleurs-volume', 'lot') : p);
    });
    expect(e).toMatchObject({ code: 'CONFLICT', message: 'Échec simulé du lot.' });
    expect(existsSync(batchDir)).toBe(true);
    expect(readdirSync(batchDir).sort()).toEqual(inside);
    expect(statSync(join(batchDir, 'garde.txt')).mode & 0o777).toBe(0o444);
  });

  it('dossier sur un autre volume que son parent (point de montage, jonction vers un volume sans lettre, joué par injection) : jamais parcouru', async () => {
    let batchDir = '';
    let inside: string[] = [];
    const e = await failingImport((dir) => {
      batchDir = dir;
      writeFileSync(join(dir, 'garde.txt'), 'octets du volume monté');
      inside = readdirSync(dir).sort();
      IMPORT_PLACE.deviceOf = (p) => (p === dir ? 4242 : 1);
      // Chemin réel qui ne se relève pas (volume sans lettre de lecteur sous Windows) : le volume décide seul.
      IMPORT_PLACE.realpath = () => {
        throw Object.assign(new Error('ENOENT: no such file or directory, realpath'), { code: 'ENOENT' });
      };
    });
    expect(e).toMatchObject({ code: 'CONFLICT', message: 'Échec simulé du lot.' });
    expect(readdirSync(batchDir).sort()).toEqual(inside);
  });

  it('dossier à sa place (cas sain) : retiré comme avant', async () => {
    let batchDir = '';
    const e = await failingImport((dir) => {
      batchDir = dir;
    });
    expect(e).toMatchObject({ code: 'CONFLICT', message: 'Échec simulé du lot.' });
    expect(existsSync(batchDir)).toBe(false);
  });

  it('macOS : chemin réel rendu par le disque en forme décomposée (NFD, volume HFS+) : à sa place, retiré comme avant (D-231)', async () => {
    let batchDir = '';
    const disk = '/Volumes/\u00c9quipe-Donn\u00e9es';
    const e = await failingImport((dir) => {
      batchDir = dir;
      IMPORT_PLACE.platform = 'darwin';
      IMPORT_PLACE.realpath = (p) => (p === dir ? onFakeDisk(disk, p).normalize('NFD') : onFakeDisk(disk, p));
    });
    expect(e).toMatchObject({ code: 'CONFLICT', message: 'Échec simulé du lot.' });
    expect(existsSync(batchDir)).toBe(false);
  });

  it('chemin réel impossible à relever : retiré comme avant (jamais un reliquat de plus pour un dossier sain)', async () => {
    let batchDir = '';
    const e = await failingImport((dir) => {
      batchDir = dir;
      IMPORT_PLACE.realpath = () => {
        throw Object.assign(new Error('EIO: i/o error, realpath'), { code: 'EIO' });
      };
    });
    expect(e).toMatchObject({ code: 'CONFLICT', message: 'Échec simulé du lot.' });
    expect(existsSync(batchDir)).toBe(false);
  });
});
