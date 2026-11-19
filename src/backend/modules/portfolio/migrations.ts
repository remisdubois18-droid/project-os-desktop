/** Schéma du module Portefeuille. Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const portfolioMigrations: Migration[] = [
  {
    id: 'portfolio.0001_capacities',
    description: 'Portefeuille : capacité partagée d’une ressource (valeur d’un champ personne), par unité de charge et par période',
    up(db) {
      db.exec(`
        CREATE TABLE portfolio_capacities (
          resource TEXT NOT NULL,
          unit TEXT NOT NULL,
          period TEXT NOT NULL CHECK (period IN ('week', 'month')),
          capacity REAL NOT NULL CHECK (capacity >= 0),
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          PRIMARY KEY (resource, unit, period)
        );
      `);
    },
  },
  {
    // Chantier BAO-17 (D-259) : priorités du portefeuille — critères communs à l'espace (aucun créé d'office, R-06) et
    // notes par projet et par critère. Le score n'est jamais stocké : il est recalculé à la lecture (aide, jamais une décision).
    id: 'portfolio.0002_priorites',
    description: 'Portefeuille : critères de priorité de l’espace et notes de chaque projet par critère',
    up(db) {
      db.exec(`
        CREATE TABLE portfolio_criteria (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          weight INTEGER NOT NULL CHECK (weight BETWEEN 1 AND 10),
          direction TEXT NOT NULL CHECK (direction IN ('higher_better', 'higher_worse')),
          position INTEGER NOT NULL,
          archived_at TEXT,
          archived_by TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE TABLE portfolio_scores (
          project_id TEXT NOT NULL REFERENCES projects (id),
          criterion_id TEXT NOT NULL REFERENCES portfolio_criteria (id),
          score INTEGER NOT NULL CHECK (score BETWEEN 1 AND 5),
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          PRIMARY KEY (project_id, criterion_id)
        );
        CREATE INDEX portfolio_criteria_position ON portfolio_criteria (position, id);
        CREATE INDEX portfolio_scores_criterion ON portfolio_scores (criterion_id);
      `);
    },
  },
];
