/** Magasin des contenus gardés (D-500), avec une clé tirée pour l'essai. */
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { WorkspaceContentStore } from '../../src/backend/content-store/store';
import { sealStored, sourceBytes, storedName } from '../../src/backend/content-store/sealed-content';
import type { BackendModule } from '../../src/backend/modules/types';
import type { Db } from '../../src/backend/db/sqlite';
import { readFileSync } from '../../src/backend/util/fs';
import { contentsKeyOf, type ContentsKey } from '../../src/backend/workspace/contents-key';
import { keptContentsOf } from '../../src/backend/workspace/kept-contents';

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
    writeFileSync(sealed, Buffer.concat([...sealStored(KEY, { sha256, size: Buffer.byteLength(body) }, sourceBytes(fd))]));
  } finally {
    closeSync(fd);
  }
  return [clear, sealed];
}

/** Contenu lu à travers le magasin. */
export const lire = (store: { blocks(sha256: string): Iterable<Buffer> }, { sha256 }: { sha256: string }): string => Buffer.concat([...store.blocks(sha256)]).toString('utf8');

type Application = { requireSession(): { db: unknown; info: { directory: string } } };

/** Fichier du disque derrière ce chemin : le fichier chiffré si l'application garde ce contenu, sinon le fichier lui-même. */
export function surDisque(app: Application, path: string): string {
  const sha256 = /[\\/]\.contents[\\/]([0-9a-f]{64})[\\/]/.exec(path)?.[1];
  return sha256 === undefined ? path : fichierGarde(app.requireSession(), sha256);
}

/** Le même, d'après le chemin que la base cite pour une version ou un modèle de document. */
export function versionSurDisque(app: Application, relativePath: string): string {
  const s = app.requireSession();
  const row = (s.db as Db).get<{ sha256: string }>(
    'SELECT sha256 FROM document_versions WHERE relative_path = ? UNION SELECT sha256 FROM document_template_versions WHERE relative_path = ?',
    relativePath,
    relativePath,
  );
  const garde = row && fichierGarde(s, row.sha256);
  return garde !== undefined && existsSync(garde) ? garde : join(s.info.directory, ...relativePath.split('/'));
}

/** Remet cette version en clair à sa place d'avant, comme un Espace de travail qui date d'avant D-500 ou qui vient d'une sauvegarde. */
export function remettreEnClair(app: Application, relativePath: string): string {
  const bytes = octetsDeVersion(app, relativePath);
  const sealed = versionSurDisque(app, relativePath);
  const clear = join(app.requireSession().info.directory, ...relativePath.split('/'));
  mkdirSync(dirname(clear), { recursive: true });
  writeFileSync(clear, bytes, { mode: 0o444 });
  if (sealed !== clear) rmSync(sealed, { force: true });
  return clear;
}

/** Ce qui reste dans ce dossier temporaire, sans le dossier privé des copies prêtées : il part à la fermeture, et doit être vide d'ici là. */
export const sansCopiesPretees = (dir: string): string[] => readdirSync(dir).filter((name) => !name.startsWith('project-os-copies-') || readdirSync(join(dir, name)).some((copy) => copy.startsWith('copie-')));

/** Octets d'une version ou d'un modèle, tels que l'application les lit. */
export function octetsDeVersion(app: Application, relativePath: string): Buffer {
  const s = app.requireSession();
  const { sha256 } = (s.db as Db).get<{ sha256: string }>('SELECT sha256 FROM document_versions WHERE relative_path = ? UNION SELECT sha256 FROM document_template_versions WHERE relative_path = ?', relativePath, relativePath)!;
  const kept = keptContentsOf(s.db as Db)!;
  return readFileSync(kept.holds(sha256) ? kept.pathOf(sha256, 'version') : join(s.info.directory, ...relativePath.split('/')));
}

