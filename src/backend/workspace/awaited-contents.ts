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
/** `coming` : il viendra lors d'un prochain échange ; `stopped` : le partage s'est arrêté avant ; `null` : ce contenu n'est pas attendu. */
export function awaitedState(db: Db, sha256: string): AwaitedState | null {
  const row = hasTable(db) ? db.get<{ coming: number }>(`SELECT coming FROM ${AWAITED_CONTENTS_TABLE} WHERE content = ?`, sha256) : undefined;
  return row === undefined ? null : row.coming === 1 ? 'coming' : 'stopped';
}
export const awaitedField = (db: Db, sha256: string): { awaited?: AwaitedState } => {
  const awaited = awaitedState(db, sha256);
  return awaited === null ? {} : { awaited };
};

const hasTable = (db: Db): boolean => db.get("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ?", AWAITED_CONTENTS_TABLE) !== undefined;

/** Refus d'un geste qui a besoin d'un fichier attendu. `what` : « Le fichier de la version 3 ». */
export const awaitedRefusal = (what: string, state: AwaitedState): PosError =>
  new PosError('NOT_FOUND', state === 'coming' ? `${what} n’est pas encore arrivé sur cet ordinateur. Il viendra de l’équipe lors d’un prochain échange.` : `${what} n’est jamais arrivé sur cet ordinateur : le partage du projet s’est arrêté avant. Demandez-le à un collègue.`, { reason: 'awaited' });
