/**
 * Portées déclarées des tables (R-48, ADR-K11 v4 §A.2, v5 §4 ; lot L0) : contrôle des déclarations `tableScopes` des
 * modules. Lot L0 : contrôle seulement ; le point s'en sert au lot L1 (portée par opération, état réduit), le poste au
 * lot L2, qui refuse alors une table répliquée ou reproduite sans portée (après les déclarations des autres modules).
 */
import { PosError } from '../../../core/contracts/errors';
import type { RowScope } from '../../../core/sync';
import { quoteIdent } from '../../db/sqlite';
import { isReservedFilesEntry } from '../../workspace/layout';
import type { BackendModule, ObjectFileDirDeclaration, ProjectPath, TableScope } from '../types';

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

/**
 * Tables à portée réductible (`project`, `link`, `account`), par nom ; portée espace : remise entière, jamais lue.
 * Employé par l'état réduit (`reduced.ts`) et par le tirage filtré par compte du point (lot L1, `authority.ts`). Une
 * double déclaration est une erreur interne (même règle que `checkTableScopes`, qui la relève sans lever).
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

/* ------------------------------------------------------------------ Résolution d'une ligne (lot L1) */

/** Lecteur minimal pour la résolution d'un chemin (`Db`, `SqliteDb` ou la session). */
export interface ScopeReader {
  get<T>(sql: string, ...params: unknown[]): T | undefined;
}

/** Lecteur avec parcours (`all`) pour les sondages par identifiant (`scopedLookup`, L2-d). */
export interface ScopeScanner extends ScopeReader {
  all<T>(sql: string, ...params: unknown[]): T[];
}

/**
 * Tables à portée déclarée où retrouver un objet par identifiant (`id`, ou clé primaire simple), lues dans la
 * base `db` — même forme que `pullScopeTables` du point : portée d'une écriture du journal ou d'une divergence
 * jugée sur les objets qu'elle désigne. Employée par le réalignement (`realign.ts`) et le garde-fou d'envoi
 * (`service.opBearsOnlyOnAbsent`, L2-d).
 */
export function scopedLookup(db: ScopeScanner, modules: readonly BackendModule[]): Map<string, { scope: TableScope; key: string }> {
  const out = new Map<string, { scope: TableScope; key: string }>();
  for (const [table, { scope }] of scopedTables(modules)) {
    if (!IDENT.test(table)) continue;
    const cols = db.all<{ name: string; pk: number }>(`SELECT name, pk FROM pragma_table_info(?)`, table);
    if (!cols.length) continue;
    const pk = cols.filter((c) => c.pk > 0);
    const key = cols.some((c) => c.name === 'id') ? 'id' : pk.length === 1 && IDENT.test(pk[0]!.name) ? pk[0]!.name : null;
    if (key !== null) out.set(table, { scope, key });
  }
  return out;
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

/** Vue du compte qui synchronise : projets qu'il lit au moment de la demande (décision d'accès du point). */
export interface ScopeView {
  accountId: string;
  readableProjects: ReadonlySet<string>;
}

/**
 * Verdict de remise d'une ligne à un poste (R-48, lot L1) : `delivered` (remise) ; `out-of-scope` (projet non lu ou
 * autre compte) ; `origin-only` (jonction absente ou nulle — gardée au point, jamais remise, anomalie à relever) ;
 * `no-account` (portée `account` : valeur qui ne désigne aucun compte servable — `noAccountValues`, vide ou absente —
 * gardée au point, jamais remise, MC71-UC-11).
 */
export type RowVerdict = 'delivered' | 'out-of-scope' | 'origin-only' | 'no-account';

/**
 * Verdict d'une ligne selon la portée déclarée de sa table et la vue du compte qui synchronise :
 * - `project` : remise si le projet résolu est lu ; portée espace (valeur propre nulle) : remise à tous ;
 * - `link` : **deux** extrémités, jamais leur union — remise seulement si chaque extrémité est de portée espace ou lue ;
 *   une extrémité « origine seule » rend la ligne entière « origine seule » ;
 * - `account` : remise seulement au compte désigné par la colonne.
 */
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
    case 'account': {
      const v = row[scope.column];
      if (typeof v !== 'string' || v === '' || (scope.noAccountValues ?? []).includes(v)) return 'no-account';
      return v === view.accountId ? 'delivered' : 'out-of-scope';
    }
  }
}

/* ------------------------------------------------------------------ Portées d'une ligne pour le fil (lot L2) */