/** Le même en texte, ou `null` si son contenu n'est pas sur ce poste. */
export function lireVersion(app: Application, relativePath: string): string | null {
  try {
    return octetsDeVersion(app, relativePath).toString('utf8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw e;
  }
}

/** Fichier chiffré du fichier d'origine gardé avec cette version importée. */
export function originalSurDisque(app: Application, versionId: string): string {
  const s = app.requireSession();
  return fichierGarde(s, (s.db as Db).get<{ sha256: string }>("SELECT sha256 FROM stored_contents WHERE use = 'document_original' AND owner_id = ?", versionId)!.sha256);
}

/** Contenu gardé sous cette empreinte, ou encore en clair à sa place `rel` ; `null` : ni l'un ni l'autre. */
function octetsGardes(app: Application, { rel, sha256 }: { rel: string; sha256: string }): Buffer | null {
  const s = app.requireSession();
  const kept = keptContentsOf(s.db as Db)!;
  const clear = join(s.info.directory, ...rel.split('/'));
  if (kept.holds(sha256)) return readFileSync(kept.pathOf(sha256, 'contenu'));
  return existsSync(clear) ? readFileSync(clear) : null;
}

const sonCite = (app: Application, recordingId: string): { rel: string; sha256: string } => (app.requireSession().db as Db).get<{ rel: string; sha256: string }>('SELECT file_path AS rel, sha256 FROM recordings WHERE id = ?', recordingId)!;

/** Son de cet enregistrement, tel que l'application le lit ; `null` : il n'est plus sur ce poste. */
export const octetsDuSon = (app: Application, recordingId: string): Buffer | null => octetsGardes(app, sonCite(app, recordingId));

/** Fichier chiffré du son de cet enregistrement. */
export const sonSurDisque = (app: Application, recordingId: string): string => fichierGarde(app.requireSession(), sonCite(app, recordingId).sha256);

/** Remet ce son en clair à sa place d'avant D-500. */
export function sonEnClair(app: Application, recordingId: string): string {
  const { rel } = sonCite(app, recordingId);
  const bytes = octetsDuSon(app, recordingId)!;
  const clear = join(app.requireSession().info.directory, ...rel.split('/'));
  rmSync(sonSurDisque(app, recordingId), { force: true });
  mkdirSync(dirname(clear), { recursive: true });
  writeFileSync(clear, bytes);
  return clear;
}

/** Fichier source gardé avec cet import, tel que l'application le lit ; `null` : il n'est plus sur ce poste. */
export const octetsImportes = (app: Application, batchId: string): Buffer | null =>
  octetsGardes(app, (app.requireSession().db as Db).get<{ rel: string; sha256: string }>('SELECT stored_path AS rel, file_sha256 AS sha256 FROM import_batches WHERE id = ?', batchId)!);

/** Noms des contenus rangés dans le magasin, pour vérifier qu'un geste refusé n'y laisse rien. */
export function contenusGardes(app: Application): string[] {
  const contents = join(app.requireSession().info.directory, 'files', '.contents');
  return existsSync(contents) ? readdirSync(contents).sort() : [];
}

/** Vrai pendant qu'un contenu s'écrit dans le magasin. */
const depotEnCours = (directory: string): boolean => {
  const contents = join(directory, 'files', '.contents');
  return existsSync(contents) && readdirSync(contents).some((name) => name.startsWith('.pos-tmp-'));
};

/** Attend qu'un contenu s'écrive dans le magasin, pour agir pendant la copie. */
export async function attendreDepot(directory: string): Promise<void> {
  for (const end = Date.now() + 20_000; !depotEnCours(directory); await new Promise((r) => setImmediate(r))) if (Date.now() > end) throw new Error('Aucun contenu ne s’écrit dans le magasin.');
}

/** Sons décodés prêts pour le moteur du poste : dans le dossier privé, ou laissés dans l'Espace de travail par une version d'avant. */
export function sonsDuMoteur(app: Application): string[] {
  const s = app.requireSession();
  const before = join(s.info.directory, 'files', 'recordings', '.local-stt');
  return [...(existsSync(before) ? readdirSync(before) : []), ...readdirSync(keptContentsOf(s.db as Db)!.privateDir()).filter((name) => name.endsWith('.wav'))];
}
