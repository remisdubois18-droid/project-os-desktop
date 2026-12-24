/**
 * Fichiers que l'équipe n'a pas encore apportés sur cet ordinateur (D-538). La fiche ou la version arrive d'abord, son fichier ensuite : d'ici là
 * il n'est ni perdu ni abîmé. La liste est dans la base, tenue par `modules/team/files` : une sauvegarde faite entre-temps la porte, et se restaure
 * sans réclamer ce qui n'est jamais venu.
 */
import { PosError } from '../../core/contracts/errors';
import type { AwaitedState } from '../../core/contracts/api/documents-versions';
import type { Db } from '../db/sqlite';

export const AWAITED_CONTENTS_TABLE = 'team_files_awaited';

/** Empreintes attendues ; aucune hors d'une équipe, ou dans une base d'avant. */
export function awaitedContents(db: Db): ReadonlySet<string> {
  if (!hasTable(db)) return new Set();
  return new Set(db.all<{ content: string }>(`SELECT content FROM ${AWAITED_CONTENTS_TABLE}`).map((r) => r.content));
}
/** Ce qui cite un fichier : une ligne d'une de ces tables, ou une version pour son fichier d'origine. */
export interface Citer {
  source: 'document_versions' | 'document_template_versions' | 'card_files' | 'meeting_attachments' | 'original';
  owner: string;
}
/**
 * `coming` : il viendra lors d'un prochain échange ; `stopped` : le partage s'est arrêté avant ; `null` : ce contenu n'est pas attendu. `by` : la
 * ligne qui le cite.
 */
export function awaitedState(db: Db, sha256: string, by: Citer): AwaitedState | null {
  if (!hasTable(db)) return null;
  const row = db.get<{ coming: number }>(`SELECT coming FROM ${AWAITED_CONTENTS_TABLE} WHERE content = ?`, sha256);
  if (row !== undefined) return row.coming === 1 ? 'coming' : 'stopped';
  if (!isUnproven(db, { sha256, by })) return null;
  const isShared = db.get(
    "SELECT 1 AS x FROM team_files_doubted d JOIN team_scopes s ON s.closed_at IS NULL AND (d.of_project = '' OR s.of_project = d.of_project) WHERE d.content = ? AND d.source = ? AND d.owner = ?",
    sha256, by.source, by.owner,
  );
  return isShared === undefined ? 'stopped' : 'coming';
}
export const awaitedField = (db: Db, sha256: string, by: Citer): { awaited?: AwaitedState } => {
  const awaited = awaitedState(db, sha256, by);
  return awaited === null ? {} : { awaited };
};

/**
 * Une ligne venue de l'équipe cite un contenu que cet ordinateur a déjà, d'un autre projet peut-être, sans que ce collègue ait montré qu'il l'a. Son
 * fichier est « en chemin », même s'il est dans le magasin : l'ouvrir, le joindre ou en générer un document ferait croire que c'est le sien, et le
 * ferait sortir. Tout ce qui lit le fichier d'une ligne par son empreinte passe par ici. Jugé sur la ligne elle-même, jamais sur son chemin : un
 * collègue peut écrire celui d'une autre. `by` nul : écrit sur cet ordinateur seulement.
 */
export const isUnproven = (db: Db, { sha256, by }: { sha256: string; by: Citer | null }): boolean =>
  by !== null && hasTable(db) && db.get('SELECT 1 AS x FROM team_files_doubted WHERE content = ? AND source = ? AND owner = ?', sha256, by.source, by.owner) !== undefined;
/** `isUnproven` pour beaucoup de lignes : sans aucun doute noté, rien n'est lu par ligne. */
export function unprovenIn(db: Db): (file: { sha256: string | null; by: Citer }) => boolean {
  const doubted = new Set(hasTable(db) ? db.all<{ content: string }>('SELECT DISTINCT content FROM team_files_doubted').map((d) => d.content) : []);
  return ({ sha256, by }) => sha256 !== null && doubted.has(sha256) && isUnproven(db, { sha256, by });
}

const hasTable = (db: Db): boolean => db.get("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ?", AWAITED_CONTENTS_TABLE) !== undefined;

/** Refus d'un geste qui a besoin d'un fichier attendu. `what` : « Le fichier de la version 3 ». */
export const awaitedRefusal = (what: string, state: AwaitedState): PosError =>
  new PosError('NOT_FOUND', state === 'coming' ? `${what} n’est pas encore arrivé sur cet ordinateur. Il viendra de l’équipe lors d’un prochain échange.` : `${what} n’est jamais arrivé sur cet ordinateur : le partage du projet s’est arrêté avant. Demandez-le à un collègue.`, { reason: 'awaited' });
