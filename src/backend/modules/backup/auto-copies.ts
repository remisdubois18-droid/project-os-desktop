/**
 * Copies de sécurité d'avant mise à jour (`files/backup/auto/`, écrites par le crochet `beforeMigrate`) : conservation et
 * suppression (audit du 21/12/2026, RCD-09 et FSE-11 ; une seule règle pour les deux constats).
 *
 * - **Conservation** : après une mise à jour **réussie** de l'espace (ouverture menée à terme, migrations de la copie
 *   inscrites dans la base), seules les `BEFORE_UPDATE_KEEP` copies les plus récentes sont gardées, celle qui vient d'être
 *   écrite comprise ; les plus anciennes sont effacées. Rien n'est effacé si la copie qui vient d'être écrite n'est pas là.
 * - **Une place par état** (V-11) : une mise à jour qui échoue puis réussit laisse plusieurs copies du même état. Une fois la mise à jour
 *   réussie, la copie qui vient d'être écrite (relue sur le disque à sa création) remplace les autres copies de son état. Les copies d'un
 *   même état plus ancien partagent une place et partent ensemble. Une copie dont l'état n'est pas connu compte pour un état à part.
 * - **Suppression d'une copie** à la demande de la personne (geste « Supprimer… » de la page Sauvegarde, confirmé).
 *
 * Seuls les fichiers que l'application a écrits sont effacés par la conservation : nom `avant-migration-<date>.posbackup`,
 * fichier ordinaire (jamais un lien ni un dossier), dans un dossier des copies qui est vraiment sous l'espace (chemins réels),
 * qui n'est pas en lecture seule (une copie protégée par la personne
 * reste, comme pour la sauvegarde programmée, D-30). L'ordre suit la date du nom, jamais celle du système de fichiers ; la
 * copie qui vient d'être écrite est toujours gardée, même si l'horloge du poste a reculé. Un effacement qui échoue (fichier
 * retenu, droits) laisse la copie : elle sera retirée après la mise à jour suivante. Le contrôle complet des copies à
 * l'affichage (`backup.listAutomatic`, audit ARCH-001) n'est pas allégé : la conservation en borne le nombre.
 */
import { createHash } from 'node:crypto';
import { createReadStream, lstatSync, readdirSync, unlinkSync } from 'node:fs';
import { basename, join } from 'node:path';
import { AUTO_BACKUP_DIR, BACKUP_EXTENSION, archivedState } from '../../../core/backup/format';
import { PosError } from '../../../core/contracts/errors';
import { isWithinDirectory } from '../../util/paths';
import { readArchiveManifest } from './archive';
import { stampOf } from './erased-copies';

/** Nombre de copies de sécurité d'avant mise à jour gardées après une mise à jour réussie (consigne de l'audit du 21/12). */
export const BEFORE_UPDATE_KEEP = 3;

const autoDir = (directory: string) => join(directory, ...AUTO_BACKUP_DIR.split('/'));

/**
 * Dossier des copies vraiment dans l'espace (chemins réels) : un `files`, `backup` ou `auto` remplacé par un lien ou une
 * jonction vers un dossier extérieur (commun à plusieurs espaces, par exemple) n'est jamais nettoyé.
 */
const insideWorkspace = (directory: string) => isWithinDirectory(directory, autoDir(directory), { strict: true });

/** Taille d'une copie du dossier, nommée par `fileName` ; `null` : absente, vide, un lien, ou hors de l'espace. */
export function beforeUpdateCopySize(directory: string, fileName: string): number | null {
  if (basename(fileName) !== fileName) return null;
  try {
    const st = lstatSync(join(autoDir(directory), fileName));
    return st.isFile() && st.size > 0 && insideWorkspace(directory) ? st.size : null;
  } catch {
    return null;
  }
}

/** Fichier ordinaire, inscriptible : une copie que la conservation peut effacer. Lien, dossier, lecture seule : jamais. */
function erasable(path: string): { size: number } | null {
  const st = lstatSync(path);
  if (!st.isFile() || (st.mode & 0o200) === 0) return null;
  return { size: st.size };
}

/**
 * Empreinte du fichier de la base, telle qu'elle est avant la mise à jour : deux tentatives sans travail entre elles donnent la même.
 * La base est déjà ouverte : SQLite a annulé l'écriture qu'une tentative interrompue aurait laissée en suspens, et tout est dans ce seul
 * fichier (journal classique, `sqlite.ts`). `undefined` si elle ne se lit pas : la copie compte alors pour un état à part.
 */
export async function databaseFingerprint(path: string, signal?: AbortSignal): Promise<string | undefined> {
  try {
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(path, signal ? { signal } : {})) hash.update(chunk as Buffer);
    return hash.digest('hex');
  } catch {
    return undefined;
  }
}

