/** Schéma du module Colonnes du tableau (D1B). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const boardsMigrations: Migration[] = [
  {
    id: 'boards.0001_init',
    description: 'Colonnes du tableau Kanban : colonnes libres, rangement des cartes, réglage d’affichage des étapes de la méthode',
    up(db) {
      db.exec(`
        -- Colonne libre d'un tableau dont les cartes n'ont pas d'étapes. Rang : clé fractionnaire (comparée octet à octet).
        CREATE TABLE board_columns (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          view_key TEXT NOT NULL,
          label TEXT NOT NULL,
          rank TEXT NOT NULL,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE INDEX board_columns_board ON board_columns (project_id, view_key);

        -- Colonne d'une carte d'un tableau libre. Absence de ligne : première colonne. Ni clé étrangère vers la carte ni vers la
        -- colonne : un rejeu applique la liste reçue même si la colonne a disparu entre-temps (le retrait nettoie les orphelines).
        CREATE TABLE board_placements (
          item_id TEXT NOT NULL,
          view_key TEXT NOT NULL,
          project_id TEXT NOT NULL REFERENCES projects (id),
          column_id TEXT NOT NULL,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          PRIMARY KEY (item_id, view_key)
        );
        CREATE INDEX board_placements_board ON board_placements (project_id, view_key, column_id);

        -- Réglage d'affichage d'une étape de la méthode, pour ce projet : nul = valeur de la méthode.
        CREATE TABLE board_display (
          project_id TEXT NOT NULL REFERENCES projects (id),
          view_key TEXT NOT NULL,
          state_key TEXT NOT NULL,
          label TEXT,
          hidden INTEGER NOT NULL DEFAULT 0 CHECK (hidden IN (0, 1)),
          rank TEXT,
          merged_into TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          PRIMARY KEY (project_id, view_key, state_key)
        );
      `);
    },
  },
  {
    id: 'boards.0002_board_limits',
    description: 'Limite de cartes d’une colonne du tableau Kanban (D2a) : un réglage du projet, signalé et jamais bloquant',
    up(db) {
      db.exec(`
        -- Limite de cartes d'une colonne : l'absence de ligne veut dire « aucune limite ». column_key est l'identité stable de la
        -- colonne (D1B) : la clé de l'étape de la méthode (la colonne qui accueille quand des étapes sont regroupées) ou
        -- l'identifiant de la colonne libre. Ni clé étrangère vers la colonne ni vers l'étape : un rejeu applique ce qu'il reçoit
        -- (le retrait d'une colonne libre supprime sa limite).
        CREATE TABLE board_limits (
          project_id TEXT NOT NULL REFERENCES projects (id),
          view_key TEXT NOT NULL,
          column_key TEXT NOT NULL,
          max_cards INTEGER NOT NULL CHECK (max_cards BETWEEN 1 AND 999),
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          PRIMARY KEY (project_id, view_key, column_key)
        );
      `);
    },
  },
  {
    id: 'boards.0003_board_done',
    description: 'Case « Terminé » d’une carte du tableau Kanban (D3) : un simple repère du tableau, sans effet sur le projet',
    up(db) {
      db.exec(`
        -- Une ligne = une carte cochée « Terminé » ; décocher supprime la ligne. Repère du tableau (D-66) : rien du projet ne la
        -- lit. La date de la carte est created_at, la personne created_by. Clé = la carte (existante : aucun identifiant créé).
        -- Ni clé étrangère vers la carte (un rejeu applique ce qu'il reçoit ; la lecture joint items et écarte une ligne forgée).
        CREATE TABLE board_done (
          item_id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL
        );
        CREATE INDEX board_done_project ON board_done (project_id);
      `);
    },
  },
];
