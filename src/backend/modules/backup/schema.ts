/**
 * Catalogue des objets de schéma attendus (CH-80 / SEC-01, constat D-2) : **dérivé des migrations** —
 * rejouées en mémoire pour l'ensemble déclaré appliqué — jamais d'une liste tenue à la main. Une base
 * restaurée ou jointe ne doit contenir que ces objets : toute table, vue, déclencheur ou index
 * inattendu (ou portant un nom attendu avec un corps modifié) est un objet hostile — refusé avant que
 * l'espace ne soit servi. Les objets `sqlite_*` (auto-index, `sqlite_sequence`) sont du ressort du
 * moteur et exclus, comme dans la relecture de la base candidate.
 */
import { PosError } from '../../../core/contracts/errors';
import { appliedMigrations, type Migration } from '../../db/migrations';
import { SqliteDb, type Db } from '../../db/sqlite';

/** Module vu du catalogue : seules ses migrations servent au rejeu. */
export interface MigrationsModule {
  migrations: Migration[];
}

export interface SchemaObject {
  type: string;
  name: string;
  sql: string | null;
}

export interface ExpectedSchema {
  /** Échec du rejeu des migrations (défaut du catalogue) ; `null` quand le rejeu a abouti. */
  error: string | null;
  /** Objets attendus, clés `type:name` (`trigger:events_no_update`, `table:items`…). */
  objects: Map<string, SchemaObject>;
}

// Préfixe réservé comparé exactement (insensible à la casse, comme SQLite) : avec LIKE, « _ » est un joker et
// « sqlitez_… » passait pour un objet interne, hors du contrôle (revue du 2026-10-14, zone 1 M-1).
const OBJECTS_SQL = `SELECT type, name, sql FROM sqlite_master WHERE lower(substr(name, 1, 7)) <> 'sqlite_'`;

/**
 * Rejoue les migrations `applied` — dans l'ordre de déclaration des modules, comme `migrate` — sur une
 * base mémoire et relève `sqlite_master`. `error` non nul : le catalogue n'a pas pu être produit ; le
 * contrôle de schéma doit alors refuser, jamais conclure à vide.
 */
export function expectedSchemaObjects(modules: readonly MigrationsModule[], applied: readonly string[]): ExpectedSchema {
  const key = JSON.stringify(applied);
  const last = lastExpected.get(modules);
  if (last?.key === key) return { error: null, objects: new Map(last.objects) };
  const made = replaySchema(modules, applied);
  if (made.error === null) lastExpected.set(modules, { key, objects: made.objects });
  return { error: made.error, objects: new Map(made.objects) };
}

/** Dernier catalogue produit pour ces modules : les mêmes migrations donnent le même, et le Journal le demande à chaque lecture. */
const lastExpected = new WeakMap<readonly MigrationsModule[], { key: string; objects: Map<string, SchemaObject> }>();

function replaySchema(modules: readonly MigrationsModule[], applied: readonly string[]): ExpectedSchema {
  const db = new SqliteDb(':memory:');
  try {
    appliedMigrations(db); // `_migrations`, créée comme sur un vrai espace
    const wanted = new Set(applied);
    for (const mod of modules) {
      for (const m of mod.migrations) {
        if (wanted.has(m.id)) m.up(db);
      }
    }
    const objects = new Map(db.all<SchemaObject>(OBJECTS_SQL).map((o) => [`${o.type}:${o.name}`, o]));
    return { error: null, objects };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e), objects: new Map() };
  } finally {
    db.close();
  }
}

const KIND_LABEL: Record<string, string> = { table: 'Table', index: 'Index', trigger: 'Déclencheur', view: 'Vue' };
const label = (o: { type: string; name: string }) => `${KIND_LABEL[o.type] ?? 'Objet'} « ${o.name} »`;
/** Accord au féminin (table, vue) : « inattendue », sinon « inattendu ». */
const fem = (o: { type: string }, mot: string) => (o.type === 'table' || o.type === 'view' ? `${mot}e` : mot);

/**
 * Écart entre le schéma relu et le catalogue attendu : objet inattendu, corps différent sous un nom
 * attendu, ou objet attendu absent. `[]` : schéma conforme — chaque écart nomme l'objet concerné.
 */
export function schemaObjectProblems(db: Db, expected: ReadonlyMap<string, SchemaObject>): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const o of db.all<SchemaObject>(OBJECTS_SQL)) {
    const key = `${o.type}:${o.name}`;
    const e = expected.get(key);
    if (!e) {
      problems.push(`${label(o)} ${fem(o, 'inattendu')}`);
      continue;
    }
    seen.add(key);
    if ((e.sql ?? '') !== (o.sql ?? '')) problems.push(`${label(o)} ${fem(o, 'modifié')} : définition différente des migrations`);
  }
  for (const [key, o] of expected) {
    if (!seen.has(key)) problems.push(`${label(o)} ${fem(o, 'attendu')} mais ${fem(o, 'absent')}`);
  }
  return problems;
}

/** Refus `WORKSPACE_INVALID` (constat D-2) au premier écart ; rend le message de contrôle sinon. */
export function requireExpectedSchema(db: Db, expected: ExpectedSchema): string {
  if (expected.error) {
    throw new PosError('WORKSPACE_INVALID', `Le catalogue des objets attendus n’a pas pu être dérivé des migrations (${expected.error}).`);
  }
  const problems = schemaObjectProblems(db, expected.objects);
  if (problems.length > 0) {
    throw new PosError('WORKSPACE_INVALID', `La base contient des objets de schéma non conformes : ${problems.slice(0, 5).join(' ; ')}.`, { problems });
  }
  return `Objets de schéma conformes aux migrations (${expected.objects.size} objets).`;
}
