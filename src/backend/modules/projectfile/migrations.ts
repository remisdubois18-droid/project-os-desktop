/** Schéma du relais d'un projet (F3). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const projectfileMigrations: Migration[] = [
  {
    id: 'projectfile.0001_project_relays',
    description: 'Relais d’un projet entre postes (F3) : table propre au poste, un seul relais ouvert par projet, jamais répliquée ni reprise dans le fichier du projet',
    up(db) {
      db.exec(`
        -- Table PROPRE AU POSTE (stationTables) : ce poste a donné, ou tient, ce projet. Pas de clé étrangère : un projet ne se
        -- supprime jamais définitivement (A5) et la table ne voyage ni dans le fichier ni par la synchronisation d'équipe.
        CREATE TABLE project_relays (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL,
          role TEXT NOT NULL CHECK (role IN ('gave', 'holds')),
          kind TEXT NOT NULL CHECK (kind IN ('lend', 'transfer', 'takeover')),
          state TEXT NOT NULL CHECK (state IN ('open', 'closed')),
          closed_reason TEXT CHECK (closed_reason IS NULL OR closed_reason IN ('returned', 'handed_back', 'reclaimed', 'superseded', 'handed_on')),
          offer_id TEXT NOT NULL,
          counterpart_id TEXT,
          counterpart_name TEXT,
          until_date TEXT CHECK (until_date IS NULL OR until_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
          opened_at TEXT NOT NULL,
          closed_at TEXT,
          -- Dernier état commun : le projet tel que le fichier écrit pour ce relais le contient.
          state_head_event_id TEXT,
          state_events INTEGER,
          state_rows_sha256 TEXT,
          file_name TEXT,
          file_body_sha256 TEXT,
          motive TEXT,
          CHECK ((state = 'closed') = (closed_reason IS NOT NULL)),
          CHECK ((state = 'closed') = (closed_at IS NOT NULL))
        );
        -- Un seul relais ouvert par projet et par poste.
        CREATE UNIQUE INDEX project_relays_one_open ON project_relays (project_id) WHERE state = 'open';
        CREATE INDEX project_relays_project ON project_relays (project_id, opened_at);
        CREATE INDEX project_relays_offer ON project_relays (offer_id);
      `);
    },
  },
];
