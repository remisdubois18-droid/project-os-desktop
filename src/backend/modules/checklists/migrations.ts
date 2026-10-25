/** Schéma du module Listes à cocher. Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const checklistsMigrations: Migration[] = [
  {
    id: 'checklists.0001_init',
    description: 'Listes à cocher : cases libres d’une action',
    up(db) {
      db.exec(`
        -- Case d'une action (élément de trait « action »). project_id est dénormalisé (portée de réplication projet).
        CREATE TABLE checklist_items (
          id TEXT PRIMARY KEY,
          item_id TEXT NOT NULL REFERENCES items (id),
          project_id TEXT NOT NULL REFERENCES projects (id),
          position INTEGER NOT NULL,
          text TEXT NOT NULL,
          done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1)),
          done_at TEXT,
          done_by TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE INDEX checklist_items_item ON checklist_items (item_id, position);
        CREATE INDEX checklist_items_project ON checklist_items (project_id);
      `);
    },
  },
];
