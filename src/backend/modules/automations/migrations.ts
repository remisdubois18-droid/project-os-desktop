/** Schéma du module Automatisations (boutons du Kanban, T11a). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const automationsMigrations: Migration[] = [
  {
    id: 'automations.0001_buttons',
    description: 'Boutons de carte et de tableau du Kanban, interrupteur de pause du projet, exécutions',
    up(db) {
      db.exec(`
        -- Un bouton : liste fermée de gestes (texte JSON validé par le noyau, jamais exécuté comme du code). Mis de côté (archived_at), jamais supprimé.
        -- Les colonnes, modèles et étiquettes que les gestes désignent sont DANS le texte des gestes : aucune colonne *_id qui désignerait
        -- une ligne pouvant disparaître (le fichier du projet signé en ferait une référence à vérifier).
        CREATE TABLE automation_buttons (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          view_key TEXT NOT NULL,
          scope TEXT NOT NULL CHECK (scope IN ('card', 'board')),
          title TEXT NOT NULL,
          steps TEXT NOT NULL,
          paused INTEGER NOT NULL DEFAULT 0,
          archived_at TEXT,
          archived_by TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE INDEX automation_buttons_project ON automation_buttons (project_id, view_key);

        -- Interrupteur « Mettre en pause » du projet (une ligne par projet, créée au premier réglage).
        CREATE TABLE automation_settings (
          project_id TEXT PRIMARY KEY REFERENCES projects (id),
          paused INTEGER NOT NULL DEFAULT 0,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );

        -- Une exécution : ligne « réclamée » d'abord (started), bilan ensuite. Identifiant déterministe dérivé de la clé
        -- (source_kind, source_id, occurrence_on) : deux postes qui réclament la même clé convergent sur UNE ligne.
        -- occurrence_on vaut '' et non NULL (SQLite n'applique pas UNIQUE aux NULL). target_card : sans suffixe _id (la carte peut disparaître).
        CREATE TABLE automation_runs (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          source_kind TEXT NOT NULL CHECK (source_kind IN ('button', 'repeat', 'due')),
          source_id TEXT NOT NULL,
          target_card TEXT NOT NULL DEFAULT '',
          occurrence_on TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL CHECK (status IN ('started', 'done', 'partial', 'undone', 'partly_undone')),
          effects TEXT NOT NULL DEFAULT '',
          started_at TEXT NOT NULL,
          started_by TEXT NOT NULL,
          started_account TEXT NOT NULL,
          started_station TEXT NOT NULL,
          finished_at TEXT,
          undone_at TEXT,
          undone_by TEXT,
          UNIQUE (source_kind, source_id, occurrence_on)
        );
        CREATE INDEX automation_runs_project ON automation_runs (project_id, id);
      `);
    },
  },
];
