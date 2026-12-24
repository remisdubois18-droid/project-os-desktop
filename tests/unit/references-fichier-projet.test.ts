/**
 * Toute colonne `*_id` d'une table reprise dit ce qu'elle désigne : une ligne (clé étrangère, ou référence de `references.ts`), ou autre chose,
 * avec sa raison. Une colonne nouvelle oubliée rendait le fichier du projet illisible chez l'autre personne (série de réunions, D-566).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { LOOSE_REFERENCES, NOT_A_ROW } from '../../src/backend/modules/projectfile/references';
import { readSchema, type Schema } from '../../src/backend/modules/projectfile/schema-info';
import { classifyTables, type TableClass } from '../../src/backend/modules/projectfile/select';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { LOOSE_REFS } from '../../src/backend/modules/team/changes/catalog';

let db: SqliteDb;
let schema: Schema;
let classes: ReadonlyMap<string, TableClass>;
beforeAll(() => {
  db = new SqliteDb(':memory:');
  for (const m of BACKEND_MODULES) for (const migration of m.migrations) migration.up(db);
  schema = readSchema(db);
  classes = classifyTables(BACKEND_MODULES, schema).classes;
});
afterAll(() => db.close());

const carried = (table: string) => classes.get(table)?.kind === 'carried';
const idColumns = () => [...schema].filter(([t]) => carried(t)).flatMap(([t, info]) => info.columns.filter((c) => c.name.endsWith('_id')).map((c) => ({ table: t, column: c.name, declared: info.foreignKeys.some((fk) => fk.from === c.name) })));

describe('identifiants des tables reprises dans le fichier du projet', () => {
  it('chaque colonne *_id est une référence déclarée, ou dite « pas une ligne » avec sa raison', () => {
    const unknown = idColumns().filter((c) => !c.declared && !(c.column in NOT_A_ROW) && !(`${c.table}.${c.column}` in LOOSE_REFERENCES)).map((c) => `${c.table}.${c.column}`);
    expect(unknown, `Dites ce que désigne ${unknown.join(', ')} dans projectfile/references.ts, puis remplissez-la dans l’essai du projet entier.`).toEqual([]);
    expect(idColumns().length).toBeGreaterThan(90);
    for (const [column, reason] of Object.entries(NOT_A_ROW)) expect(reason.length, column).toBeGreaterThan(5);
  });

  it('la liste ne garde rien de périmé ni de contradictoire', () => {
    const known = new Set(idColumns().map((c) => `${c.table}.${c.column}`));
    for (const [place, { target, mayBeGone }] of Object.entries(LOOSE_REFERENCES)) {
      expect(known.has(place), place).toBe(true);
      expect(place.split('.')[1]! in NOT_A_ROW, place).toBe(false);
      expect(carried(target), `${place} → ${target}`).toBe(true);
      const columns = schema.get(target)!.columns.map((c) => c.name);
      // Une ligne qui a pu partir est cherchée dans les autres projets du receveur, par ces deux colonnes.
      expect(columns, target).toEqual(expect.arrayContaining(mayBeGone === undefined ? ['id'] : ['id', 'project_id']));
    }
    for (const column of Object.keys(NOT_A_ROW)) expect(idColumns().some((c) => c.column === column), column).toBe(true);
  });

  it('une clé étrangère entre tables reprises n’est jamais dite « pas une ligne »', () => {
    const hidden = [...schema].filter(([t]) => carried(t)).flatMap(([t, info]) => info.foreignKeys.filter((fk) => carried(fk.table) && fk.from in NOT_A_ROW).map((fk) => `${t}.${fk.from}`));
    expect(hidden).toEqual([]);
  });

  it('le mode équipe et le fichier du projet désignent les mêmes lignes', () => {
    for (const [table, refs] of Object.entries(LOOSE_REFS)) for (const ref of refs) if (carried(table)) expect(LOOSE_REFERENCES[`${table}.${ref.from}`]?.target, `${table}.${ref.from}`).toBe(ref.table);
  });
});
