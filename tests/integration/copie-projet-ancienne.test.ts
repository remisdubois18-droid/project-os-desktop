/**
 * D-619 : dossier d'un projet dont la copie et le fichier de clé datent d'avant une mise à jour de Project OS. Le premier passage refait la
 * copie, même si rien n'a changé, et le fichier de clé dit aux versions 0.9 de ne plus rien y prendre.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { projectKeysOf } from '../../src/backend/modules/projectcopy';
import { COPY_TIMES } from '../../src/backend/modules/projectcopy/deposit';
import { sha256Hex } from '../../src/backend/modules/projectcopy/crypto';
import { parseKeyFile, resealedForWorkspace, serializeKeyFile, type ProjectKeyFile } from '../../src/backend/modules/projectcopy/key-file';
import { readProjectsKeys } from '../../src/backend/modules/projectcopy/projects-key';
import { openSealedFile, sealFile } from '../../src/backend/modules/projectcopy/sealed-file';
import { parseProjectCopyName, PROJECT_COPY_LIMITS, projectCopyFileName, projectKeyFileName } from '../../src/core/contracts/project-copy';
import { PROJECT_FOLDER_MARKER, type ProjectFolderMarker } from '../../src/core/contracts/project-folder';
import { METHOD_KEY, poste, sql, testEnv, type TestEnv } from './f1a-montage';

type Station = { app: BackendApp; directory: string; secrets: MemorySecretStore };
const TIMES = { ...COPY_TIMES };
const PROJECT_PW = 'essai-du-projet-ouvert';

let env: TestEnv;
let a: Station;
let folder: string;
let projectId: string;

const call = (x: Station, m: string, p?: unknown): Promise<any> => (x.app.call as (m: string, p?: unknown) => Promise<any>).call(x.app, m, p);
const inside = (...p: string[]) => join(folder, '.project-os', ...p);
const copies = () => readdirSync(inside()).filter((n) => parseProjectCopyName(n) !== null);
const marker = () => JSON.parse(readFileSync(join(folder, PROJECT_FOLDER_MARKER), 'utf8')) as ProjectFolderMarker;
const keyFile = (): ProjectKeyFile => {
  const m = marker();
  const reading = parseKeyFile(readFileSync(inside(projectKeyFileName(m.folderId))), m);
  if (reading.kind !== 'ok') throw new Error(`fichier de clé : ${reading.kind}`);
  return reading.file;
};
const ring = () => projectKeysOf(a.app.requireSession()).ring(projectId)!;

beforeEach(async () => {
  Object.assign(COPY_TIMES, TIMES, { tickMs: 24 * 3600_000 });
  env = testEnv();
  a = await poste(env, 'Alice');
  projectId = (await call(a, 'projects.create', { name: 'École Jaurès', methodKey: METHOD_KEY })).id as string;
  folder = join(env.root, 'entreprise', 'École');
  mkdirSync(folder, { recursive: true });
  await call(a, 'projectfolder.move', { projectId, folderPath: folder });
  await call(a, 'projectcopy.setPassword', { projectId, password: PROJECT_PW });
  expect(await call(a, 'projectcopy.update', { projectId })).toMatchObject({ status: 'upToDate' });
});
afterEach(() => {
  Object.assign(COPY_TIMES, TIMES);
  env.cleanup();
});

/** Le dossier et la base comme une version 0.9.1 les laisse : fichier de clé en version 1, structure de la copie jamais notée. */
function asBefore(): void {
  const { db } = a.app.requireSession();
  const old = serializeKeyFile(resealedForWorkspace({ ...keyFile(), formatVersion: 1 }, ring(), readProjectsKeys(db)!.now));
  writeFileSync(inside(projectKeyFileName(marker().folderId)), old);
  db.run('UPDATE project_copy_keys SET key_file = ?, known_sha256 = ?, placed_sha256 = ?', old, JSON.stringify([sha256Hex(old)]), sha256Hex(old));
  db.run('UPDATE project_copies SET structure = NULL');
}

describe('après une mise à jour de Project OS', () => {
  it('rien n’a changé dans le projet : la copie est dite à refaire, puis refaite, et une seule fois', async () => {
    asBefore();
    const [before] = copies();
    expect(await call(a, 'projectcopy.state', { projectId })).toMatchObject({ status: 'behind', late: false });
    expect(await call(a, 'projectcopy.update', { projectId })).toMatchObject({ status: 'upToDate' });
    const after = copies();
    expect(after).toHaveLength(2);
    expect(after).toContain(before);
    await call(a, 'projectcopy.update', { projectId });
    expect(copies()).toEqual(after);
  });

  it('fichier de clé : passé en version 2 avec le même mot de passe ; un autre ordinateur reprend le projet', async () => {
    asBefore();
    expect(keyFile().formatVersion).toBe(1);
    await call(a, 'projectcopy.update', { projectId });
    expect(keyFile().formatVersion).toBe(2);
    expect(await call(a, 'projectcopy.state', { projectId })).toMatchObject({ keyRefusal: null, sharing: { password: true, waiting: false, dropped: false } });
    const b = (await poste(env, 'Bob')) as Station;
    expect(await call(b, 'projectcopy.open', { folderPath: folder, password: PROJECT_PW, accepted: [] })).toMatchObject({ unreadable: 0, newer: 0, continuations: [{ relation: 'new', problems: [] }] });
  });

  it('fichier de clé en version 1, posé à moitié ou sans l’enveloppe du mot de passe : reconnu et réparé', async () => {
    const place = () => inside(projectKeyFileName(marker().folderId));
    for (const harm of [(f: ProjectKeyFile) => serializeKeyFile(f).slice(0, 300), (f: ProjectKeyFile) => serializeKeyFile({ ...f, envelopes: { ...f.envelopes, password: null } })]) {
      asBefore();
      writeFileSync(place(), harm(keyFile()));
      await call(a, 'projectcopy.update', { projectId });
      expect(await call(a, 'projectcopy.state', { projectId })).toMatchObject({ keyRefusal: null, sharing: { password: true } });
      expect(keyFile()).toMatchObject({ formatVersion: 2, envelopes: { password: { kdf: 'scrypt' } } });
    }
  });

  it('fichier de clé en version 1, pas encore repassé par ici : il s’ouvre toujours', async () => {
    asBefore();
    const b = (await poste(env, 'Bob')) as Station;
    expect(await call(b, 'projectcopy.open', { folderPath: folder, password: PROJECT_PW, accepted: [] })).toMatchObject({ unreadable: 0, continuations: [{ relation: 'new', problems: [] }] });
  });

  it('copie faite par une version plus récente : comptée à part, jamais dite abîmée', async () => {
    const name = copies()[0]!;
    const { content } = await openSealedFile(readFileSync(inside(name)), ring(), 'state', PROJECT_COPY_LIMITS.fileBytes);
    const eol = content.indexOf(10);
    const header = JSON.parse(content.subarray(0, eol).toString('utf8')) as { formatVersion: number };
    const sealed = await sealFile(ring(), 'state', Buffer.concat([Buffer.from(`${JSON.stringify({ ...header, formatVersion: 99 })}\n`), content.subarray(eol + 1)]));
    writeFileSync(inside(projectCopyFileName(parseProjectCopyName(name)!.stationTag, sealed.header.id)), sealed.data);
    expect(await call(a, 'projectcopy.open', { folderPath: folder, accepted: [] })).toMatchObject({ newer: 1, unreadable: 0 });
    expect(sql(a.app, 'SELECT 1 FROM project_copies')).toHaveLength(1);
  });
});
