/**
 * Portées déclarées des tables (`tableScopes` des modules) : contrôle des déclarations et appartenance d'une ligne à un
 * projet. Sert au fichier du projet (prêt, reprise, dépôt) : seules les lignes d'un projet voyagent avec lui.
 *
 * Audit du 2026-12-11 (D-312) : repris du module de synchronisation retiré de la V1, sans la portée par compte (aucun compte
 * en V1) ni l'état réduit du point.
 */
import { PosError } from '../../../core/contracts/errors';
import { quoteIdent } from '../../db/sqlite';
import type { BackendModule, ProjectPath, TableScope } from '../types';

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

export interface ScopeProblem {
  module: string;
  table: string;
  message: string;
}

export interface ScopeReport {
  problems: ScopeProblem[];
  /** Tables répliquées ou reproduites d'un module qui déclare sa réplication, sans portée déclarée. */
  unscoped: { module: string; table: string }[];
}

/** Colonnes d'une table de l'espace (`PRAGMA table_info`), `null` si la table est absente. */
export type ColumnsOf = (table: string) => readonly string[] | null;

/**
 * Contrôle des portées déclarées : noms, tables propres au poste exclues, une seule déclaration par table, colonnes et
 * chemins vers le projet présents (si `columnsOf` est donné). Ne lève rien : rend les problèmes.
 */
export function checkTableScopes(modules: readonly BackendModule[], columnsOf?: ColumnsOf): ScopeReport {
  const problems: ScopeProblem[] = [];
  const station = new Set(modules.flatMap((m) => m.replication?.stationTables ?? []));
  const declaredBy = new Map<string, string>();
  for (const m of modules) {
    for (const [table, scope] of Object.entries(m.tableScopes ?? {})) {
      const add = (message: string) => problems.push({ module: m.id, table, message });
      if (!IDENT.test(table)) add('nom de table invalide');
      if (station.has(table)) add('table propre au poste : jamais de portée');
      const other = declaredBy.get(table);
      if (other) add(`portée déjà déclarée par le module « ${other} »`);
      declaredBy.set(table, m.id);
      for (const message of scopeProblems(table, scope, columnsOf)) add(message);
    }
  }
  const unscoped = modules.flatMap((m) =>
    [...(m.replication?.replicatedTables ?? []), ...(m.replication?.reproducedTables ?? [])].filter((t) => !declaredBy.has(t)).map((table) => ({ module: m.id, table })),
  );
  return { problems, unscoped };
}

function scopeProblems(table: string, scope: TableScope, columnsOf?: ColumnsOf): string[] {
  const out: string[] = [];
  const hasColumn = (t: string, c: string, what: string) => {
    if (!IDENT.test(t) || !IDENT.test(c)) {
      out.push(`${what} : nom invalide (${t}.${c})`);
      return;
    }
    if (!columnsOf) return;
    const cols = columnsOf(t);
    if (!cols) out.push(`${what} : table « ${t} » absente`);
    else if (!cols.includes(c)) out.push(`${what} : colonne « ${t}.${c} » absente`);
  };
  const path = (p: ProjectPath, what: string) => {
    hasColumn(table, p.column, what);
    for (const step of p.via ?? []) {
      hasColumn(step.table, step.key, `${what}, clé`);
      hasColumn(step.table, step.column, `${what}, colonne`);
    }
  };
  switch (scope.kind) {
    case 'workspace':
      break;
    case 'project':
      path(scope.project, 'chemin du projet');
      break;
    case 'link':
      path(scope.ends[0], 'première extrémité');
      path(scope.ends[1], 'seconde extrémité');
      break;
    case 'account':
      hasColumn(table, scope.column, 'colonne du compte');
      break;
  }
  return out;
}

/** Chemin d'un objet vers son projet, réutilisé par les déclarations (objet du noyau : `items.project_id`). */
export const viaItem = (column: string): ProjectPath => ({ column, via: [{ table: 'items', key: 'id', column: 'project_id' }] });

/**
 * Tables à portée déclarée autre que l'espace (`project`, `link`, `account`), par nom. Une double déclaration est une erreur
 * interne (même règle que `checkTableScopes`, qui la relève sans lever).
 */
export function scopedTables(modules: readonly BackendModule[]): Map<string, { scope: TableScope; module: string }> {
  const out = new Map<string, { scope: TableScope; module: string }>();
  for (const m of modules) {
    for (const [table, scope] of Object.entries(m.tableScopes ?? {})) {
      if (scope.kind === 'workspace') continue;
      const other = out.get(table);
      if (other) throw new PosError('INTERNAL', `Portée de « ${table} » déclarée par « ${other.module} » et « ${m.id} ».`);
      out.set(table, { scope, module: m.id });
    }
  }
  return out;
}