/**
 * Portées d'une ligne pour `op.scopes` (protocole 2, ADR-K11 §A.2) : même résolution que `rowVerdict`, sans décider
 * pour un compte — la liste des portées que la ligne impose, servie au poste pour qu'il n'applique jamais hors de sa
 * copie. Extrémité « espace » d'un lien (`workspace`) : remise à tous, toujours admise au poste ; elle est émise
 * comme `{ kind: 'workspace' }` (la liste d'une ligne est la liste de ses portées, §A.2).
 *
 * `null` : la ligne n'est remise à personne — « origine seule » (jonction absente ou nulle) ou « sans compte »
 * (portée `account` sans compte servable) ; l'opération entière est alors retenue au point (même règle que L1).
 */
export function rowScopesOf(db: ScopeReader, scope: TableScope, row: Record<string, unknown>, cache?: ViaCache): RowScope[] | null {
  switch (scope.kind) {
    case 'workspace':
      return [{ kind: 'workspace' }];
    case 'project': {
      const r = resolveProjectPath(db, row, scope.project, cache);
      if (r === 'origin') return null;
      return r === 'workspace' ? [{ kind: 'workspace' }] : [{ kind: 'project', projectId: r }];
    }
    case 'link': {
      const out: RowScope[] = [];
      for (const end of scope.ends) {
        const r = resolveProjectPath(db, row, end, cache);
        if (r === 'origin') return null;
        out.push(r === 'workspace' ? { kind: 'workspace' } : { kind: 'project', projectId: r });
      }
      return out;
    }
    case 'account': {
      const v = row[scope.column];
      if (typeof v !== 'string' || v === '' || (scope.noAccountValues ?? []).includes(v)) return null;
      return [{ kind: 'account', accountId: v }];
    }
  }
}

/* ---------------------------------------------------- « Remis avec extrémité » (lot L5-2) */

/**
 * Décision prise **au point** à la réduction (L5-2, gel L5-0 §D1/D2) : une ligne à portée `link` que `rowVerdict`
 * refuse (`out-of-scope`) est gardée **avec** l'extrémité de remplacement posée par l'appelant quand sa première
 * extrémité est en vue (projet propriétaire du lien servi) et que la seconde désigne un objet d'un projet
 * **hors** vue — la charge D8 est alors calculable. Toute autre figure reste au verdict d'origine et la ligne est
 * retirée : première extrémité hors vue, ou seconde extrémité « origine seule » (jonction absente — la charge
 * n'est pas calculable au point). `rowVerdict` est inchangé : ce prédicat ne joue qu'après lui, sur `links`.
 */
export function linkServedWithEnd(db: ScopeReader, scope: TableScope, row: Record<string, unknown>, view: ScopeView, cache?: ViaCache): boolean {
  if (scope.kind !== 'link') return false;
  const first = resolveProjectPath(db, row, scope.ends[0], cache);
  if (first === 'origin' || (first !== 'workspace' && !view.readableProjects.has(first))) return false;
  const second = resolveProjectPath(db, row, scope.ends[1], cache);
  return second !== 'origin' && second !== 'workspace' && !view.readableProjects.has(second);
}

/** Verdict d'une ligne `links` dans une **copie servie** : `RowVerdict`, plus `with-end` et `incomplete`. */
export type LinkEndStatus = RowVerdict | 'with-end' | 'incomplete';

/**
 * Statut de complétude D1 d'une ligne à portée `link` dans la base lue (L5-2, gel §D1 ; `rowVerdict` inchangé —
 * évalué d'abord) :
 *
 * - `'delivered'` : remise inchangée (les deux extrémités jointes et lues) ;
 * - `'with-end'` : première extrémité en vue et cible **non jointe** (`to_id` absent d'`items`) **avec** la ligne
 *   `link_ends` posée pour le lien — la ligne est complète, servie avec son extrémité de remplacement ;
 * - `'incomplete'` : même figure **sans** extrémité posée — la copie est refusée (complétude D1, « jamais servi
 *   sans extrémité ») ;
 * - sinon : le verdict d'origine (`'out-of-scope'`, `'origin-only'`, `'no-account'`), inchangé — en particulier
 *   une cible jointe dont le projet est hors vue n'est **pas** une extrémité de remplacement.
 *
 * `hasEnd` rend la présence de la ligne `link_ends` pour l'identifiant du lien dans la base lue (table absente :
 * `() => false`).
 */
