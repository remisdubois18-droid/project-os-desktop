/**
 * Chaînage du Journal par empreinte (audit du 2026-12-16, DATA-N12, D-397).
 *
 * Chaque ligne de `events` reçoit, dans la table `event_chain`, deux empreintes SHA-256 :
 * - `payload_sha256` : empreinte de son contenu effaçable (`changes`, `data`), gardée telle quelle quand une suppression
 *   définitive (D-326) remplace ce contenu par un jeton ;
 * - `chain_sha256` : empreinte de la ligne précédente de la chaîne, des colonnes fixes de la ligne (numéro, identifiant, date,
 *   auteur, projet, genre, élément, action, corrélation) et de `payload_sha256`.
 *
 * Le contrôle du Journal (`backup.auditIntegrity`) recalcule la chaîne : une ligne réécrite hors du logiciel, même avec ses
 * protections remises à l'identique, rompt la chaîne à partir de cette ligne. Limite dite à l'écran : une personne qui détient
 * la clé de la base peut aussi recalculer toute la chaîne ; l'empreinte de fin, notée ailleurs (sauvegarde, papier), le révèle.
 *
 * La chaîne est prolongée par le logiciel juste après chaque écriture d'événements (`extendEventChain`), dans la même
 * transaction et pour les seules lignes qu'il vient d'écrire : historique d'une session, copie restaurée, fichier de projet
 * repris ; la migration `core.0022_event_chain` chaîne les lignes d'avant. Une ligne ajoutée hors du logiciel reste donc hors
 * chaîne, même après une écriture suivante du logiciel, et le contrôle la compte.
 */
import { createHash } from 'node:crypto';
import type { Db } from '../db/sqlite';
import { isPurgedEventData } from '../../core/trash';

interface EventRow {
  seq: number;
  id: string;
  at: string;
  actor_id: string | null;
  actor_name: string | null;
  project_id: string | null;
  entity_kind: string;
  entity_id: string;
  action: string;
  changes: string;
  data: string | null;
  correlation_id: string | null;
}

const EVENT_COLUMNS = 'seq, id, at, actor_id, actor_name, project_id, entity_kind, entity_id, action, changes, data, correlation_id';
const BATCH = 1000;
const sha256 = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');

/** Empreinte du contenu effaçable d'une ligne : `changes` et `data`, textes exacts de la base. */
export const payloadHash = (row: Pick<EventRow, 'changes' | 'data'>): string => sha256(JSON.stringify([row.changes, row.data]));

/** Maillon de la chaîne : maillon précédent (`''` pour la première ligne), colonnes fixes de la ligne, empreinte du contenu. */
export function chainHash(previous: string, row: Omit<EventRow, 'changes' | 'data'>, payload: string): string {
  return sha256(
    JSON.stringify([previous, row.seq, row.id, row.at, row.actor_id, row.actor_name, row.project_id, row.entity_kind, row.entity_id, row.action, row.correlation_id, payload]),
  );
}

/** Dernier maillon écrit, ou `null` sur une chaîne vide. */
export function chainHead(db: Db): { seq: number; chain: string } | null {
  const row = db.get<{ seq: number; chain_sha256: string }>('SELECT seq, chain_sha256 FROM event_chain ORDER BY seq DESC LIMIT 1');
  return row ? { seq: Number(row.seq), chain: row.chain_sha256 } : null;
}

/** Plus grand numéro d'événement écrit : à relever avant d'écrire des événements, pour `extendEventChain`. */
export const lastEventSeq = (db: Db): number => Number(db.get<{ seq: number | null }>('SELECT max(seq) AS seq FROM events')?.seq ?? 0);

/**
 * Chaîne les événements de numéro supérieur à `writtenAfter` (relevé par `lastEventSeq` avant de les écrire) et au dernier
 * maillon ; sans `writtenAfter`, toutes les lignes après le dernier maillon (migration des lignes d'avant). Les lignes de numéro
 * inférieur restées hors chaîne (ajoutées hors du logiciel) y restent. À appeler dans la transaction qui vient d'écrire ; sans
 * effet si la table de la chaîne n'existe pas encore (base avant `core.0022_event_chain`). Rend le nombre de lignes chaînées.
 */
