/** Schéma du module Analyses (BAO-22). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const analysesMigrations: Migration[] = [
  {
    id: 'analyses.0001_init',
    description: 'Analyses d’un projet : SWOT, matrice de décision, Pareto, Ishikawa, dossier d’opportunité (contenu JSON par sorte)',
    up(db) {
      db.exec(`
        -- Analyse rangée dans un projet (portée projet, répliquée). Les cinq sortes entrent dans le CHECK dès la première
        -- migration ; une sorte dont le schéma n'est pas livré est refusée par le service. Jamais de suppression : archivage.
        CREATE TABLE analyses (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          kind TEXT NOT NULL CHECK (kind IN ('swot', 'decision_matrix', 'pareto', 'ishikawa', 'opportunity')),
          title TEXT NOT NULL,
          data TEXT NOT NULL,
          rev INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          archived_at TEXT,
          archived_by TEXT
        );
        CREATE INDEX analyses_project ON analyses (project_id, archived_at);
      `);
    },
  },
];
