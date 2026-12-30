/** Schéma du module « whatif » (D-1050). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const whatifMigrations: Migration[] = [
  {
    id: 'whatif.0001_etudes',
    description: 'Études du planning (D-1050, D-1051) : variantes, et réglages de la chance de tenir la date ; aucune ne change le projet',
    up(db) {
      db.exec(`
        -- content : JSON selon kind ('variant', 'chance'), formes de src/core/whatif/model.ts ; dates, liens et identifiants d'éléments seulement.
        CREATE TABLE plan_studies (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          kind TEXT NOT NULL,
          name TEXT NOT NULL,
          content TEXT NOT NULL,
          rev INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE INDEX plan_studies_project ON plan_studies (project_id, created_at);
      `);
    },
  },
];
