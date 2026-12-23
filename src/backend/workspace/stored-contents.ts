/**
 * À qui sert chaque contenu gardé par l'application (D-500) : une ligne de `stored_contents` par usage. Les tables qui citent un contenu la
 * tiennent par des déclencheurs posés dans leur propre migration (`citationTriggers`) : aucune écriture ne peut l'oublier.
 *
 * Un contenu n'est retiré que si cette table **et** toutes les colonnes d'empreinte de la base ne le citent plus. En cas de désaccord, il est
 * gardé et montré : une citation oubliée ne doit jamais coûter une ancienne version.
 */
import { quoteIdent, type Db } from '../db/sqlite';

export const STORED_CONTENTS_TABLE = 'stored_contents';

/** Déclencheurs de `table` (colonnes `id`, `sha256`, `size`), et ses lignes déjà là. `use` : nom de l'usage. */
export function citationTriggers(table: string, use: string): string {
  const add = `INSERT OR REPLACE INTO ${STORED_CONTENTS_TABLE} (sha256, use, owner_id, size) VALUES (NEW.sha256, '${use}', NEW.id, NEW.size);`;
  const drop = `DELETE FROM ${STORED_CONTENTS_TABLE} WHERE sha256 = OLD.sha256 AND use = '${use}' AND owner_id = OLD.id;`;
  return `
    CREATE TRIGGER ${table}_content_added AFTER INSERT ON ${table} BEGIN ${add} END;
    CREATE TRIGGER ${table}_content_changed AFTER UPDATE OF id, sha256, size ON ${table} BEGIN ${drop} ${add} END;
    CREATE TRIGGER ${table}_content_removed AFTER DELETE ON ${table} BEGIN ${drop} END;
    INSERT OR REPLACE INTO ${STORED_CONTENTS_TABLE} (sha256, use, owner_id, size) SELECT sha256, '${use}', id, size FROM ${table};
  `;
}

/** `disputed` : la table des contenus ne le cite plus, une autre colonne si. */
export type ContentUse = 'cited' | 'disputed' | 'free';

export function contentUse(db: Db, sha256: string): ContentUse {
  if (db.get(`SELECT 1 AS x FROM ${STORED_CONTENTS_TABLE} WHERE sha256 = ? LIMIT 1`, sha256)) return 'cited';
  const tables = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name <> ?", STORED_CONTENTS_TABLE);
  for (const t of tables) {
    for (const c of db.all<{ name: string }>('SELECT name FROM pragma_table_info(?)', t.name).filter((x) => /sha256$/i.test(x.name))) {
      if (db.get(`SELECT 1 AS x FROM ${quoteIdent(t.name)} WHERE ${quoteIdent(c.name)} = ? LIMIT 1`, sha256)) return 'disputed';
    }
  }
  return 'free';
}
