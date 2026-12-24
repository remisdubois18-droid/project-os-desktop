/**
 * Contenu d'un fichier du projet fait par une version plus ancienne, complété en mémoire (D-619). Appelé après le contrôle de l'empreinte, de
 * la signature et du recoupement avec l'en-tête, faits sur le fichier d'origine ; le contenu complété passe ensuite tous les autres contrôles.
 */
import type { ProjectFileBody } from '../../../core/contracts/project-file';
import { canonicalRows, type CanonicalTable } from '../../../core/domain/project-relay';
import { additionsOf, missingAdditions, withoutEmptyAdditions, type Scalar } from '../../../core/domain/project-file-older';
import type { Db } from '../../db/sqlite';
import { sha256 } from '../../util/hash';
import type { Schema } from './schema-info';
import { commonStateTables } from './select';

const appliedIds = (db: Db): string[] => db.all<{ id: string }>('SELECT id FROM _migrations').map((m) => m.id);

/** Valeur par défaut d'une colonne, telle que la base la déclare : un nombre, un texte simple ou rien. */
function defaultsOf(db: Db): (table: string, column: string) => Scalar {
  const read = new Map<string, Map<string, Scalar>>();
  return (table, column) => {
    let columns = read.get(table);
    if (!columns) {
      columns = new Map(db.all<{ name: string; value: string | null }>('SELECT name, dflt_value AS value FROM pragma_table_xinfo(?)', table).map((c) => [c.name, literal(c.value)]));
      read.set(table, columns);
    }
    return columns.get(column) ?? null;
  };
}

function literal(text: string | null): Scalar {
  if (text === null || /^null$/i.test(text)) return null;
  if (/^-?\d+(\.\d+)?$/.test(text)) return Number(text);
  const quoted = /^'((?:[^']|'')*)'$/.exec(text);
  return quoted ? quoted[1]!.replace(/''/g, "'") : null;
}

/** Contenu complété, ou `null` si le fichier n'est pas d'une version plus ancienne qu'on sait compléter. */
export function completeOlderBody(db: Db, body: ProjectFileBody, migrations: readonly string[], schema: Schema): ProjectFileBody | null {
  const missing = missingAdditions(appliedIds(db), migrations);
  if (missing === null) return null;
  const { tables: added, columns } = additionsOf(missing);
  const defaultOf = defaultsOf(db);
  // Un fichier qui porte déjà un ajout de ces évolutions se contredit : il n'est pas complété, et sera refusé comme d'une autre version.
  if (body.tables.some((t) => added.has(t.name) || t.columns.some((c) => columns.get(t.name)?.has(c)))) return null;
  const completed = body.tables.map((t) => {
    const names = [...(columns.get(t.name) ?? [])];
    if (names.length === 0) return t;
    const values = names.map((c) => defaultOf(t.name, c));
    return { ...t, columns: [...t.columns, ...names], rows: t.rows.map((r) => [...r, ...values]) };
  });
  const fresh = [...added].map((name) => ({ name, columns: (schema.get(name)?.columns ?? []).map((c) => c.name), rows: [] }));
  return { ...body, tables: [...completed, ...fresh] };
}

export const stateSha256 = (tables: readonly CanonicalTable[]): string => sha256(Buffer.from(canonicalRows(commonStateTables(tables)), 'utf8'));

/** Vrai si l'état d'un projet est celui noté au moment d'un prêt, par cette version ou par une version plus ancienne. */
export const isSameState = (db: Db, tables: readonly CanonicalTable[], noted: string | null): boolean =>
  noted !== null && (stateSha256(tables) === noted || stateSha256(withoutEmptyAdditions(tables, defaultsOf(db))) === noted);

/** Vrai si un fichier de cette structure s'ouvre ici : même version, ou version plus ancienne qu'on sait compléter. */
export const isOpenableHere = (mine: readonly string[], theirs: readonly string[]): boolean => missingAdditions(mine, theirs) !== null;
