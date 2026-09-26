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
];
