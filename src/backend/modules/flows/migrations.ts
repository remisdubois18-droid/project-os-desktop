/** Schéma du module « flows » (D-603). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const flowsMigrations: Migration[] = [
  {
    id: 'flows.0001_init',
    description: 'Automatismes d’un projet : réglages, exécutions et échéances déjà traitées',
    up(db) {
      db.exec(`
        -- Un automatisme : spec est une forme fermée (contracts/api/flows.ts), relue de façon tolérante. since : jour depuis lequel il compte
        -- les échéances ; remis au jour du réglage quand son déclencheur change. removed_at : supprimé, encore récupérable.
        CREATE TABLE flows (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          name TEXT NOT NULL,
          spec TEXT NOT NULL,
          enabled INTEGER NOT NULL,
          position INTEGER NOT NULL,
          since TEXT NOT NULL,
          rev INTEGER NOT NULL,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          removed_at TEXT
        );
        CREATE INDEX flows_project ON flows (project_id, position);
        -- Une exécution. flow : l'automatisme a pu être supprimé depuis ; flow_name reste lisible.
        CREATE TABLE flow_runs (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          flow TEXT NOT NULL,
          flow_name TEXT NOT NULL,
          item TEXT NOT NULL,
          status TEXT NOT NULL CHECK (status IN ('done', 'failed', 'capped')),
          detail TEXT NOT NULL,
          at TEXT NOT NULL
        );
        CREATE INDEX flow_runs_project ON flow_runs (project_id, at);
        CREATE INDEX flow_runs_item ON flow_runs (item);
        -- Échéance déjà traitée : une fois par automatisme, élément et échéance.
        CREATE TABLE flow_due (
          project_id TEXT NOT NULL REFERENCES projects (id),
          flow TEXT NOT NULL,
          item TEXT NOT NULL,
          due_on TEXT NOT NULL,
          PRIMARY KEY (flow, item, due_on)
        );
        CREATE INDEX flow_due_item ON flow_due (item);
      `);
    },
  },
  {
    id: 'flows.0002_device',
    description: 'Automatismes d’un projet partagé : l’ordinateur qui se charge des échéances',
    up(db) {
      // Vide : réglé hors d'une équipe ; l'ordinateur qui a partagé le projet s'en charge.
      db.exec('ALTER TABLE flows ADD COLUMN device TEXT');
    },
  },
  {
    id: 'flows.0003_times',
    description: 'Automatismes à heure fixe : moments déjà traités',
    up(db) {
      db.exec(`
        -- Un moment programmé déjà traité (at : AAAA-MM-JJTHH:MM, heure de l'ordinateur chargé), une fois par automatisme. status « items » :
        -- fait élément par élément, chaque exécution est dans flow_runs ; sinon une seule fois pour le projet, et son résultat est ici.
        CREATE TABLE flow_times (
          project_id TEXT NOT NULL REFERENCES projects (id),
          flow TEXT NOT NULL,
          at TEXT NOT NULL,
          flow_name TEXT NOT NULL,
          status TEXT NOT NULL CHECK (status IN ('done', 'failed', 'items')),
          detail TEXT NOT NULL,
          ran_at TEXT NOT NULL,
          PRIMARY KEY (flow, at)
        );
        CREATE INDEX flow_times_project ON flow_times (project_id, ran_at);
      `);
    },
  },
];