export function extendEventChain(db: Db, writtenAfter?: number): number {
  if (!db.get("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'event_chain'")) return 0;
  const head = chainHead(db);
  let previous = head?.chain ?? '';
  let after = Math.max(head?.seq ?? 0, writtenAfter ?? 0);
  let n = 0;
  for (;;) {
    const rows = db.all<EventRow>(`SELECT ${EVENT_COLUMNS} FROM events WHERE seq > ? ORDER BY seq LIMIT ${BATCH}`, after);
    for (const r of rows) {
      const payload = payloadHash(r);
      previous = chainHash(previous, r, payload);
      db.run('INSERT INTO event_chain (seq, payload_sha256, chain_sha256) VALUES (?, ?, ?)', r.seq, payload, previous);
      after = Number(r.seq);
      n++;
    }
    if (rows.length < BATCH) return n;
  }
}

export interface ChainCheck {
  /** Lignes du Journal dont le maillon est présent et juste. */
  chained: number;
  /** Lignes effacées par une suppression définitive : contenu remplacé par un jeton, empreinte d'origine gardée dans la chaîne. */
  purged: number;
  /** Lignes dont le contenu ou les colonnes ne correspondent plus à leur maillon (réécrites hors du logiciel). */
  altered: number;
  /** Première ligne réécrite, pour le message. */
  firstAlteredSeq: number | null;
  /** Lignes sans maillon (ajoutées hors du logiciel) et maillons sans ligne. */
  unchained: number;
  /** Empreinte de fin de la chaîne (dernier maillon), `null` sur un Journal vide. */
  head: string | null;
}

/**
 * Recalcule toute la chaîne, ligne à ligne, par lots. Un maillon faux est compté une fois ; le calcul continue depuis le maillon
 * enregistré (une seule ligne réécrite ne fait pas compter toutes les suivantes).
 */
export function verifyEventChain(db: Db): ChainCheck {
  const out: ChainCheck = { chained: 0, purged: 0, altered: 0, firstAlteredSeq: null, unchained: 0, head: null };
  let previous = '';
  let after = 0;
  for (;;) {
    const rows = db.all<EventRow & { payload_sha256: string | null; chain_sha256: string | null }>(
      `SELECT e.seq, e.id, e.at, e.actor_id, e.actor_name, e.project_id, e.entity_kind, e.entity_id, e.action, e.changes, e.data, e.correlation_id,
              c.payload_sha256, c.chain_sha256
         FROM events e LEFT JOIN event_chain c ON c.seq = e.seq
        WHERE e.seq > ? ORDER BY e.seq LIMIT ${BATCH}`,
      after,
    );
    for (const r of rows) {
      after = Number(r.seq);
      if (r.chain_sha256 === null || r.payload_sha256 === null) {
        out.unchained++;
        continue;
      }
      const payload = payloadHash(r);
      let altered = chainHash(previous, r, r.payload_sha256) !== r.chain_sha256;
      if (!altered && payload !== r.payload_sha256) {
        if (purgedRow(r)) out.purged++;
        else altered = true;
      }
      if (altered) {
        out.altered++;
        out.firstAlteredSeq ??= Number(r.seq);
      } else out.chained++;
      previous = r.chain_sha256;
    }
    if (rows.length < BATCH) break;
  }
  const orphans = db.get<{ n: number }>('SELECT count(*) AS n FROM event_chain c WHERE NOT EXISTS (SELECT 1 FROM events e WHERE e.seq = c.seq)');
  out.unchained += Number(orphans?.n ?? 0);
  out.head = chainHead(db)?.chain ?? null;
  return out;
}

function purgedRow(r: Pick<EventRow, 'changes' | 'data'>): boolean {
  if (r.changes !== '[]' || r.data === null) return false;
  try {
    return isPurgedEventData(JSON.parse(r.data));
  } catch {
    return false;
  }
}
