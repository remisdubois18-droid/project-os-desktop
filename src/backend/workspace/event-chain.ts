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

const chainTables = new WeakSet<Db>();
/** Vrai si la base a la table de la chaîne (gardé en mémoire une fois vu : la table n'est jamais retirée). */
export function hasEventChain(db: Db): boolean {
  if (chainTables.has(db)) return true;
  if (!db.get("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'event_chain'")) return false;
  chainTables.add(db);
  return true;
}

/** Dernier maillon écrit, ou `null` sur une chaîne vide. */
export function chainHead(db: Db): { seq: number; chain: string } | null {
  const row = db.get<{ seq: number; chain_sha256: string }>('SELECT seq, chain_sha256 FROM event_chain ORDER BY seq DESC LIMIT 1');
  return row ? { seq: Number(row.seq), chain: row.chain_sha256 } : null;
}

/** Maillon enregistré de la ligne `seq`, pour comparer à une empreinte notée plus tôt ; `null` si la ligne n'a pas de maillon. */
export function chainAt(db: Db, seq: number): string | null {
  return db.get<{ chain_sha256: string }>('SELECT chain_sha256 FROM event_chain WHERE seq = ?', seq)?.chain_sha256 ?? null;
}

/** Vrai si ce contenu, remis à la ligne `seq`, serait celui que son maillon a retenu ; vrai aussi sans maillon. */
export function fitsChain(db: Db, seq: number, row: Pick<EventRow, 'changes' | 'data'>): boolean {
  const link = hasEventChain(db) ? db.get<{ payload: string }>('SELECT payload_sha256 AS payload FROM event_chain WHERE seq = ?', seq) : undefined;
  return link === undefined || link.payload === payloadHash(row);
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
  if (!hasEventChain(db)) return 0;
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

/**
 * Des lignes du Journal reçues d'une équipe viennent d'être retirées, leur lot refusé après coup (D-532) : la suite se rattache à ce qui reste. Une
 * ligne déjà réécrite ou hors chaîne avant ce retrait reste signalée. Un contenu effacé par une suppression ainsi refusée garde son jeton, reconnu ici.
 * `rewritten` : lignes dont un effacement avait pris le contenu, et que l'équipe vient de rendre avec un autre texte (D-548).
 */
export function rebuildEventChain(db: Db, removed: readonly { seq: number; data: unknown }[], rewritten: readonly number[] = []): void {
  if (!hasEventChain(db) || removed.length + rewritten.length === 0) return;
  const given = new Set(rewritten);
  const undone = new Set(removed.flatMap(({ data }) => purgeOf(data) ?? []));
  let from = Math.min(...removed.map((r) => r.seq), ...rewritten);
  for (const id of undone) from = Math.min(from, Number(db.get<{ seq: number | null }>('SELECT min(seq) AS seq FROM events WHERE data = ?', JSON.stringify({ purged: id }))?.seq ?? from));
  const gone = new Set(removed.map((r) => r.seq));
  const last = db.get<{ chain_sha256: string }>('SELECT c.chain_sha256 FROM event_chain c JOIN events e ON e.seq = c.seq WHERE c.seq < ? ORDER BY c.seq DESC LIMIT 1', from)?.chain_sha256 ?? '';
  let was = last;
  let now = last;
  for (let after = from - 1; ; ) {
    const links = db.all<{ seq: number; payload_sha256: string; chain_sha256: string }>(`SELECT seq, payload_sha256, chain_sha256 FROM event_chain WHERE seq > ? ORDER BY seq LIMIT ${BATCH}`, after);
    if (links.length === 0) break;
    const to = Number(links[links.length - 1]!.seq);
    const rows = new Map(db.all<EventRow>(`SELECT ${EVENT_COLUMNS} FROM events WHERE seq > ? AND seq <= ?`, after, to).map((r) => [Number(r.seq), r]));
    db.run('DELETE FROM event_chain WHERE seq > ? AND seq <= ?', after, to);
    for (const link of links) {
      const seq = Number(link.seq);
      const row = rows.get(seq);
      if (gone.has(seq)) {
        was = link.chain_sha256;
        continue;
      }
      let { payload_sha256: payload, chain_sha256: chain } = link;
      if (row) {
        if (chainHash(was, row, payload) === chain) {
          if (given.has(seq) || undone.has(purgeIdOf(row) ?? '')) payload = payloadHash(row);
          chain = chainHash(now, row, payload);
        }
        was = link.chain_sha256;
        now = chain;
      }
      db.run('INSERT INTO event_chain (seq, payload_sha256, chain_sha256) VALUES (?, ?, ?)', seq, payload, chain);
    }
    after = to;
  }
  forgetChainCheck(db);
}

/** Suppression définitive dont cette ligne est la trace. */
function purgeOf(data: unknown): string | null {
  if (typeof data !== 'string') return null;
  try {
    const { purgeId } = (JSON.parse(data) ?? {}) as { purgeId?: unknown };
    return typeof purgeId === 'string' ? purgeId : null;
  } catch {
    return null;
  }
}

export interface ChainCheck {
  /** Lignes du Journal dont le maillon est présent et juste. */
  chained: number;
  /**
   * Lignes effacées par une suppression définitive : contenu remplacé par un jeton dont la suppression est elle-même au Journal
   * (événement chaîné qui porte ce `purgeId`), empreinte d'origine gardée dans la chaîne.
   */
  purged: number;
  /** Lignes dont le contenu ou les colonnes ne correspondent plus à leur maillon (réécrites hors du logiciel). */
  altered: number;
  /** Première ligne réécrite, pour le message. */
  firstAlteredSeq: number | null;
  /** Lignes sans maillon (ajoutées hors du logiciel) et maillons sans ligne. */
  unchained: number;
  /** Empreinte de fin de la chaîne (dernier maillon) et son numéro de ligne, `null` sur un Journal vide. */
  head: string | null;
  headSeq: number | null;
}

interface ChainProgress {
  after: number;
  previous: string;
  chained: number;
  purged: number;
  altered: number;
  firstAlteredSeq: number | null;
  unchained: number;
}
/**
 * Relevé déjà fait sur cette base ouverte : seules les lignes au-delà sont recalculées à l'affichage suivant du Journal (un Journal
 * de 300 000 lignes coûte plusieurs secondes). Chaque ouverture de l'espace recalcule tout ; une suppression définitive oublie le
 * relevé (`forgetChainCheck`), puisqu'elle remplace des contenus déjà vérifiés.
 */
const progressOf = new WeakMap<Db, ChainProgress>();
const forgotten = new WeakMap<Db, number>();
export function forgetChainCheck(db: Db): void {
  progressOf.delete(db);
  forgotten.set(db, (forgotten.get(db) ?? 0) + 1);
}

/**
 * Recalcule la chaîne, ligne à ligne, par lots, depuis le dernier relevé de cette base ouverte. Un maillon faux est compté une
 * fois ; le calcul continue depuis le maillon enregistré (une seule ligne réécrite ne fait pas compter toutes les suivantes).
 */
export function verifyEventChain(db: Db): ChainCheck {
  const steps = chainSteps(db);
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}

const CHAIN_TRIES = 3;
/**
 * Même contrôle, qui rend la main entre deux lots (`pause`, D-1121). Des lignes ajoutées entre-temps sont lues à leur tour ; un effacement ou
 * une annulation change des lignes peut-être déjà lues : le contrôle repart, puis se fait d'une traite si cela se répète.
 */
export async function verifyEventChainApart(db: Db, pause: () => Promise<void>): Promise<ChainCheck> {
  const state = () => `${forgotten.get(db) ?? 0}:${db.generation}`;
  for (let attempt = 0; attempt < CHAIN_TRIES; attempt++) {
    const before = state();
    const steps = chainSteps(db);
    for (;;) {
      const step = steps.next();
      if (step.done) return step.value;
      await pause();
      if (state() !== before) break;
    }
  }
  return verifyEventChain(db);
}

function* chainSteps(db: Db): Generator<void, ChainCheck> {
  const p: ChainProgress = { ...(progressOf.get(db) ?? { after: 0, previous: '', chained: 0, purged: 0, altered: 0, firstAlteredSeq: null, unchained: 0 }) };
  let purgeIds: Set<string> | null = null;
  const knownPurge = (id: string): boolean => {
    // Suppression au Journal : `purgeId` de sa trace, ou `earlierPurges` de l'effacement d'un projet qui a emporté ces traces.
    purgeIds ??= new Set(
      db
        .all<{ id: string }>(
          `SELECT json_extract(data, '$.purgeId') AS id FROM events WHERE data IS NOT NULL AND json_valid(data) AND json_type(data, '$.purgeId') = 'text'
           UNION SELECT j.value FROM events, json_each(events.data, '$.earlierPurges') AS j
            WHERE events.action = 'project_purged' AND events.data IS NOT NULL AND json_valid(events.data) AND json_type(events.data, '$.earlierPurges') = 'array'`,
        )
        .map((r) => r.id),
    );
    return purgeIds.has(id);
  };
  for (;;) {
    const rows = db.all<EventRow & { payload_sha256: string | null; chain_sha256: string | null }>(
      `SELECT e.seq, e.id, e.at, e.actor_id, e.actor_name, e.project_id, e.entity_kind, e.entity_id, e.action, e.changes, e.data, e.correlation_id,
              c.payload_sha256, c.chain_sha256
         FROM events e LEFT JOIN event_chain c ON c.seq = e.seq
        WHERE e.seq > ? ORDER BY e.seq LIMIT ${BATCH}`,
      p.after,
    );
    for (const r of rows) {
      p.after = Number(r.seq);
      if (r.chain_sha256 === null || r.payload_sha256 === null) {
        p.unchained++;
        continue;
      }
      let altered = chainHash(p.previous, r, r.payload_sha256) !== r.chain_sha256;
      if (!altered && payloadHash(r) !== r.payload_sha256) {
        const purgeId = purgeIdOf(r);
        if (purgeId !== null && knownPurge(purgeId)) p.purged++;
        else altered = true;
      }
      if (altered) {
        p.altered++;
        p.firstAlteredSeq ??= Number(r.seq);
      } else p.chained++;
      p.previous = r.chain_sha256;
    }
    if (rows.length < BATCH) break;
    yield;
  }
  progressOf.set(db, p);
  const orphans = db.get<{ n: number }>('SELECT count(*) AS n FROM event_chain c WHERE NOT EXISTS (SELECT 1 FROM events e WHERE e.seq = c.seq)');
  const head = chainHead(db);
  return {
    chained: p.chained,
    purged: p.purged,
    altered: p.altered,
    firstAlteredSeq: p.firstAlteredSeq,
    unchained: p.unchained + Number(orphans?.n ?? 0),
    head: head?.chain ?? null,
    headSeq: head?.seq ?? null,
  };
}

/** Identifiant de la suppression définitive portée par une ligne effacée (`changes` vide, `data` = jeton seul), sinon `null`. */
function purgeIdOf(r: Pick<EventRow, 'changes' | 'data'>): string | null {
  if (r.changes !== '[]' || r.data === null) return null;
  try {
    const data: unknown = JSON.parse(r.data);
    return isPurgedEventData(data) ? data.purged : null;
  } catch {
    return null;
  }
}
