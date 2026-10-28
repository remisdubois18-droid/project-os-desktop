/** Schéma du module Étiquettes (D2a). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const labelsMigrations: Migration[] = [
  {
    id: 'labels.0001_init',
    description: 'Étiquettes d’un projet et leur pose sur les cartes du tableau Kanban',
    up(db) {
      db.exec(`
        -- Étiquette d'un projet : nom et clé de couleur (palette fixe). Aucun doublon de nom n'est imposé par la base (deux
        -- postes qui créent « Urgent » en même temps donnent deux lignes : la règle est vérifiée à l'origine seulement).
        CREATE TABLE labels (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          name TEXT NOT NULL,
          color TEXT NOT NULL,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE INDEX labels_project ON labels (project_id);

        -- Pose d'une étiquette sur une carte : un ensemble de couples, jamais un compteur. Ni clé étrangère vers la carte ni
        -- vers l'étiquette : un rejeu applique ce qu'il reçoit (le retrait d'une étiquette supprime ses poses).
        CREATE TABLE label_assignments (
          item_id TEXT NOT NULL,
          label_id TEXT NOT NULL,
          project_id TEXT NOT NULL REFERENCES projects (id),
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          PRIMARY KEY (item_id, label_id)
        );
        CREATE INDEX label_assignments_label ON label_assignments (label_id);
        CREATE INDEX label_assignments_project ON label_assignments (project_id);
      `);
    },
  },
];
