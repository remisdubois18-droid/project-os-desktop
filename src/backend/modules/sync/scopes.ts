/**
 * Portées déclarées des tables (R-48, ADR-K11 v4 §A.2, v5 §4 ; lot L0) : contrôle des déclarations `tableScopes` des
 * modules. Lot L0 : contrôle seulement ; le point s'en sert au lot L1 (portée par opération, état réduit), le poste au
 * lot L2, qui refuse alors une table répliquée ou reproduite sans portée (après les déclarations des autres modules).
 */
import type { BackendModule, ProjectPath, TableScope } from '../types';

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

export interface ScopeProblem {
  module: string;
  table: string;
  message: string;
}

export interface ScopeReport {
  problems: ScopeProblem[];
  /** Tables répliquées ou reproduites d'un module qui déclare sa réplication, sans portée déclarée (refusées en L2). */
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
