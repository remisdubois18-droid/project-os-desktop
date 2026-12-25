/** D-535 : chaque table du schéma réel est soit jugée, soit gardée ici avec sa raison. Une table neuve fait échouer cet essai tant qu'elle n'est pas rangée. */
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/backend/db/sqlite';
import { ADMIN_TABLE_RULES, FACT_COLUMNS, KEPT_HERE, KEPT_HERE_PREFIXES, keptHere, PROJECT_TABLE_RULES, TEAM_TABLE_RULES } from '../../src/core/team/rights/tables';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let db: Db;
let tables: string[];
const columns = new Map<string, { name: string; pk: number }[]>();

beforeAll(async () => {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  db = app.requireSession().db;
  tables = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").map((t) => t.name);
  for (const t of tables) columns.set(t, db.all<{ name: string; pk: number }>(`SELECT name, pk FROM pragma_table_info('${t}')`));
}, 60_000);
afterAll(() => env.cleanup());

const ruled = { ...PROJECT_TABLE_RULES, ...TEAM_TABLE_RULES, ...ADMIN_TABLE_RULES };
const has = (table: string, column: string): boolean => columns.get(table)?.some((c) => c.name === column) ?? false;

describe('tables échangées', () => {
  it('chaque table est jugée ou gardée ici, jamais les deux', () => {
    expect(tables.filter((t) => !Object.hasOwn(ruled, t) && keptHere(t) === null)).toEqual([]);
    expect(tables.filter((t) => Object.hasOwn(ruled, t) && keptHere(t) !== null)).toEqual([]);
    const lists = [PROJECT_TABLE_RULES, TEAM_TABLE_RULES, ADMIN_TABLE_RULES].flatMap((rules) => Object.keys(rules));
    expect(lists.filter((t, i) => lists.indexOf(t) !== i)).toEqual([]);
  });
  it('aucune règle ne vise une table ou une famille disparue', () => {
    expect([...Object.keys(ruled), ...Object.keys(KEPT_HERE)].filter((t) => !tables.includes(t))).toEqual([]);
    // `team_` : tables du suivi des échanges, créées par le lot « changements » (D-532).
    expect(Object.keys(KEPT_HERE_PREFIXES).filter((p) => p !== 'team_' && !tables.some((t) => t.startsWith(p)))).toEqual([]);
  });
  it('la clé d’échange est la clé de la table, sauf le Journal dont le numéro est propre à l’ordinateur', () => {
    const wrong = Object.entries(ruled).filter(([table, rule]) => {
      const pk = columns.get(table)!.filter((c) => c.pk > 0).sort((a, b) => a.pk - b.pk).map((c) => c.name);
      return JSON.stringify(pk) !== JSON.stringify(rule.key);
    });
    expect(wrong.map(([t]) => t)).toEqual(['events']);
  });
  it('les colonnes que lisent les règles existent', () => {
    const cited = [
      ...Object.entries(FACT_COLUMNS).flatMap(([t, cols]) => cols.map((c) => [t, c] as const)),
      ...Object.entries(PROJECT_TABLE_RULES).flatMap(([t, r]) => [...r.key, ...(r.hides ?? []), ...(r.ownerColumns ?? [])].map((c) => [t, c] as const)),
      ...Object.entries(ADMIN_TABLE_RULES).flatMap(([t, r]) => [...(r.signer ? [r.signer] : []), ...(r.settled ?? [])].map((c) => [t, c] as const)),
    ];
    expect(cited.filter(([t, c]) => !has(t, c)).map((x) => x.join('.'))).toEqual([]);
  });
  it('une colonne qui efface ou archive est déclarée : la mettre à la corbeille demande la Suppression', () => {
    // Retirer son propre commentaire est un détail de la tâche : Modification. Une migration de méthode est réservée au responsable.
    const settled = ['card_comments.deleted_at', 'project_migrations.reverted_at'];
    const missing = Object.entries(PROJECT_TABLE_RULES).filter(([, rule]) => !rule.isArchive).flatMap(([table, rule]) =>
      columns.get(table)!.map((c) => c.name).filter((c) => /^(deleted|archived|reverted)_at$/.test(c) && !rule.hides?.includes(c) && !rule.ownerColumns?.includes(c)).map((c) => `${table}.${c}`));
    expect(missing.sort()).toEqual(settled);
  });
});
