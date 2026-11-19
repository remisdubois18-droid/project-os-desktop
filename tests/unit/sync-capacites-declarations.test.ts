/**
 * Tranche T6 de la fiche `sync-documents` (§2.15) : déclarations de réplication des modules Finance et Portefeuille.
 * Chaque module ne réplique que la table qu'il crée, avec sa portée déclarée (aucune table répliquée sans portée,
 * L2) ; leurs écrivains (`finance.setCapacity`, `portfolio.setCapacity`) sont capturables tels quels ; l'export du
 * graphe des dépendances, à chemin local, ne l'est jamais. Rejeu, portée servie et refus : essai d'intégration
 * `tests/integration/sync-capacites-equipe.test.ts`. Règles pures des écritures d'une entité qui n'est pas un objet
 * (concurrence ; rejeu d'un autre sens, défaut R7) et index des écritures concurrentes d'un envoi au point (coût de la
 * détection) — relecture du tour 2. Troisième tour (relecture du second) : règle 2 limitée aux valeurs relues dans le
 * contexte (jamais un paramètre, sondes S4 et S6), clés concurrentes inconnues jamais tenues pour écrites (sonde S7) et
 * déclaration des écritures sans événement (sonde S10). Quatrième tour (relecture du troisième) : contexte figé par le
 * point dans l'opération distribuée (`pinnedContext`, sondes Z2 et Z2b) et contrat de `finance.setCapacity` complété
 * (unité et période facultatives) ; la règle « le plus récent des deux » (`latestWrite`) et la saisie égale jugée sur la
 * valeur concurrente (`equalWriteOverwritten`) sont retirées (sondes Z3, Z3b : essais d'intégration C10 et C23).
 * Écrits d'abord sur le code du tour précédent : rouges (fonctions absentes, paramètres refusés par le contrat).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { checkTableScopes } from '../../src/backend/modules/sync/scopes';
import { ConcurrencyIndex } from '../../src/backend/sync-server/authority';
import { financeParams } from '../../src/core/contracts/api/finance';
import { portfolioParams } from '../../src/core/contracts/api/portfolio';
import { analyzeEntityWrite, clearUnrecordedWrites, isContextKey, noteUnrecordedWrite, pinnedContext, unrecordedWritesOf } from '../../src/core/sync';
import { testEnv, type TestEnv } from '../helpers/backend';
import { dispatcherOf } from '../helpers/backend-internals';

let env: TestEnv | null = null;
afterEach(() => {
  env?.cleanup();
  env = null;
});

const moduleOf = (id: string) => BACKEND_MODULES.find((m) => m.id === id)!;

/** Tables créées par les migrations d'un module (schéma vierge, modules dans l'ordre du registre). */
function ownTables(id: string): string[] {
  const db = new SqliteDb(':memory:');
  try {
    let seen = new Set<string>();
    for (const m of BACKEND_MODULES) {
      for (const migration of m.migrations) migration.up(db);
      const now = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_%' ESCAPE '\\'").map((r) => r.name);
      if (m.id === id) return now.filter((t) => !seen.has(t)).sort();
      seen = new Set(now);
    }
  } finally {
    db.close();
  }
  return [];
}

