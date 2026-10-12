/**
 * CH-99 — `sync.0015_received_account` : `account_id` sur `sync_received` (fin de la limite B-17 des
 * comptes homonymes). Vérifié sur une base façonnée au schéma d'avant la migration :
 * - colonne ajoutée ; écriture possible avec l'identifiant ;
 * - remplissage des lignes existantes quand l'auteur est déductible de la ligne : compte de
 *   l'opération locale (réception « own » ou opération « à appliquer au retour »), compte relevé
 *   par objet touché (`sync_received_entities`, EC-56) pour les reçues appliquées ; NULL sinon ;
 * - migration idempotente : rejouée, elle n'échoue pas et ne réécrit aucune valeur.
 * Le filtrage du journal (identifiant, repli nom sur les lignes NULL) est éprouvé en intégration
 * (`tests/integration/sec-b17-journal-compte.test.ts`).
 */
import { describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { syncMigrations } from '../../src/backend/modules/sync/index';

const MIGRATION = 'sync.0015_received_account';

/** Base au schéma d'avant `sync.0015` (extrait de `sync.0002` et `sync.0007`), lignes témoins posées. */
function dbAvant(): SqliteDb {
  const db = new SqliteDb(':memory:');
  db.exec(`
    CREATE TABLE sync_ops (
      local_seq INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      account_id TEXT NOT NULL,
      account_name TEXT NOT NULL
    );
    CREATE TABLE sync_received (
      id TEXT PRIMARY KEY,
      point_seq INTEGER NOT NULL,
      method TEXT NOT NULL,
      account_name TEXT NOT NULL,
      outcome TEXT NOT NULL CHECK (outcome IN ('applied', 'failed', 'own')),
      error TEXT,
      received_at TEXT NOT NULL
    );
    CREATE TABLE sync_received_entities (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      op_id TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      account_id TEXT NOT NULL,
      UNIQUE (op_id, entity_id)
    );
    INSERT INTO sync_ops (id, account_id, account_name) VALUES
      ('op-propre', 'acc-local', 'Camille'),
      ('op-retour', 'acc-local', 'Camille');
    INSERT INTO sync_received (id, point_seq, method, account_name, outcome, received_at) VALUES
      ('op-propre',   10, 'items.create', 'Camille', 'own',     't1'),
      ('op-appliquee',11, 'items.update', 'Noor',    'applied', 't2'),
      ('op-retour',   12, 'items.update', 'Camille', 'applied', 't3'),
      ('op-sans-objets', 13, 'sync.noop', 'Noor',    'applied', 't4'),
      ('op-refusee',  14, 'items.create', 'Noor',    'failed',  't5');
    INSERT INTO sync_received_entities (op_id, entity_id, account_id) VALUES
      ('op-appliquee', 'i-1', 'acc-noor'),
      ('op-appliquee', 'i-2', 'acc-noor');
  `);
  return db;
}

const migration = () => {
  const m = syncMigrations.find((x) => x.id === MIGRATION);
  if (!m) throw new Error(`${MIGRATION} absente du catalogue`);
  return m;
};

describe(`${MIGRATION} (CH-99)`, () => {
  it('ajoute account_id et remplit les lignes déductibles ; NULL pour les autres', () => {
    const db = dbAvant();
    try {
      expect(db.all<{ name: string }>(`SELECT name FROM pragma_table_info('sync_received')`).map((c) => c.name)).not.toContain('account_id');
      migration().up(db);
      expect(db.all<{ name: string }>(`SELECT name FROM pragma_table_info('sync_received')`).map((c) => c.name)).toContain('account_id');
      const rows = db.all<{ id: string; account_id: string | null }>('SELECT id, account_id FROM sync_received ORDER BY point_seq');
      expect(rows).toEqual([
        // « own » : compte de l'opération locale de même identifiant (exact).
        { id: 'op-propre', account_id: 'acc-local' },
        // Appliquée : compte auteur relevé par objet touché (EC-56).
        { id: 'op-appliquee', account_id: 'acc-noor' },
        // « À appliquer au retour » (L2-c) : opération du journal revenue du point — même source exacte.
        { id: 'op-retour', account_id: 'acc-local' },
        // Appliquée sans objet touché (reçue avant `sync.0007` ou opération sans écriture) : non déductible.
        { id: 'op-sans-objets', account_id: null },
        // Refusée au rejeu : jamais de transaction ni d'objet touché — non déductible (filtre par nom gardé).
        { id: 'op-refusee', account_id: null },
      ]);
      // Le nom est conservé pour la présentation et le repli des lignes sans identifiant.
      expect(db.get<{ account_name: string }>(`SELECT account_name FROM sync_received WHERE id = 'op-appliquee'`)).toEqual({ account_name: 'Noor' });
    } finally {
      db.close();
    }
  });

  it('est idempotente : rejouée, aucune erreur et aucune valeur réécrite', () => {
    const db = dbAvant();
    try {
      migration().up(db);
      // Une ligne écrite entre-temps (identifiant déjà porté) n'est jamais retouchée.
      db.run(`INSERT INTO sync_received (id, point_seq, method, account_name, account_id, outcome, received_at) VALUES ('op-nouvelle', 15, 'items.create', 'Noor', 'acc-noor', 'applied', 't6')`);
      db.run(`UPDATE sync_received SET account_id = 'corrige' WHERE id = 'op-appliquee'`);
      migration().up(db);
      expect(db.get<{ account_id: string }>(`SELECT account_id FROM sync_received WHERE id = 'op-appliquee'`)!.account_id).toBe('corrige');
      expect(db.get<{ account_id: string }>(`SELECT account_id FROM sync_received WHERE id = 'op-nouvelle'`)!.account_id).toBe('acc-noor');
      // Schéma d'après rejoué tel quel : une table déjà migrée n'est pas alterée une seconde fois.
      expect(db.all<{ name: string }>(`SELECT name FROM pragma_table_info('sync_received')`).filter((c) => c.name === 'account_id')).toHaveLength(1);
    } finally {
      db.close();
    }
  });

  it('colonne déjà présente (copie au schéma plus récent, migration non marquée) : remplissage seul, sans erreur', () => {
    const db = dbAvant();
    try {
      db.exec('ALTER TABLE sync_received ADD COLUMN account_id TEXT');
      migration().up(db);
      expect(db.get<{ account_id: string }>(`SELECT account_id FROM sync_received WHERE id = 'op-propre'`)!.account_id).toBe('acc-local');
      expect(db.get<{ account_id: string }>(`SELECT account_id FROM sync_received WHERE id = 'op-appliquee'`)!.account_id).toBe('acc-noor');
    } finally {
      db.close();
    }
  });
});
