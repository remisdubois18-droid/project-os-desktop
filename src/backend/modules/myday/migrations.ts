/** Schéma du module « myday » (D-562, D-563). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const mydayMigrations: Migration[] = [
  {
    id: 'myday.0001_init',
    description: 'Ma journée : plan du jour, tâches personnelles et minuteur, propres au poste',
    up(db) {
      db.exec(`
        -- Tâche personnelle, sans projet. Donnée de la personne : propre au poste, jamais au Journal.
        CREATE TABLE myday_tasks (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          due_on TEXT,
          high INTEGER NOT NULL DEFAULT 0 CHECK (high IN (0, 1)),
          done_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        -- Une ligne par élément ou tâche personnelle : un seul jour à la fois. day vide : seule la durée prévue est connue.
        -- Aucune clé étrangère : ref_id désigne un élément ou une tâche personnelle selon kind.
        CREATE TABLE myday_plan (
          kind TEXT NOT NULL CHECK (kind IN ('item', 'own')),
          ref_id TEXT NOT NULL,
          day TEXT,
          position INTEGER NOT NULL,
          minutes INTEGER CHECK (minutes IS NULL OR minutes > 0),
          PRIMARY KEY (kind, ref_id)
        );
        -- Minuteur : un seul à la fois. L'heure de départ suffit, il continue application fermée.
        CREATE TABLE myday_timer (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          item_id TEXT NOT NULL,
          started_at TEXT NOT NULL
        );
      `);
    },
  },
];