/** État de chaque copie d'avant mise à jour du dossier (V-11), lu dans son manifeste ; une copie illisible ou plus ancienne n'y est pas. */
export async function statesOfCopies(directory: string, resolveKey: (keyId: string) => string | null): Promise<Map<string, string>> {
  const dir = autoDir(directory);
  const states = new Map<string, string>();
  if (!insideWorkspace(directory)) return states;
  for (const name of readdirSync(dir)) {
    if (stampOf(name) === null || !name.endsWith(`.${BACKUP_EXTENSION}`)) continue;
    try {
      if (!lstatSync(join(dir, name)).isFile()) continue;
      const state = archivedState(await readArchiveManifest(join(dir, name), { resolveKey }));
      if (state !== null) states.set(name, state);
    } catch {
      /* copie illisible : état inconnu */
    }
  }
  return states;
}

/**
 * Efface les copies d'avant mise à jour en trop, après une mise à jour réussie qui vient d'écrire `justWritten` (nom du
 * fichier). `states` : état des copies qui le disent (`statesOfCopies`). Rend les noms effacés (les plus anciens d'abord). Jamais
 * d'exception pour un fichier : il reste en place.
 */
export function pruneBeforeUpdateCopies(directory: string, justWritten: string, keep: number = BEFORE_UPDATE_KEEP, states: ReadonlyMap<string, string> = new Map()): string[] {
  const dir = autoDir(directory);
  if (!insideWorkspace(directory)) return [];
  // La copie de cette mise à jour doit être là, non vide : sinon rien n'est effacé (aucune copie récente ne remplacerait les autres).
  try {
    const st = lstatSync(join(dir, justWritten));
    if (!st.isFile() || st.size === 0) return [];
  } catch {
    return [];
  }
  const others = readdirSync(dir)
    .filter((name) => name !== justWritten && name.endsWith(`.${BACKUP_EXTENSION}`))
    .flatMap((name) => {
      const at = stampOf(name);
      return at === null ? [] : [{ name, at }];
    })
    // Plus récentes d'abord ; à date égale, ordre du nom (stable d'un poste à l'autre).
    .sort((a, b) => b.at.localeCompare(a.at) || b.name.localeCompare(a.name));
  const current = states.get(justWritten);
  const kept = new Set<string>();
  let places = 1;
  const excess = others.filter(({ name }) => {
    const state = states.get(name) ?? `? ${name}`;
    if (state === current) return true;
    if (kept.has(state)) return false;
    if (places >= keep) return true;
    places += 1;
    kept.add(state);
    return false;
  });
  const deleted: string[] = [];
  for (const f of excess.reverse()) {
    const path = join(dir, f.name);
    try {
      if (!erasable(path)) continue;
      unlinkSync(path);
      deleted.push(f.name);
    } catch {
      /* retenue ou refusée : laissée, retirée après la mise à jour suivante */
    }
  }
  return deleted;
}

/**
 * Supprime une copie de sécurité d'avant mise à jour, à la demande de la personne. `fileName` : nom d'un fichier
 * `.posbackup` du dossier des copies, tel que la liste l'a rendu (jamais un chemin). Refus expliqué : nom qui n'est pas
 * celui d'une copie de ce dossier, copie absente, lien, copie en lecture seule, effacement refusé par le système.
 */
export function deleteBeforeUpdateCopy(directory: string, fileName: string): { fileName: string; size: number } {
  if (basename(fileName) !== fileName || fileName.startsWith('.') || !fileName.toLowerCase().endsWith(`.${BACKUP_EXTENSION}`)) {
    throw new PosError('VALIDATION', 'Ce fichier n’est pas une sauvegarde de sécurité de cet Espace de travail : rien n’a été supprimé.', { fileName });
  }
  if (!insideWorkspace(directory)) {
    throw new PosError('VALIDATION', 'Le dossier des sauvegardes de sécurité mène hors de l’Espace de travail (lien ou jonction) : rien n’a été supprimé.', { fileName });
  }
  const path = join(autoDir(directory), fileName);
  let file: { size: number } | null;
  try {
    file = erasable(path);
  } catch {
    throw new PosError('NOT_FOUND', 'Cette sauvegarde de sécurité n’existe plus : la liste va être relue.', { fileName });
  }
  if (!file) {
    throw new PosError('VALIDATION', 'Cette sauvegarde de sécurité est protégée (lecture seule) ou n’est pas un fichier ordinaire : rien n’a été supprimé. Retirez la protection dans l’explorateur de fichiers si vous voulez vraiment la supprimer.', { fileName });
  }
  try {
    unlinkSync(path);
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') throw new PosError('NOT_FOUND', 'Cette sauvegarde de sécurité n’existe plus : la liste va être relue.', { fileName });
    throw new PosError('VALIDATION', 'Le système a refusé de supprimer cette sauvegarde de sécurité (fichier ouvert par un autre logiciel, droits insuffisants) : rien n’a été supprimé. Fermez le logiciel qui l’utilise puis réessayez.', { fileName, ...(code ? { code } : {}) });
  }
  return { fileName, size: file.size };
}
