/**
 * À qui sert chaque contenu gardé par l'application (D-500) : une ligne de `stored_contents` par usage. Les tables qui citent un contenu la
 * tiennent par des déclencheurs posés dans leur propre migration (`citationTriggers`) : aucune écriture ne peut l'oublier.
 *
 * Un contenu n'est retiré que si cette table **et** toutes les colonnes d'empreinte de la base (sauf `NOT_CONTENTS`) ne le citent plus. En cas
 * de désaccord, il est gardé : une citation oubliée ne doit jamais coûter une ancienne version.
 */
import { SHA256_HEX } from '../../core/contracts/capture';
import { quoteIdent, type Db } from '../db/sqlite';

export const STORED_CONTENTS_TABLE = 'stored_contents';

/** Une ligne qui ne garde pas toujours son contenu, ou dont les colonnes portent un autre nom. `row` : `NEW.`, `OLD.` ou rien. */
interface Citing {
  sha256: string;
  size: (row: string) => string;
  /** Vrai tant que la ligne garde son contenu ; `columns` : les colonnes qu'il regarde. */
  held: (row: string) => string;
  columns: readonly string[];
}

/** Déclencheurs de `table` (colonnes `id`, `sha256`, `size`, sauf `citing`), et ses lignes déjà là. `use` : nom de l'usage. */
export function citationTriggers(table: string, use: string, citing?: Citing): string {
  const { sha256 = 'sha256', size = (row: string) => `${row}size`, columns = [] } = citing ?? {};
  const values = (row: string) => `${row}${sha256}, '${use}', ${row}id, ${size(row)}`;
  const into = `INSERT OR REPLACE INTO ${STORED_CONTENTS_TABLE} (sha256, use, owner_id, size)`;
  const add = `${into} ${citing ? `SELECT ${values('NEW.')} WHERE ${citing.held('NEW.')}` : `VALUES (${values('NEW.')})`};`;
  const drop = `DELETE FROM ${STORED_CONTENTS_TABLE} WHERE sha256 = OLD.${sha256} AND use = '${use}' AND owner_id = OLD.id;`;
  return `
    CREATE TRIGGER ${table}_content_added AFTER INSERT ON ${table} BEGIN ${add} END;
    CREATE TRIGGER ${table}_content_changed AFTER UPDATE OF ${['id', sha256, 'size', ...columns].join(', ')} ON ${table} BEGIN ${drop} ${add} END;
    CREATE TRIGGER ${table}_content_removed AFTER DELETE ON ${table} BEGIN ${drop} END;
    ${into} SELECT ${values('')} FROM ${table}${citing ? ` WHERE ${citing.held('')}` : ''};
  `;
}

/**
 * Règle écrite du son supprimé (R-31) : sa fiche garde son empreinte, mais ne retient plus son contenu. Sans elle, ce son ne partirait
 * jamais. Colonne, et condition à laquelle elle retient encore.
 */
const RELEASED_BY = new Map([['recordings.sha256', 'audio_deleted_at IS NULL']]);

/**
 * Tables dont les empreintes ne désignent jamais un contenu : celles du Journal sont calculées sur le texte de ses lignes (`event-chain.ts`),
 * deux par événement, et chacune était cherchée sur le disque à chaque sauvegarde (D-619). Le texte d'un scan (`search_scans`, D-1084) suit son
 * fichier et part avec lui : il ne le retient pas. Une table n'entre ici que sur cette preuve : au
 * moindre doute elle reste dehors, car un contenu cité par elle seule serait effacé, ou manquerait aux sauvegardes.
 */
const NOT_CONTENTS: readonly string[] = ['event_chain', 'search_scans'];

/** `disputed` : la table des contenus ne le cite plus, une autre colonne si. */
export type ContentUse = 'cited' | 'disputed' | 'free';

export function contentUse(db: Db, sha256: string): ContentUse {
  if (db.get(`SELECT 1 AS x FROM ${STORED_CONTENTS_TABLE} WHERE sha256 = ? LIMIT 1`, sha256)) return 'cited';
  return hashColumns(db).some(({ from, column }) => db.get(`SELECT 1 AS x FROM ${from} AND ${column} = ? LIMIT 1`, sha256)) ? 'disputed' : 'free';
}

/** Les colonnes d'empreinte de la base, hors la table des contenus et `NOT_CONTENTS`, prêtes pour une requête ; `from` : la table et ses lignes qui retiennent. */
function hashColumns(db: Db): { from: string; column: string }[] {
  const tables = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name <> ?", STORED_CONTENTS_TABLE).filter((t) => !NOT_CONTENTS.includes(t.name));
  return tables.flatMap((t) =>
    db
      .all<{ name: string }>('SELECT name FROM pragma_table_info(?)', t.name)
      .filter((c) => /sha256$/i.test(c.name))
      .map((c) => ({ from: `${quoteIdent(t.name)} WHERE ${RELEASED_BY.get(`${t.name}.${c.name}`) ?? '1'}`, column: quoteIdent(c.name) })),
  );
}

/** Ce que la base connaît, en une fois : contenus cités, et ceux que seule une autre colonne cite. */
export interface KnownContents {
  cited: ReadonlySet<string>;
  disputed: ReadonlySet<string>;
}
export function knownContents(db: Db): KnownContents {
  const all = (from: string, column: string) => db.all<{ sha: unknown }>(`SELECT DISTINCT ${column} AS sha FROM ${from} AND ${column} IS NOT NULL`).flatMap(({ sha }) => (typeof sha === 'string' && SHA256_HEX.test(sha) ? [sha] : []));
  const cited = new Set(all(`${STORED_CONTENTS_TABLE} WHERE 1`, 'sha256'));
  return { cited, disputed: new Set(hashColumns(db).flatMap(({ from, column }) => all(from, column)).filter((sha) => !cited.has(sha))) };
}
