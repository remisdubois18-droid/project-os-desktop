/** Schéma du module Modèles de tableau (T9b). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const boardModelsMigrations: Migration[] = [
  {
    id: 'boardmodels.0001_board_models',
    description: 'Modèles de tableau du poste et du compte (propres au poste, jamais répliqués ni dans le fichier d’un projet)',
    up(db) {
      db.exec(`
        -- Propre au poste : un modèle sert à CRÉER un projet, il n'est la donnée d'aucun projet. Aucun identifiant de projet, de colonne,
        -- de carte ou d'étiquette dans \`data\` (noms et valeurs seulement). Archivé (archived_at), jamais supprimé.
        CREATE TABLE board_models (
          id TEXT PRIMARY KEY,
          account_key TEXT NOT NULL,
          name TEXT NOT NULL,
          data TEXT NOT NULL,
          created_at TEXT NOT NULL,
          archived_at TEXT
        );
        CREATE INDEX board_models_account ON board_models (account_key, created_at);
      `);
    },
  },
];
