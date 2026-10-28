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
];