describe('T6 : déclarations de réplication de Finance et du Portefeuille', () => {
  it('chaque module réplique exactement ses tables, toutes à portée déclarée', () => {
    expect(moduleOf('finance').replication).toEqual({ replicatedTables: ownTables('finance') });
    expect(moduleOf('portfolio').replication).toEqual({ replicatedTables: ownTables('portfolio') });
    expect(ownTables('finance')).toEqual(['finance_capacities']);
    // BAO-17 (DEM-BAO17-8) : critères et notes de priorité.
    expect(ownTables('portfolio')).toEqual(['portfolio_capacities', 'portfolio_criteria', 'portfolio_scores']);
    const report = checkTableScopes(BACKEND_MODULES);
    expect(report.problems).toEqual([]);
    expect(report.unscoped.filter((u) => u.module === 'finance' || u.module === 'portfolio')).toEqual([]);
    expect(moduleOf('finance').tableScopes).toEqual({ finance_capacities: { kind: 'project', project: { column: 'project_id' } } });
    expect(moduleOf('portfolio').tableScopes).toEqual({
      portfolio_capacities: { kind: 'workspace' },
      portfolio_criteria: { kind: 'workspace' },
      portfolio_scores: { kind: 'project', project: { column: 'project_id' } },
    });
  });

  it('écrivains capturables tels quels ; export à chemin local jamais capté', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const dispatcher = dispatcherOf(app);
    expect(dispatcher.uncapturedReason('finance.setCapacity', { projectId: 'p', resource: 'Claire', capacity: 2 })).toBeNull();
    expect(dispatcher.uncapturedReason('finance.setCapacity', { projectId: 'p', resource: 'Claire', capacity: null })).toBeNull();
    expect(dispatcher.uncapturedReason('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 5 })).toBeNull();
    expect(dispatcher.uncapturedReason('portfolio.exportDependenciesVsdx', { today: '2026-10-16', targetPath: '/tmp/graphe.vsdx' })).toBe('local-path');
  });
});

describe('T6 : règle des écritures d’une entité qui n’est pas un objet (relecture du tour 2)', () => {
  it('règle 2 — même valeur de départ, autre valeur écrite par le rejeu au point : toujours un conflit, sous une clé du contexte', () => {
    // Défaut R7 : B écrit 5 « j » (méthode lue sur son poste) ; au point, la même saisie écrirait 5 « h » (méthode migrée).
    const author = [
      { key: 'capacity', before: 2, after: 5 },
      { key: 'unit', before: 'j', after: 'j' },
      { key: 'period', before: 'week', after: 'week' },
    ];
    const point = [
      { key: 'capacity', before: 2, after: 5 },
      { key: 'unit', before: 'j', after: 'h' },
      { key: 'period', before: 'week', after: 'week' },
    ];
    expect(analyzeEntityWrite({ point, author, concurrent: [] })).toEqual([
      { key: 'capacity', base: 2, mine: 5, theirs: 2 },
      { key: 'context.unit', base: 'j', mine: 'j', theirs: 'h' },
    ]);
    // Nouvelle ligne (aucune capacité avant) : même règle.
    expect(
      analyzeEntityWrite({
        point: [
          { key: 'capacity', before: null, after: 5 },
          { key: 'unit', before: null, after: 'h' },
        ],
        author: [
          { key: 'capacity', before: null, after: 5 },
          { key: 'unit', before: null, after: 'j' },
        ],
        concurrent: [],
      }),
    ).toEqual([
      { key: 'capacity', base: null, mine: 5, theirs: null },
      { key: 'context.unit', base: null, mine: 'j', theirs: 'h' },
    ]);
    // Seule l'unité diffère et rien d'autre ne change : toutes les clés du rejeu sont présentées (donnée lisible).
    expect(
      analyzeEntityWrite({
        point: [
          { key: 'capacity', before: 5, after: 5 },
          { key: 'unit', before: 'j', after: 'h' },
        ],
        author: [
          { key: 'capacity', before: 5, after: 5 },
          { key: 'unit', before: 'j', after: 'j' },
        ],
        concurrent: [],
      }),
    ).toEqual([
      { key: 'capacity', base: 5, mine: 5, theirs: 5 },
      { key: 'context.unit', base: 'j', mine: 'j', theirs: 'h' },
    ]);
    expect(isContextKey('context.unit')).toBe(true);
    expect(isContextKey('capacity')).toBe(false);
  });

  it('règle 2 — valeur de départ différente, ou changements de l’auteur inconnus : règle 1 seule (jamais un faux conflit)', () => {
    // Texte écrit d'après une autre valeur de départ (projet renommé entre-temps, par exemple) : pas un changement de sens.
    const point = [{ key: 'permissions', before: ['Lecture du projet « Bêta »'], after: ['Écriture du projet « Bêta »'] }];
    const author = [{ key: 'permissions', before: ['Lecture du projet « Beta »'], after: ['Écriture du projet « Beta »'] }];
    expect(analyzeEntityWrite({ point, author, concurrent: [] })).toBeNull();
    // Divergence d'un écart déjà présent (droit retiré) : la nouvelle saisie s'applique.
    expect(analyzeEntityWrite({ point: [{ key: 'capacity', before: 6, after: 7 }], author: [{ key: 'capacity', before: 7, after: 7 }], concurrent: [] })).toBeNull();
    // Poste d'une version antérieure : rien à comparer, la concurrence décide seule.
    expect(analyzeEntityWrite({ point: [{ key: 'unit', before: 'j', after: 'h' }], author: undefined, concurrent: [] })).toBeNull();
  });

  it('règle 1 — concurrence : clé changée et écrite par un autre nœud ; clés inconnues jamais tenues pour écrites (comme avant T6, sonde S7) ; même valeur jamais un conflit', () => {
    const point = [{ key: 'capacity', before: 2, after: 5 }];
    expect(analyzeEntityWrite({ point, author: undefined, concurrent: [] })).toBeNull();
    expect(analyzeEntityWrite({ point, author: undefined, concurrent: [['phases.cadrage.plannedEnd'], []] })).toBeNull();
    // Clés inconnues (journal du point antérieur à sa mise à jour, sans changements de l'auteur) : écriture appliquée.
    expect(analyzeEntityWrite({ point, author: undefined, concurrent: [null] })).toBeNull();
    expect(analyzeEntityWrite({ point, author: undefined, concurrent: [null, ['capacity']] })).toEqual([{ key: 'capacity', base: null, mine: 5, theirs: 2 }]);
    expect(analyzeEntityWrite({ point, author: [{ key: 'capacity', before: 1, after: 5 }], concurrent: [['capacity']] })).toEqual([{ key: 'capacity', base: 1, mine: 5, theirs: 2 }]);
    expect(analyzeEntityWrite({ point: [{ key: 'capacity', before: 5, after: 5 }], author: undefined, concurrent: [['capacity']] })).toBeNull();
  });

  it('règle 2 — seulement pour une valeur relue dans le contexte : jamais pour une clé qui est un paramètre de l’opération (texte rendu, sondes S4 et S6)', () => {
    // `access.updateRole` : même départ (permission d'espace seule), textes rendus avec le nom du projet tel qu'il est sur
    // chaque poste (projet renommé sur un autre poste). Paramètre `permissions` : jamais un changement de sens.
    const point = [{ key: 'permissions', before: ['Lire — l’espace'], after: ['Lire — l’espace', 'Lire — le projet « Beta renommé »'] }];
    const author = [{ key: 'permissions', before: ['Lire — l’espace'], after: ['Lire — l’espace', 'Lire — le projet « Beta »'] }];
    expect(analyzeEntityWrite({ point, author, concurrent: [], params: { id: 'r', rev: 1, permissions: [] } })).toBeNull();
    // Sans les paramètres (appelant d'une forme antérieure) : la règle 2 vaut pour toutes les clés décrites.
    expect(analyzeEntityWrite({ point, author, concurrent: [] })).toEqual([
      { key: 'context.permissions', base: ['Lire — l’espace'], mine: ['Lire — l’espace', 'Lire — le projet « Beta »'], theirs: ['Lire — l’espace', 'Lire — le projet « Beta renommé »'] },
    ]);
    // Capacité du projet : `capacity` est un paramètre, l'unité et la période non (relues dans la méthode du projet).
    const params = { projectId: 'P', resource: 'Claire', capacity: 5 };
    expect(
      analyzeEntityWrite({
        point: [
          { key: 'capacity', before: 2, after: 5 },
          { key: 'unit', before: 'j', after: 'h' },
        ],
        author: [
          { key: 'capacity', before: 2, after: 5 },
          { key: 'unit', before: 'j', after: 'j' },
        ],
        concurrent: [],
        params,
      }),
    ).toEqual([
      { key: 'capacity', base: 2, mine: 5, theirs: 2 },
      { key: 'context.unit', base: 'j', mine: 'j', theirs: 'h' },
    ]);
    // Paramètre écrit autrement au point qu'à l'auteur (même départ) : la règle 1 seule décide.
    expect(analyzeEntityWrite({ point: [{ key: 'capacity', before: 2, after: 6 }], author: [{ key: 'capacity', before: 2, after: 5 }], concurrent: [], params })).toBeNull();
    expect(analyzeEntityWrite({ point: [{ key: 'capacity', before: 2, after: 6 }], author: [{ key: 'capacity', before: 2, after: 5 }], concurrent: [['capacity']], params })).toEqual([{ key: 'capacity', base: 2, mine: 6, theirs: 2 }]);
    // Paramètres d'une autre forme (liste, valeur) : ignorés.
    expect(analyzeEntityWrite({ point, author, concurrent: [], params: ['permissions'] })).not.toBeNull();
  });

  it('contexte figé par le point dans l’opération distribuée : valeurs relues hors paramètres et déclarées par le contrat seulement (sondes Z2, Z2b)', () => {
    const shapeOf = (schema: unknown) => (schema as { shape: Record<string, unknown> }).shape;
    const finance = shapeOf(financeParams['finance.setCapacity']);
    const declared = (key: string) => Object.prototype.hasOwnProperty.call(finance, key);
    const params = { projectId: 'P', resource: 'Claire', capacity: 5 };
    const point = [
      { key: 'capacity', before: 2, after: 5 },
      { key: 'unit', before: 'j', after: 'j' },
      { key: 'period', before: 'week', after: 'week' },
    ];
    // Unité et période relues dans la méthode (pas des paramètres), déclarées par le contrat : figées ; paramètres gardés.
    expect(pinnedContext(params, point, declared)).toEqual({ ...params, unit: 'j', period: 'week' });
    expect(financeParams['finance.setCapacity'].safeParse(pinnedContext(params, point, declared)).success).toBe(true);
    // Retrait : valeurs écrites vides, figées telles quelles.
    expect(pinnedContext({ ...params, capacity: null }, [{ key: 'capacity', before: 5, after: null }, { key: 'unit', before: 'j', after: null }, { key: 'period', before: 'week', after: null }], declared)).toEqual({ ...params, capacity: null, unit: null, period: null });
    // Paramètre déjà fourni : jamais remplacé ; clé non déclarée par le contrat (jalon, rôle de projet) : jamais ajoutée.
    expect(pinnedContext({ ...params, unit: 'j' }, [{ key: 'unit', before: 'j', after: 'h' }], declared)).toBeNull();
    expect(pinnedContext({ projectId: 'P', phaseKey: 'cadrage' }, [{ key: 'phases.cadrage.plannedEnd', before: null, after: '2026-11-02' }], declared)).toBeNull();
    // Capacité partagée : unité et période sont des paramètres, rien à figer.
    const shared = shapeOf(portfolioParams['portfolio.setCapacity']);
    expect(pinnedContext({ resource: 'Claire', unit: 'j', period: 'week', capacity: 7 }, [{ key: 'capacity', before: 6, after: 7 }], (k) => Object.prototype.hasOwnProperty.call(shared, k))).toBeNull();
    // Paramètres d'une autre forme : rien.
    expect(pinnedContext(null, point, declared)).toBeNull();
    expect(pinnedContext(['P'], point, declared)).toBeNull();
  });

  it('contrat de `finance.setCapacity` : unité et période facultatives (ajout), bornées comme la configuration de charge', () => {
    const schema = financeParams['finance.setCapacity'];
    const base = { projectId: 'P', resource: 'Claire', capacity: 5 };
    expect(schema.safeParse(base).success).toBe(true);
    expect(schema.safeParse({ ...base, unit: 'j', period: 'month' }).success).toBe(true);
    expect(schema.safeParse({ ...base, unit: null, period: null }).success).toBe(true);
    expect(schema.safeParse({ ...base, unit: '' }).success).toBe(false);
    expect(schema.safeParse({ ...base, unit: 'x'.repeat(21) }).success).toBe(false);
    expect(schema.safeParse({ ...base, period: 'day' }).success).toBe(false);
    expect(schema.safeParse({ ...base, other: 1 }).success).toBe(false);
  });

  it('écritures sans événement déclarées par transaction : lues pour l’opération en cours seulement, effacées par le crochet', () => {
    const session = {};
    const other = {};
    const w = { entityKind: 'portfolio_capacity', entityId: 'Claire:j:week', projectId: null, changes: [{ key: 'capacity', before: 7, after: 7 }], summary: 'Capacité partagée de Claire : 7 j par semaine', operationId: 'op-1' };
    noteUnrecordedWrite(session, w);
    // Copie : la déclaration ne suit jamais une modification ultérieure de l'appelant.
    w.changes[0]!.after = 8;
    expect(unrecordedWritesOf(session, 'op-1')).toEqual([{ ...w, changes: [{ key: 'capacity', before: 7, after: 7 }] }]);
    // Déclaration d'une transaction annulée avant le crochet (autre opération) : jamais lue pour celle-ci.
    expect(unrecordedWritesOf(session, 'op-2')).toEqual([]);
    expect(unrecordedWritesOf(other, 'op-1')).toEqual([]);
    clearUnrecordedWrites(session);
    expect(unrecordedWritesOf(session, 'op-1')).toEqual([]);
  });

  it('index des écritures concurrentes d’un envoi : lu une fois, colonnes réduites, autres nœuds et lignes appliquées seulement, base plus ancienne complétée dans l’ordre', () => {
    const db = new SqliteDb(':memory:');
    try {
      for (const m of BACKEND_MODULES) for (const step of m.migrations) step.up(db);
      let seq = 0;
      const append = (node: string, status: 'applied' | 'refused', op: Record<string, unknown>, entities: string[] | null, keys?: Record<string, string[]>) => {
        seq += 1;
        const id = `op-${seq}`;
        db.run('INSERT INTO sync_authority_log (seq, id, node, op, status, received_at, entities) VALUES (?, ?, ?, ?, ?, ?, ?)', seq, id, node, JSON.stringify(op), status, '2026-10-17T00:00:00.000Z', entities ? JSON.stringify(entities) : null);
        if (keys) db.run('INSERT INTO sync_state (key, value) VALUES (?, ?)', `op-keys:${id}`, JSON.stringify(keys));
      };
      append('A', 'applied', { method: 'finance.setCapacity', params: { projectId: 'P', resource: 'Claire', capacity: 3 } }, ['P:Claire'], { 'P:Claire': ['capacity'] }); // 1
      append('B', 'applied', { method: 'finance.setCapacity', params: {} }, ['P:Claire']); // 2 : nœud de l'envoi, exclu
      append('A', 'refused', { method: 'finance.setCapacity', params: {} }, ['P:Claire']); // 3 : refusée, exclue
      append('C', 'applied', { method: 'projects.migrate', params: { id: 'P' }, changes: [{ key: 'methodVersion', before: '1.0.0', after: '1.1.0' }] }, null); // 4 : objet visé par params.id
      append('A', 'applied', { method: 'finance.setCapacity', params: {} }, ['P:Claire', 'P:Lou']); // 5
      let reads = 0;
      const counting = { all: (...a: Parameters<typeof db.all>) => ((reads += 1), db.all(...a)) } as unknown as typeof db;
      const index = new ConcurrencyIndex(counting, 'B');
      expect(index.rowsFor('P:Claire', 3).map((r) => r.seq)).toEqual([5]);
      // Objet visé et changements de l'auteur lus par SQLite dans l'opération gardée (jamais l'opération entière).
      expect(index.rowsFor('P', 3)).toEqual([{ seq: 4, target: 'P', changes: JSON.stringify([{ key: 'methodVersion', before: '1.0.0', after: '1.1.0' }]), entities: null, keys: null }]);
      expect(index.rowsFor('P:Lou', 4).map((r) => r.seq)).toEqual([5]);
      expect(reads).toBe(1);
      // Base plus ancienne : plage manquante seule, ordre du point rétabli.
      expect(index.rowsFor('P:Claire', 0).map((r) => r.seq)).toEqual([1, 5]);
      expect(index.rowsFor('P:Claire', 0)[0]!.keys).toBe(JSON.stringify({ 'P:Claire': ['capacity'] }));
      expect(reads).toBe(2);
      expect(index.rowsFor('P:Claire', 2).map((r) => r.seq)).toEqual([5]);
      expect(reads).toBe(2);
    } finally {
      db.close();
    }
  });
});
