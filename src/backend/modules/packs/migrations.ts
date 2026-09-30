/** Schéma du module Packs (packs d'éléments, ADR G-2). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const packsMigrations: Migration[] = [
  {
    id: 'packs.0001_versions',
    description: 'Packs d’éléments : bibliothèque de l’espace, une ligne par clé et version, jamais remplacée',
    up(db) {
      db.exec(`
        CREATE TABLE packs_versions (
          pack_key TEXT NOT NULL,
          version TEXT NOT NULL,
          name TEXT NOT NULL,
          description TEXT NOT NULL,
          author TEXT NOT NULL,
          created_at TEXT NOT NULL,
          software TEXT NOT NULL,
          checksum TEXT NOT NULL,
          content TEXT NOT NULL,
          origin TEXT NOT NULL CHECK (origin IN ('created', 'imported')),
          added_at TEXT NOT NULL,
          added_by TEXT NOT NULL,
          PRIMARY KEY (pack_key, version)
        );
        CREATE TRIGGER packs_versions_no_update BEFORE UPDATE ON packs_versions
          BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: une version de pack n''est jamais modifiée'); END;
      `);
    },
  },
  {
    id: 'packs.0002_source',
    description: 'Packs d’éléments : provenance d’une version importée par une extension (colonne facultative, rien de réécrit)',
    up(db) {
      db.exec(`ALTER TABLE packs_versions ADD COLUMN source TEXT;`);
    },
  },
];
