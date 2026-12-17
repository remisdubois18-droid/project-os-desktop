/**
 * Gardes JSON des colonnes du noyau (audit du 2026-12-16, DATA-N11 « contrôles refaits à chaque ouverture », D-397).
 *
 * Avant ces gardes, chaque ouverture relisait toutes les valeurs JSON de `items`, `events`… (`requireDataIntegrity`) : un coût qui
 * grandit avec l'espace. Les déclencheurs ci-dessous refusent, dans la base même, toute écriture d'un JSON illisible ou de forme
 * invalide ; tant qu'ils sont présents **au texte près**, l'ouverture ne relit plus la table. Absents ou modifiés (base d'avant la
 * migration `core.0022_event_chain`, ou outil extérieur), la table est relue entièrement, comme avant.
 *
 * **Texte figé** : il est créé par une migration livrée et comparé tel quel à l'ouverture. Ne jamais le modifier ici ; en cas de
 * besoin, une nouvelle migration remplace les déclencheurs et cette liste suit.
 */
import type { Db } from '../db/sqlite';

/** Forme exigée : objet, tableau, ou `null` = tout JSON valide. */
export type JsonShape = 'object' | 'array' | null;

/** Colonnes JSON du noyau contrôlées à l'ouverture, par table. */
export const CORE_JSON_COLUMNS: Readonly<Record<string, Readonly<Record<string, JsonShape>>>> = {
  method_versions: { definition: 'object' },
  projects: { fields: 'object' },
  items: { fields: 'object', origin: 'object' },
  proposals: { payload: 'object', expected: null },
  events: { changes: 'array', data: null },
  project_migrations: { snapshot: 'object' },
};

/** Condition vraie quand la valeur `ref` (NULL permis) n'est pas un JSON de la forme exigée ; `CASE` n'évalue `json_type` que sur un JSON valide. */
export const invalidJsonCondition = (ref: string, shape: JsonShape): string =>
  `(${ref} IS NOT NULL AND CASE WHEN json_valid(${ref}) = 0 THEN 1 ELSE ${shape ? `json_type(${ref}) <> '${shape}'` : '0'} END)`;

export interface JsonGuard {
  table: string;
  name: string;
  sql: string;
}

/** Déclencheurs de garde d'une table : un avant insertion, un avant modification des colonnes JSON. */
export function jsonGuardsOf(table: string): JsonGuard[] {
  const columns = Object.entries(CORE_JSON_COLUMNS[table] ?? {});
  if (columns.length === 0) return [];
  const when = columns.map(([c, shape]) => invalidJsonCondition(`NEW.${c}`, shape)).join(' OR ');
  const raise = `BEGIN SELECT RAISE(ABORT, 'JSON_INVALID: valeur JSON illisible ou de forme invalide (${table})'); END`;
  return [
    { table, name: `${table}_json_guard_insert`, sql: `CREATE TRIGGER ${table}_json_guard_insert BEFORE INSERT ON ${table} WHEN ${when} ${raise}` },
    {
      table,
      name: `${table}_json_guard_update`,
      sql: `CREATE TRIGGER ${table}_json_guard_update BEFORE UPDATE OF ${columns.map(([c]) => c).join(', ')} ON ${table} WHEN ${when} ${raise}`,
    },
  ];
}

export const allJsonGuards = (): JsonGuard[] => Object.keys(CORE_JSON_COLUMNS).flatMap(jsonGuardsOf);

/** Vrai si les deux gardes de `table` sont présentes au texte près. */
export function jsonGuarded(db: Db, table: string): boolean {
  const guards = jsonGuardsOf(table);
  if (guards.length === 0) return false;
  const actual = new Map(
    db.all<{ name: string; sql: string | null }>(`SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name = ?`, table).map((t) => [t.name, t.sql]),
  );
  return guards.every((g) => actual.get(g.name) === g.sql);
}
