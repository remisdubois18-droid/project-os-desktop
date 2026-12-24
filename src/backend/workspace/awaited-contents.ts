/**
 * Fichiers que l'équipe n'a pas encore apportés sur cet ordinateur (D-538). La fiche ou la version arrive d'abord, son fichier ensuite : d'ici là
 * il n'est ni perdu ni abîmé. Les lignes concernées sont notées dans la base par `modules/team/files/provenance.ts` : une sauvegarde faite
 * entre-temps les porte, et se restaure sans réclamer ce qui n'est jamais venu.
 */
import { PosError } from '../../core/contracts/errors';
import type { AwaitedState } from '../../core/contracts/api/documents-versions';
import { attachmentRefusal, awaitedSentence, type AttachmentKind, type AttachmentRefusal } from '../../core/domain/team-files';
import type { Db } from '../db/sqlite';

const DOUBTED = 'team_files_doubted';

/** Ce qui cite un fichier : une ligne d'une de ces tables, ou une version pour son fichier d'origine. */
export interface Citer {
  source: 'document_versions' | 'document_template_versions' | 'card_files' | 'meeting_attachments' | 'original';
  owner: string;
}
/**
 * `coming` : il viendra lors d'un prochain échange ; `stopped` : le partage s'est arrêté avant ; `null` : cette ligne, `by`, n'attend rien. Jugé
 * ligne par ligne : la même empreinte citée par un collègue ne dit rien du fichier d'une personne d'ici.
 */
export function awaitedState(db: Db, sha256: string, by: Citer): AwaitedState | null {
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

/** Ce qui explique qu'une pièce jointe n'est pas à sa place dans un projet de l'équipe. Vide : elle y était, ou le projet n'a jamais été partagé. */
export interface AbsentAttachment {
  awaited?: AwaitedState;
  refused?: AttachmentRefusal;
}
/** `isHere` : cet ordinateur a le contenu ; un prochain passage le met à sa place s'il ne l'a jamais été. */
export function absentAttachment(db: Db, kind: AttachmentKind, row: { id: string; owner: string; project: string | null; name: string; rel: string; sha256: string }, isHere: boolean): AbsentAttachment {
  if (!hasTable(db)) return {};
  const awaited = awaitedState(db, row.sha256, { source: kind === 'cards' ? 'card_files' : 'meeting_attachments', owner: row.id });
  const isOpen = db.get<{ open: number | null }>('SELECT max(closed_at IS NULL) AS open FROM team_scopes WHERE of_project = ?', row.project)!.open;
  if (awaited === null && isOpen === null) return {};
  const refused = attachmentRefusal(kind, row);
  if (refused !== null) return { refused };
  if (awaited !== null) return { awaited };
  return isHere && isOpen === 1 && db.get('SELECT 1 AS x FROM team_files_posed WHERE rel = ?', row.rel) === undefined ? { awaited: 'coming' } : {};
}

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

const hasTable = (db: Db): boolean => db.get("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ?", DOUBTED) !== undefined;

/** Refus d'un geste qui a besoin d'un fichier attendu. `what` : « Le fichier de la version 3 ». */
export const awaitedRefusal = (what: string, state: AwaitedState): PosError =>
  new PosError('NOT_FOUND', awaitedSentence(what, state), { reason: 'awaited' });