export function linkEndStatus(
  db: ScopeReader,
  scope: TableScope,
  row: Record<string, unknown>,
  view: ScopeView,
  hasEnd: (linkId: unknown) => boolean,
  cache?: ViaCache,
): LinkEndStatus {
  const v = rowVerdict(db, scope, row, view, cache);
  if (scope.kind !== 'link' || v === 'delivered' || v === 'no-account') return v;
  const first = resolveProjectPath(db, row, scope.ends[0], cache);
  if (first === 'origin' || (first !== 'workspace' && !view.readableProjects.has(first))) return v;
  const second = resolveProjectPath(db, row, scope.ends[1], cache);
  if (second !== 'origin') return v;
  return hasEnd(row.id) ? 'with-end' : 'incomplete';
}

/* ---------------------------------------------------- Dossiers de fichiers des objets (T1 de `sync-documents`) */

/** Segment d'un dossier d'objets déclaré : minuscules ASCII, chiffres, `_` et `-` (jamais `.`, `~`, espace ni séparateur). */
const OBJECT_DIR_SEGMENT = /^[a-z0-9][a-z0-9_-]*$/;

/** Comparaison étroite des noms de dossiers (NFC puis casse), comme le retrait des dossiers propres au poste. */
export const narrowDirName = (name: string): string => name.normalize('NFC').toUpperCase().toLowerCase();

/** Déclaration contrôlée d'un dossier de fichiers d'objets (`BackendModule.objectFileDirs`). */
export interface ObjectFileDir extends ObjectFileDirDeclaration {
  /** Module déclarant (messages d'erreur). */
  module: string;
  /** Segments de `dir` sous `files/`. */
  segments: readonly string[];
  /**
   * Noms (comparaison étroite) d'entrées de `files/<dir>/` qui sont le premier segment d'un dossier déclaré plus
   * profond (`modeles` pour `documents`, à cause de `documents/modeles`) : jamais retirées à ce niveau.
   */
  nested: ReadonlySet<string>;
}

/**
 * Dossiers de fichiers d'objets déclarés par les modules (R-48 b, fiche `sync-documents` §2.10 (d), tranche T1),
 * contrôlés : noms, dossier jamais propre au poste ni magasin des contenus, table à portée déclarée et non propre au
 * poste, une seule déclaration par dossier. Une déclaration incohérente est une erreur interne : l'état n'est pas servi
 * (même règle que `stationDataOf`). Les colonnes sont contrôlées à l'emploi, contre le schéma de la copie.
 */
export function objectFileDirsOf(modules: readonly BackendModule[]): ObjectFileDir[] {
  const stationTables = new Set(modules.flatMap((m) => m.replication?.stationTables ?? []));
  const stationDirs = new Set(modules.flatMap((m) => m.replication?.stationFileDirs ?? []).map(narrowDirName));
  const scoped = new Set(modules.flatMap((m) => Object.keys(m.tableScopes ?? {})));
  const declaredBy = new Map<string, string>();
  const found: Omit<ObjectFileDir, 'nested'>[] = [];
  for (const m of modules) {
    for (const d of m.objectFileDirs ?? []) {
      const refuse = (why: string): never => {
        throw new PosError('INTERNAL', `Dossier de fichiers d’objets refusé : « ${d.dir} » (module ${m.id}) : ${why}.`);
      };
      if (!IDENT.test(d.table) || !IDENT.test(d.idColumn)) refuse('nom de table ou de colonne invalide');
      const segments = d.dir.split('/');
      if (segments.some((s) => !OBJECT_DIR_SEGMENT.test(s))) refuse('chemin relatif à files/ attendu, segments en minuscules ASCII séparés par « / »');
      if (isReservedFilesEntry(segments[0]!)) refuse('le magasin des contenus de l’espace n’est jamais un dossier d’objets');
      if (stationDirs.has(narrowDirName(segments[0]!))) refuse('dossier propre au poste (stationFileDirs) : jamais servi, retiré entier');
      if (stationTables.has(d.table)) refuse(`table « ${d.table} » propre au poste`);
      if (!scoped.has(d.table)) refuse(`table « ${d.table} » sans portée déclarée (tableScopes)`);
      const other = declaredBy.get(d.dir);
      if (other) refuse(`dossier déjà déclaré par le module « ${other} »`);
      declaredBy.set(d.dir, m.id);
      found.push({ table: d.table, idColumn: d.idColumn, dir: d.dir, module: m.id, segments, ...(d.servedSubdir !== undefined ? { servedSubdir: d.servedSubdir } : {}) });
    }
  }
  return found.map((d) => ({
    ...d,
    nested: new Set(
      found
        .filter((o) => o.segments.length > d.segments.length && d.segments.every((s, i) => o.segments[i] === s))
        .map((o) => narrowDirName(o.segments[d.segments.length]!)),
    ),
  }));
}
