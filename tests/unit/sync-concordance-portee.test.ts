/**
 * Concordance bornée à la portée du compte (R-48, lot L2-g, arbitrage 5) : `replicatedFingerprintsInScope` ne
 * hache que les lignes **remises** au compte (verdict `delivered` de `scopes.ts` — le même que l'état réduit et
 * l'audit du réalignement). Une copie réduite et le point concordent sans fausse divergence sur les lignes hors
 * de sa portée ; une différence **en** portée est toujours relevée. La concordance plein tableau
 * (`replicatedFingerprints`) ne joue qu'à l'inscription d'origine (`last_seq === null`).
 */
import { describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import type { BackendModule } from '../../src/backend/modules/types';
import { differingTables, replicatedFingerprints, replicatedFingerprintsInScope } from '../../src/backend/modules/sync/concordance';
import type { ScopeView } from '../../src/backend/modules/sync/scopes';

/** Module témoin : portées `project`, `link` (deux extrémités), `account` (avec valeur sans compte) et `via`. */
const moduleTemoin: BackendModule = {
  id: 'temoin',
  migrations: [],
  replication: { replicatedTables: ['t_proj', 't_dep', 't_lien', 't_acc', 't_ws'] },
  tableScopes: {
    t_proj: { kind: 'project', project: { column: 'project_id' } },
    // Portée projet par jointure (`via`) : t_dep.cible_id → t_proj.id → project_id.
    t_dep: { kind: 'project', project: { column: 'cible_id', via: [{ table: 't_proj', key: 'id', column: 'project_id' }] } },
    // Portée `link` : les DEUX extrémités doivent être lues (jamais l'union).
    t_lien: { kind: 'link', ends: [{ column: 'pa' }, { column: 'pb' }] },
    t_acc: { kind: 'account', column: 'account_id', noAccountValues: ['local'] },
    // t_ws : aucune portée réductible (espace) — empreinte entière.
    t_ws: { kind: 'workspace' },
  },
};

function base(withExtras: boolean): SqliteDb {
  const db = new SqliteDb(':memory:');
  db.exec(`
    CREATE TABLE t_proj (id TEXT PRIMARY KEY, project_id TEXT, data TEXT);
    CREATE TABLE t_dep (id TEXT PRIMARY KEY, cible_id TEXT, data TEXT);
    CREATE TABLE t_lien (id TEXT PRIMARY KEY, pa TEXT, pb TEXT);
    CREATE TABLE t_acc (id TEXT PRIMARY KEY, account_id TEXT, data TEXT);
    CREATE TABLE t_ws (key TEXT PRIMARY KEY, value TEXT);
    INSERT INTO t_proj VALUES ('a1', 'p1', 'alpha-1'), ('a2', 'p1', 'alpha-2');
    INSERT INTO t_dep VALUES ('d1', 'a1', 'lie a1');
    INSERT INTO t_lien VALUES ('l1', 'p1', 'p1');
    INSERT INTO t_acc VALUES ('x', 'noor', 'préférence noor'), ('z', 'local', 'choix du poste');
    INSERT INTO t_ws VALUES ('k', 'v');
  `);
  if (withExtras) {
    // Lignes hors de la portée du compte servi : projet p2, autre compte, lien transversal — présentes au point,
    // absentes de la copie réduite.
    db.exec(`
      INSERT INTO t_proj VALUES ('b1', 'p2', 'beta-1');
      INSERT INTO t_dep VALUES ('d2', 'b1', 'lie b1');
      INSERT INTO t_lien VALUES ('l2', 'p1', 'p2'), ('l3', 'p2', 'p2');
      INSERT INTO t_acc VALUES ('y', 'camille', 'préférence camille');
    `);
  }
  return db;
}

const VUE_NOOR: ScopeView = { accountId: 'noor', readableProjects: new Set(['p1']) };

describe('L2-g : empreintes bornées à la portée du compte', () => {
  it('aucune fausse divergence : la copie réduite concorde avec le point sur les lignes en portée', () => {
    const point = base(true);
    const copie = base(false);
    try {
      // Plein tableau : les lignes hors portée du point font diverger — c'est pourquoi elle ne joue que si
      // `last_seq === null` (inscription d'origine), jamais après un réalignement.
      const pleines = differingTables(replicatedFingerprints(copie, [moduleTemoin]), replicatedFingerprints(point, [moduleTemoin]));
      expect(pleines).toEqual(['t_acc', 't_dep', 't_lien', 't_proj']);
      // Bornée à la portée : mêmes empreintes — pas de fausse divergence.
      const vues = differingTables(replicatedFingerprintsInScope(copie, [moduleTemoin], VUE_NOOR), replicatedFingerprintsInScope(point, [moduleTemoin], VUE_NOOR));
      expect(vues).toEqual([]);
      // Toutes les tables répliquées sont couvertes des deux côtés.
      expect(Object.keys(replicatedFingerprintsInScope(point, [moduleTemoin], VUE_NOOR)).sort()).toEqual(['t_acc', 't_dep', 't_lien', 't_proj', 't_ws']);
    } finally {
      point.close();
      copie.close();
    }
  });

  it('une différence en portée est toujours relevée', () => {
    const point = base(true);
    const copie = base(false);
    try {
      copie.run(`UPDATE t_proj SET data = 'retouché ici' WHERE id = 'a1'`);
      expect(differingTables(replicatedFingerprintsInScope(copie, [moduleTemoin], VUE_NOOR), replicatedFingerprintsInScope(point, [moduleTemoin], VUE_NOOR))).toEqual(['t_proj']);
    } finally {
      point.close();
      copie.close();
    }
  });

  it('une table à portée espace (ou sans portée réductible) est hachée entière', () => {
    const point = base(true);
    const copie = base(false);
    try {
      copie.run(`INSERT INTO t_ws VALUES ('autre', 'w')`);
      expect(differingTables(replicatedFingerprintsInScope(copie, [moduleTemoin], VUE_NOOR), replicatedFingerprintsInScope(point, [moduleTemoin], VUE_NOOR))).toEqual(['t_ws']);
    } finally {
      point.close();
      copie.close();
    }
  });

  it('les lignes « origine seule » et « sans compte » ne divergent jamais', () => {
    const point = base(true);
    const copie = base(false);
    try {
      // Orpheline côté point (jonction absente) : gardée au point, jamais servie — ignorée des deux côtés.
      point.run(`INSERT INTO t_dep VALUES ('orpheline', 'inconnue', 'jointure absente')`);
      // « sans compte » (valeur exclue par noAccountValues) : présente ici seulement.
      copie.run(`INSERT INTO t_acc VALUES ('w', 'local', 'autre choix de poste')`);
      expect(differingTables(replicatedFingerprintsInScope(copie, [moduleTemoin], VUE_NOOR), replicatedFingerprintsInScope(point, [moduleTemoin], VUE_NOOR))).toEqual([]);
    } finally {
      point.close();
      copie.close();
    }
  });

  it('élargir la vue refait diverger (la portée est celle du compte servi)', () => {
    const point = base(true);
    const copie = base(false);
    try {
      const elargie: ScopeView = { accountId: 'noor', readableProjects: new Set(['p1', 'p2']) };
      const vues = differingTables(replicatedFingerprintsInScope(copie, [moduleTemoin], elargie), replicatedFingerprintsInScope(point, [moduleTemoin], elargie));
      expect(vues).toContain('t_proj');
      expect(vues).toContain('t_lien');
    } finally {
      point.close();
      copie.close();
    }
  });
});
