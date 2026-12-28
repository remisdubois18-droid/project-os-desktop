/** Schéma du module « runsheets » (D-789). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const runsheetsMigrations: Migration[] = [
  {
    id: 'runsheets.0001_init',
    description: 'Déroulés heure par heure : opérations, étapes, points de décision, retour en arrière, heures réelles',
    up(db) {
      db.exec(`
        -- Un déroulé. start_at : début prévu (instant). L'état ne s'écrit pas : il se lit de started_at, back_at, ended_at
        -- et des points de décision. back_at : retour décidé hors d'un point de décision.
        -- item_id : élément cité, sans clé étrangère ; vidé si l'élément est effacé.
        CREATE TABLE runsheets (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          item_id TEXT,
          title TEXT NOT NULL,
          notes TEXT NOT NULL,
          start_at TEXT NOT NULL,
          started_at TEXT,
          back_at TEXT,
          ended_at TEXT,
          rev INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE INDEX runsheets_project ON runsheets (project_id, start_at);
        -- Une étape. offset_min : minutes depuis start_at (main) ou depuis la décision de revenir (back). Un point de décision (gate) garde son choix.
        CREATE TABLE runsheet_steps (
          id TEXT PRIMARY KEY,
          runsheet_id TEXT NOT NULL REFERENCES runsheets (id),
          project_id TEXT NOT NULL REFERENCES projects (id),
          track TEXT NOT NULL CHECK (track IN ('main', 'back')),
          kind TEXT NOT NULL CHECK (kind IN ('step', 'gate')),
          title TEXT NOT NULL,
          details TEXT NOT NULL,
          assignee TEXT,
          offset_min INTEGER NOT NULL,
          duration_min INTEGER NOT NULL,
          started_at TEXT,
          ended_at TEXT,
          skipped INTEGER NOT NULL DEFAULT 0,
          decision TEXT CHECK (decision IN ('continue', 'back')),
          decided_by TEXT,
          note TEXT NOT NULL,
          rev INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE INDEX runsheet_steps_sheet ON runsheet_steps (runsheet_id, track, offset_min);
        CREATE INDEX runsheet_steps_project ON runsheet_steps (project_id);
      `);
    },
  },
];
