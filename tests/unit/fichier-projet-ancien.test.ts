/**
 * Fichier du projet fait par une version plus ancienne (D-619) : ce que chaque évolution de la base ajoute aux données d'un projet est déclaré
 * (`ADDED_SINCE`), sinon un projet prêté ou envoyé avant une mise à jour ne pourrait plus être repris après.
 */
import { describe, expect, it } from 'vitest';
import { migrate, type ModuleMigrations } from '../../src/backend/db/migrations';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { completeOlderBody, isSameState, stateSha256 } from '../../src/backend/modules/projectfile/older-file';
import { readSchema } from '../../src/backend/modules/projectfile/schema-info';
import { classifyTables } from '../../src/backend/modules/projectfile/select';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { ProjectFileBody } from '../../src/core/contracts/project-file';
import { ADDED_SINCE, isSince091, missingAdditions } from '../../src/core/domain/project-file-older';

const NOW = '2026-12-24T10:00:00.000Z';
const modules: ModuleMigrations[] = BACKEND_MODULES.map((m) => ({ module: m.id, migrations: m.migrations ?? [] }));
const all = modules.flatMap((m) => m.migrations.map((x) => x.id));
const HOWTO = 'Une évolution qui ajoute une table ou une colonne aux données d’un projet se déclare dans ADDED_SINCE (src/core/domain/project-file-older.ts). Si elle change des valeurs, lire l’en-tête de ce fichier.';

function base(): SqliteDb {
  const db = new SqliteDb(':memory:');
  migrate(db, modules, 'essai', NOW);
  return db;
}
const carriedIn = (db: SqliteDb): Set<string> => new Set([...classifyTables(BACKEND_MODULES, readSchema(db)).classes].filter(([, c]) => c.kind === 'carried').map(([t]) => t));

describe('évolutions de la base et fichiers plus anciens', () => {
  it('chaque ajout aux données d’un projet depuis la 0.9.1 est déclaré, évolution par évolution', () => {
    const reference = base();
    const carried = carriedIn(reference);
    reference.close();
    const db = new SqliteDb(':memory:');
    const columns = () => new Map([...readSchema(db)].filter(([t]) => carried.has(t)).map(([t, i]) => [t, i.columns.map((c) => c.name)]));
    const found: Record<string, Record<string, string[] | 'table'>> = {};
    const writes: string[] = [];
    let current = '';
    const exec = db.exec.bind(db);
    const run = db.run.bind(db);
    const watch = (sql: string) => {
      const target = /^\s*(?:UPDATE|DELETE\s+FROM|INSERT\s+(?:OR\s+\w+\s+)?INTO|DROP\s+TABLE(?:\s+IF\s+EXISTS)?)\s+"?(\w+)/gim;
      const alone = sql.replace(/--.*$/gm, '').replace(/CREATE\s+TRIGGER[\s\S]*?\bEND\s*;/gi, '');
      for (const m of alone.matchAll(target)) if (isSince091(current) && carried.has(m[1]!)) writes.push(`${current} : ${m[0].trim()}`);
    };
    db.exec = (sql: string) => (watch(sql), exec(sql));
    db.run = (sql: string, ...values) => (watch(sql), run(sql, ...values));
    let before = columns();
    modules.forEach((mod, at) => {
      mod.migrations.forEach((migration, i) => {
        current = migration.id;
        migrate(db, modules.map((m, k) => (k < at ? m : { module: m.module, migrations: k === at ? m.migrations.slice(0, i + 1) : [] })), 'essai', NOW);
        const after = columns();
        if (isSince091(migration.id)) {
          const added: Record<string, string[] | 'table'> = {};
          for (const [table, names] of after) {
            const old = before.get(table);
            if (!old) added[table] = 'table';
            else if (names.join() !== old.join()) added[table] = names.filter((n) => !old.includes(n));
          }
          for (const [table, names] of before) expect(after.get(table), `${migration.id} retire ou déplace des données de ${table}. ${HOWTO}`).toEqual(expect.arrayContaining(names));
          if (Object.keys(added).length > 0) found[migration.id] = added;
        }
        before = after;
      });
    });
    db.close();
    expect(found, HOWTO).toEqual(ADDED_SINCE);
    expect(writes, HOWTO).toEqual([]);
  });

  it('ne complète que ce qui manque depuis la 0.9.1', () => {
    const of091 = all.filter((id) => !isSince091(id));
    expect(of091).toHaveLength(182);
    expect(missingAdditions(all, of091)).toEqual(all.filter(isSince091));
    expect(missingAdditions(all, all), 'fichier à jour').toBeNull();
    expect(missingAdditions(all, of091.slice(0, -1)), 'plus ancien que la 0.9.1').toBeNull();
    expect(missingAdditions(all, [...of091, 'core.9999_futur']), 'plus récent sur un point').toBeNull();
  });
});

