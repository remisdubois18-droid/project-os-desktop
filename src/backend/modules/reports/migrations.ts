/** Schéma du module Points d'avancement (BAO-7). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const reportsMigrations: Migration[] = [
  {
    id: 'reports.0001_init',
    description: 'Points d’avancement : jour, météo choisie par une personne, commentaire, cliché du projet, référence et totaux du budget lus à la création',
    up(db) {
      db.exec(`
        -- Point d'avancement d'un projet (BAO-7, D-259). Répliquée, portée projet (colonne project_id).
        -- snapshot : JSON du cliché (identifiant, référence, titre, type, catégorie d'état, échéance ; aucun champ, aucun nom).
        -- budget : JSON des totaux prévu, engagé, réalisé lus à la création, ou NULL.
        CREATE TABLE progress_reports (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          report_date TEXT NOT NULL,
          weather TEXT NOT NULL CHECK (weather IN ('good', 'watch', 'bad')),
          weather_note TEXT NOT NULL DEFAULT '',
          snapshot TEXT NOT NULL,
          baseline_id TEXT,
          budget TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          rev INTEGER NOT NULL DEFAULT 1
        );
        CREATE INDEX progress_reports_project ON progress_reports (project_id, report_date, created_at);
      `);
    },
  },
];
