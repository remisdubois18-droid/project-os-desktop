/** Schéma du module Pièces jointes de carte. Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import { citationTriggers } from '../../workspace/stored-contents';
import type { Migration } from '../../db/migrations';

export const cardfilesMigrations: Migration[] = [
  {
    id: 'cardfiles.0001_init',
    description: 'Pièces jointes d’une carte',
    up(db) {
      db.exec(`
        -- Pièce jointe d'une carte. project_id est dénormalisé (portée de réplication projet et clé du contenu au point).
        -- relative_path est dérivé (files/cards/<carte>/<id>-<nom>) et vérifié à chaque emploi : jamais lu tel quel d'un autre poste.
        CREATE TABLE card_files (
          id TEXT PRIMARY KEY,
          item_id TEXT NOT NULL REFERENCES items (id),
          project_id TEXT NOT NULL REFERENCES projects (id),
          file_name TEXT NOT NULL,
          relative_path TEXT NOT NULL,
          size INTEGER NOT NULL,
          sha256 TEXT NOT NULL,
          added_at TEXT NOT NULL,
          added_by TEXT NOT NULL
        );
        CREATE INDEX card_files_item ON card_files (item_id);
        CREATE INDEX card_files_project ON card_files (project_id);
        CREATE INDEX card_files_sha256 ON card_files (sha256);
      `);
    },
  },
  {
    id: 'cardfiles.0002_contents',
    description: 'Contenu d’origine de chaque pièce jointe cité dans la table des contenus (D-500)',
    up(db) {
      db.exec(citationTriggers('card_files', 'cardfile'));
    },
  },
];
