/** Magasin des contenus gardés (D-500), avec une clé tirée pour l'essai. */
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { closeSync, openSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { WorkspaceContentStore } from '../../src/backend/content-store/store';
import { sealStored, storedName } from '../../src/backend/content-store/sealed-content';
import type { BackendModule } from '../../src/backend/modules/types';
import type { Db } from '../../src/backend/db/sqlite';
import { contentsKeyOf, type ContentsKey } from '../../src/backend/workspace/contents-key';

const KEY: ContentsKey = { keyId: randomUUID(), key: randomBytes(32) };

export const magasin = (directory: string, modules: readonly BackendModule[] = []) => new WorkspaceContentStore(directory, () => KEY, modules);

/** Nom du fichier chiffré de ce contenu, dans `files/.contents`. */
export const nomChiffre = (sha256: string, key: ContentsKey = KEY): string => `${storedName(key, sha256)}.project-os`;

/** Le même, dans un Espace de travail ouvert par l'application. */
export const fichierGarde = (session: { db: unknown; info: { directory: string } }, sha256: string): string => join(session.info.directory, 'files', '.contents', nomChiffre(sha256, contentsKeyOf(session.db as Db)!));

/** Pose dans `contents` ce contenu substitué, tel que le magasin l'accepterait : chiffré avec la clé de l'essai, et en clair sous son empreinte. */
export function poserPiege(contents: string, body: string): string[] {
  const sha256 = createHash('sha256').update(body).digest('hex');
  const clear = join(contents, sha256);
  const sealed = join(contents, nomChiffre(sha256));
  writeFileSync(clear, body);
  const fd = openSync(clear, 'r');
  try {
    writeFileSync(sealed, Buffer.concat([...sealStored(KEY, { sha256, size: Buffer.byteLength(body) }, fd)]));
  } finally {
    closeSync(fd);
  }
  return [clear, sealed];
}

/** Contenu lu à travers le magasin. */
export const lire = (store: { blocks(sha256: string): Iterable<Buffer> }, { sha256 }: { sha256: string }): string => Buffer.concat([...store.blocks(sha256)]).toString('utf8');
