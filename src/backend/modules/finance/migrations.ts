/** Schéma du module Finance. Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const financeMigrations: Migration[] = [
  {
    id: 'finance.0001_capacities',
    description: 'Finance : capacité par période des ressources d’un projet (ressource = valeur d’un champ personne)',
    up(db) {
      db.exec(`
        CREATE TABLE finance_capacities (
          project_id TEXT NOT NULL REFERENCES projects (id),
          resource TEXT NOT NULL,
          capacity REAL NOT NULL CHECK (capacity >= 0),
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          PRIMARY KEY (project_id, resource)
        );
      `);
    },
  },
];