/** Lecteur minimal pour la résolution d'un chemin (`Db`, `SqliteDb` ou la session). */
export interface ScopeReader {
  get<T>(sql: string, ...params: unknown[]): T | undefined;
}


/**
 * Cache des jonctions `via` pour une passe de résolution (clé `table\0clé\0valeur` → valeur lue ; `null` : jonction
 * absente ou valeur nulle). Plusieurs lignes partagent souvent leurs jointures (`items`, par exemple).
 */
export type ViaCache = Map<string, string | number | bigint | Uint8Array | null>;

/**
 * Résolution d'un `ProjectPath` pour une ligne (ADR-K11 v4 §A.2 ; règle MC86-K-1) :
 * - `'workspace'` : valeur nulle dans la colonne propre de la ligne (`column`, avant toute étape) : portée **espace** ;
 * - `'origin'` : jonction absente (aucune ligne de `table` pour la valeur courante) **ou valeur nulle à une étape
 *   `via`** : « origine seule » — gardée au point, remise à aucun autre poste, relevée comme anomalie ;
 * - chaîne : identifiant du projet résolu.
 * Les noms (tables, colonnes) sont revérifiés **à l'emploi** — `INTERNAL` sur une déclaration invalide (CH-80, D-1 :
 * `checkTableScopes` relève sans lever ; jamais de SQL bâti sur un identifiant hostile) ; une valeur non textuelle en
 * dernière étape est rendue par `String` (les identifiants de projet sont du texte).
 */
export function resolveProjectPath(db: ScopeReader, row: Record<string, unknown>, path: ProjectPath, cache?: ViaCache): 'workspace' | 'origin' | string {
  let value: unknown = row[path.column];
  if (value === null || value === undefined) return 'workspace';
  for (const step of path.via ?? []) {
    // Contrôle **à l'emploi** (CH-80, constat D-1), pas seulement à la déclaration : une étape hostile
    // (`x" WHERE 1=1;--`) est une faute interne — refusée, jamais interpolée dans le SQL. Les noms
    // validés restent cités par `quoteIdent` (défense en profondeur).
    if (!IDENT.test(step.table) || !IDENT.test(step.key) || !IDENT.test(step.column)) {
      throw new PosError('INTERNAL', 'Chemin de portée invalide : étape de jonction refusée (déclaration de module).', {
        table: step.table,
        key: step.key,
        column: step.column,
      });
    }
    const key = `${step.table}\u0000${step.key}\u0000${String(value)}`;
    let next: unknown;
    if (cache?.has(key)) {
      next = cache.get(key) ?? undefined;
    } else {
      next = db.get<{ v: unknown }>(`SELECT ${quoteIdent(step.column)} AS v FROM ${quoteIdent(step.table)} WHERE ${quoteIdent(step.key)} = ?`, value)?.v;
      cache?.set(key, (next ?? null) as string | null);
    }
    if (next === null || next === undefined) return 'origin';
    value = next;
  }
  return String(value);
}

/** Projets retenus pour juger une ligne (le fichier du projet : son seul projet). */
export interface ScopeView {
  readableProjects: ReadonlySet<string>;
}

/**
 * Verdict d'une ligne selon la portée déclarée de sa table et les projets retenus : `delivered` (dans un projet retenu, ou de
 * portée espace) ; `out-of-scope` (autre projet, ou portée par compte : jamais dans un fichier de projet) ; `origin-only`
 * (jonction absente ou nulle).
 * - `project` : retenue si le projet résolu l'est ; portée espace (valeur propre nulle) : retenue partout ;
 * - `link` : **deux** extrémités, jamais leur union — retenue seulement si chaque extrémité est de portée espace ou retenue ;
 *   une extrémité « origine seule » rend la ligne entière « origine seule ».
 */
export type RowVerdict = 'delivered' | 'out-of-scope' | 'origin-only';

export function rowVerdict(db: ScopeReader, scope: TableScope, row: Record<string, unknown>, view: ScopeView, cache?: ViaCache): RowVerdict {
  switch (scope.kind) {
    case 'workspace':
      return 'delivered';
    case 'project': {
      const r = resolveProjectPath(db, row, scope.project, cache);
      if (r === 'workspace') return 'delivered';
      if (r === 'origin') return 'origin-only';
      return view.readableProjects.has(r) ? 'delivered' : 'out-of-scope';
    }
    case 'link': {
      let inScope = true;
      for (const end of scope.ends) {
        const r = resolveProjectPath(db, row, end, cache);
        if (r === 'origin') return 'origin-only';
        if (r !== 'workspace' && !view.readableProjects.has(r)) inScope = false;
      }
      return inScope ? 'delivered' : 'out-of-scope';
    }
    case 'account':
      return 'out-of-scope';
  }
}
