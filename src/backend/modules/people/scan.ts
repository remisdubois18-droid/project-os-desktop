/**
 * Lecture de **tous** les textes de l'espace, table par table (FDP-08, FDP-09, D-469) : seule base de « Tout ce qui la concerne » et du
 * contrôle « cette personne n'est plus citée nulle part ». La liste des tables vient de la base, pas d'une liste écrite à la main : une
 * table ajoutée par un module est lue d'office (l'essai `fdp08-tout-ce-qui-la-concerne` exige seulement qu'elle soit classée).
 */
import { quoteIdent, type Db } from '../../db/sqlite';
import { isSecretRow } from '../../workspace/recovery-file';

export interface ScanTable {
  name: string;
  columns: string[];
  /** Colonnes qui peuvent porter un nom : texte, hors identifiants, empreintes et chemins de fichiers. */
  text: string[];
  rowid: boolean;
}

/** Identifiants, empreintes, clés techniques, chemins : jamais un nom de personne saisi. */
const TECHNICAL = /^(id|key|ref|seq|changes_key)$|(_id|_ids|sha256|_key|checksum|fingerprint|_path|nonce|token)$|^(checksum|fingerprint|public_key|signature|authority|client_id|tenant)$/;

/** Tables jamais lues : compteurs et mécanique interne, réponses anonymes (jamais rattachées à une personne), réglages d'affichage. */
export const UNSCANNED_TABLES: ReadonlySet<string> = new Set([
  '_migrations',
  'event_chain',
  'stored_contents',
  'survey_ballot_answers',
  'survey_ballot_counts',
  'ui_preferences',
  'activity_seen',
  'project_copy_keys',
  'project_copy_own_signatures',
  'project_events_aside',
  'project_takes_begun',
]);

export function scanTables(db: Db): ScanTable[] {
  return db
    .all<{ name: string; sql: string }>("SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' ORDER BY name")
    .filter((t) => !UNSCANNED_TABLES.has(t.name) && !/^\s*CREATE\s+VIRTUAL/i.test(t.sql))
    .map((t) => {
      const info = db.all<{ name: string; type: string }>(`PRAGMA table_info(${quoteIdent(t.name)})`);
      return {
        name: t.name,
        columns: info.map((c) => c.name),
        text: info.filter((c) => /TEXT|CHAR|^$/i.test(c.type) && !TECHNICAL.test(c.name)).map((c) => c.name),
        rowid: !/WITHOUT\s+ROWID/i.test(t.sql),
      };
    });
}

/**
 * Lignes d'une table, par pages : la mémoire est bornée à une page, et l'appelant peut rendre la main entre deux. Les lignes de la clé de
 * secours et de la clé des projets ne sont jamais rendues.
 */
export function* scanPages(db: Db, t: ScanTable, page = 300): Generator<Record<string, unknown>[]> {
  if (!t.rowid) {
    yield db.all<Record<string, unknown>>(`SELECT * FROM ${quoteIdent(t.name)}`).filter((row) => !isSecretRow(t.name, row));
    return;
  }
  for (let after = Number.MIN_SAFE_INTEGER; ; ) {
    const rows = db.all<Record<string, unknown>>(`SELECT rowid AS _scan_rowid, * FROM ${quoteIdent(t.name)} WHERE rowid > ? ORDER BY rowid LIMIT ?`, after, page);
    if (rows.length > 0) yield rows.filter((row) => !isSecretRow(t.name, row));
    if (rows.length < page) return;
    after = rows.at(-1)!._scan_rowid as number;
  }
}

/** Textes d'une cellule : la cellule elle-même, ou chaque texte (et chaque clé) d'une valeur JSON, avec le nom du champ qui le porte. */
export function cellTexts(value: unknown): { key: string | null; text: string }[] {
  if (typeof value !== 'string' || value === '') return [];
  if (value[0] === '{' || value[0] === '[') {
    let parsed: unknown;
    try {
      parsed = JSON.parse(value);
    } catch {
      return [{ key: null, text: value }];
    }
    const out: { key: string | null; text: string }[] = [];
    const walk = (v: unknown, key: string | null): void => {
      if (typeof v === 'string') out.push({ key, text: v });
      else if (Array.isArray(v)) for (const x of v) walk(x, key);
      else if (v !== null && typeof v === 'object') {
        for (const [k, x] of Object.entries(v)) {
          out.push({ key: null, text: k });
          walk(x, k);
        }
      }
    };
    walk(parsed, null);
    return out;
  }
  return [{ key: null, text: value }];
}