describe('contenu complété et état noté par un prêt', () => {
  const body = (columns: string[], rows: (string | number | null)[][]): ProjectFileBody => ({ tables: [{ name: 'doc_review_circuits', columns, rows }] }) as unknown as ProjectFileBody;
  const of091 = all.filter((id) => !isSince091(id));

  it('colonne neuve à sa valeur par défaut, tables neuves vides ; un fichier qui se contredit n’est pas complété', () => {
    const db = base();
    try {
      const schema = readSchema(db);
      const done = completeOlderBody(db, body(['id'], [['c1'], ['c2']]), of091, schema)!;
      expect(done.tables.find((t) => t.name === 'doc_review_circuits')).toEqual({ name: 'doc_review_circuits', columns: ['id', 'in_turn'], rows: [['c1', 0], ['c2', 0]] });
      expect(done.tables.find((t) => t.name === 'flows')!.columns).toContain('device');
      expect(done.tables.filter((t) => t.name !== 'doc_review_circuits').every((t) => t.rows.length === 0)).toBe(true);
      expect(completeOlderBody(db, body(['id', 'in_turn'], [['c1', 1]]), of091, schema)).toBeNull();
      expect(completeOlderBody(db, body(['id'], [['c1']]), all, schema)).toBeNull();
    } finally {
      db.close();
    }
  });

  it('état noté entre deux mises à jour : reconnu, avec les ajouts déjà connus alors, même vides (D-1369)', () => {
    const db = new SqliteDb(':memory:');
    const last = 'workcal.0007_project_days';
    try {
      migrate(db, modules.map((m) => ({ ...m, migrations: m.migrations.filter((x) => x.id !== last) })), 'avant', NOW);
      migrate(db, modules, 'après', '2026-12-31T10:00:00.000Z');
      const before = [{ name: 'items', columns: ['id', 'deadline'], rows: [['i1', null]] }, { name: 'flows', columns: ['id'], rows: [] }];
      const now = (rows: string[][]) => [...before, { name: 'workcal_project_days', columns: ['project_id'], rows }];
      expect(isSameState(db, now([]), stateSha256(before))).toBe(true);
      expect(isSameState(db, now([['p1']]), stateSha256(before))).toBe(false);
      expect(isSameState(db, now([]), stateSha256([{ name: 'items', columns: ['id'], rows: [['i1']] }])), 'depuis la 0.9.1').toBe(true);
    } finally {
      db.close();
    }
  });

  it('état noté par la 0.9.1 : reconnu tant que les ajouts sont vides, refusé dès qu’un seul est rempli', () => {
    const db = base();
    try {
      const items = (title: string, deadline: string | null) => [{ name: 'items', columns: ['id', 'title', 'deadline'], rows: [['i1', title, deadline]] }];
      const noted = stateSha256([{ name: 'items', columns: ['id', 'title'], rows: [['i1', 'Titre']] }]);
      expect(isSameState(db, [...items('Titre', null), { name: 'flows', columns: ['id'], rows: [] }], noted)).toBe(true);
      expect(isSameState(db, items('Titre', '2027-01-04'), noted)).toBe(false);
      expect(isSameState(db, items('Autre', null), noted)).toBe(false);
      expect(isSameState(db, [...items('Titre', null), { name: 'flows', columns: ['id'], rows: [['f1']] }], noted)).toBe(false);
      expect(isSameState(db, items('Titre', null), null)).toBe(false);
    } finally {
      db.close();
    }
  });
});
