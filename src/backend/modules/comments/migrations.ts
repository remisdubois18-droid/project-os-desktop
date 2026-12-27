/** Schéma du module Commentaires. Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const commentsMigrations: Migration[] = [
  {
    id: 'comments.0001_init',
    description: 'Commentaires libres d’une carte',
    up(db) {
      db.exec(`
        -- Commentaire d'une carte. project_id est dénormalisé (portée de réplication projet). L'ordre du fil est celui de id.
        -- Un commentaire supprimé garde sa ligne (deleted_at, deleted_by) ; son texte est vidé.
        CREATE TABLE card_comments (
          id TEXT PRIMARY KEY,
          item_id TEXT NOT NULL REFERENCES items (id),
          project_id TEXT NOT NULL REFERENCES projects (id),
          author_id TEXT NOT NULL,
          text TEXT NOT NULL,
          edited_at TEXT,
          deleted_at TEXT,
          deleted_by TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE INDEX card_comments_item ON card_comments (item_id, id);
        CREATE INDEX card_comments_project ON card_comments (project_id);
      `);
    },
  },
  {
    id: 'comments.0002_place',
    description: 'Commentaire posé à un endroit d’un PDF ou d’une image (D-726)',
    up(db) {
      db.exec(`
        -- Endroit commenté, écrit une fois à la création : version du document, page (1 pour une image), position en dix-millièmes de la
        -- largeur et de la hauteur. Les quatre valeurs sont remplies, ou toutes NULL pour un commentaire sur l'élément entier. version_id n'est pas une clé étrangère : la
        -- version peut arriver après le commentaire.
        ALTER TABLE card_comments ADD COLUMN version_id TEXT;
        ALTER TABLE card_comments ADD COLUMN place_page INTEGER CHECK (place_page IS NULL OR (typeof(place_page) = 'integer' AND place_page BETWEEN 1 AND 100000));
        ALTER TABLE card_comments ADD COLUMN place_x INTEGER CHECK (place_x IS NULL OR (typeof(place_x) = 'integer' AND place_x BETWEEN 0 AND 10000));
        ALTER TABLE card_comments ADD COLUMN place_y INTEGER CHECK (place_y IS NULL OR (typeof(place_y) = 'integer' AND place_y BETWEEN 0 AND 10000))
          CHECK ((version_id IS NULL) = (place_page IS NULL) AND (place_page IS NULL) = (place_x IS NULL) AND (place_x IS NULL) = (place_y IS NULL));
      `);
    },
  },
];
