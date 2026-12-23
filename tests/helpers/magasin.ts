/** Magasin des contenus gardés (D-500), avec une clé tirée pour l'essai. */
import { randomBytes, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { WorkspaceContentStore } from '../../src/backend/content-store/store';
import { storedName } from '../../src/backend/content-store/sealed-content';
import type { BackendModule } from '../../src/backend/modules/types';
import type { Db } from '../../src/backend/db/sqlite';
import { contentsKeyOf, type ContentsKey } from '../../src/backend/workspace/contents-key';

const KEY: ContentsKey = { keyId: randomUUID(), key: randomBytes(32) };

export const magasin = (directory: string, modules: readonly BackendModule[] = []) => new WorkspaceContentStore(directory, () => KEY, modules);

/** Nom du fichier chiffré de ce contenu, dans `files/.contents`. */
export const nomChiffre = (sha256: string, key: ContentsKey = KEY): string => `${storedName(key, sha256)}.project-os`;

/** Le même, dans un Espace de travail ouvert par l'application. */
export const fichierGarde = (session: { db: unknown; info: { directory: string } }, sha256: string): string => join(session.info.directory, 'files', '.contents', nomChiffre(sha256, contentsKeyOf(session.db as Db)!));

/** Contenu lu à travers le magasin. */
export const lire = (store: { blocks(sha256: string): Iterable<Buffer> }, { sha256 }: { sha256: string }): string => Buffer.concat([...store.blocks(sha256)]).toString('utf8');
