/** Schéma du module Import (UC-06). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';
import { citationTriggers } from '../../workspace/stored-contents';

export const importsMigrations: Migration[] = [
  {
    id: 'imports.0001_batches',
    description: 'Import : lots d’import (qui, quand, quel fichier, quelles correspondances) et résultat de chaque ligne',
    up(db) {
      db.exec(`
        CREATE TABLE import_batches (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects(id),
          kind TEXT NOT NULL CHECK (kind IN ('items', 'documents')),
          type_key TEXT NOT NULL,
          file_name TEXT NOT NULL,
          file_sha256 TEXT,
          size INTEGER,
          encoding TEXT,
          delimiter TEXT,
          stored_path TEXT,
          settings TEXT NOT NULL,
          counts TEXT NOT NULL,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          reverted_at TEXT,
          reverted_by TEXT,
          revert_reason TEXT,
          -- Confirmation distincte des décisions importées comme prises (JSON : nombre, auteur, date), sinon NULL.
          decision_confirmation TEXT
        );
        CREATE INDEX import_batches_project ON import_batches (project_id, created_at);
        CREATE TABLE import_rows (
          batch_id TEXT NOT NULL REFERENCES import_batches(id),
          row_index INTEGER NOT NULL,
          line INTEGER NOT NULL,
          outcome TEXT NOT NULL CHECK (outcome IN ('created', 'updated', 'unchanged', 'skipped', 'error')),
          item_id TEXT,
          item_ref TEXT,
          item_rev INTEGER,
          title TEXT NOT NULL,
          message TEXT,
          before TEXT,
          PRIMARY KEY (batch_id, row_index)
        );
        -- Le résultat d'une ligne est un constat : il ne se modifie ni ne se supprime.
        CREATE TRIGGER import_rows_no_update BEFORE UPDATE ON import_rows BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: le résultat d’une ligne d’import ne se modifie pas');
        END;
        CREATE TRIGGER import_rows_no_delete BEFORE DELETE ON import_rows BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: le résultat d’une ligne d’import ne se supprime pas');
        END;
      `);
    },
  },
  {
    id: 'imports.0002_saved_mappings',
    description: 'Import : correspondances de colonnes enregistrées par nom d’en-tête, par projet et type d’objet',
    up(db) {
      db.exec(`
        CREATE TABLE import_mappings (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects(id),
          type_key TEXT NOT NULL,
          name TEXT NOT NULL,
          -- JSON : [{ header (nom normalisé), target }] ; correspondances de valeurs ; feuille, encodage, séparateur.
          entries TEXT NOT NULL,
          value_mappings TEXT NOT NULL,
          sheet TEXT,
          encoding TEXT,
          delimiter TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          UNIQUE (project_id, type_key, name)
        );
      `);
    },
  },
  {
    // Mandat D-288, tranche x-c-connecteurs (CH-388), S28 : numéro de ticket de la ligne, gardé avec son résultat. Un élément
    // rapproché par son titre (ou sa référence) est ensuite retrouvé par ce numéro, même renommé dans l'outil.
    id: 'imports.0003_numero_de_la_ligne',
    description: 'Import : numéro de ticket et outil de chaque ligne appliquée, pour retrouver un élément rapproché par son numéro',
    up(db) {
      db.exec(`
        ALTER TABLE import_rows ADD COLUMN external_key TEXT;
        ALTER TABLE import_rows ADD COLUMN external_source TEXT;
      `);
    },
  },
  {
    // D-424 (DATA-N08) : liens entre tâches recréés par l'import d'un planning. Bilan (créés, déjà présents, écartés, détail) et identifiants
    // des liens créés, pour le compte rendu du lot et pour « Annuler le lot » ; `NULL` pour un lot sans liens demandés.
    id: 'imports.0004_liens',
    description: 'Import : bilan des liens entre tâches recréés par le lot et identifiants des liens créés',
    up(db) {
      db.exec(`ALTER TABLE import_batches ADD COLUMN links TEXT;`);
    },
  },
  {
    id: 'imports.0005_contents',
    description: 'Fichier source de chaque import cité dans la table des contenus (D-500)',
    up(db) {
      db.exec(
        citationTriggers('import_batches', 'imported_file', {
          sha256: 'file_sha256',
          size: (row) => `COALESCE(${row}size, 0)`,
          held: (row) => `${row}stored_path IS NOT NULL AND ${row}file_sha256 IS NOT NULL`,
          columns: ['stored_path'],
        }),
      );
    },
  },
];
