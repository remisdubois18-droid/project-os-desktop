/** Schéma du module Connecteurs (UC-39). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const connectorsMigrations: Migration[] = [
  {
    id: 'connectors.0001_init',
    description: 'Connecteurs : connexions par fichier, dernier état synchronisé, trace de chaque synchronisation',
    up(db) {
      db.exec(`
        CREATE TABLE connector_connections (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects(id),
          kind TEXT NOT NULL CHECK (kind IN ('spreadsheet', 'calendar')),
          label TEXT NOT NULL,
          file_path TEXT NOT NULL,
          -- JSON : correspondances et maître par champ (tableur) ou événements exportés (agenda)
          config TEXT NOT NULL,
          rev INTEGER NOT NULL,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          archived_at TEXT,
          archived_by TEXT,
          archive_reason TEXT
        );
        CREATE INDEX connector_connections_project ON connector_connections (project_id);
        -- Dernier état synchronisé (base de la comparaison à trois points) : un objet relié à une ligne du fichier,
        -- ou un événement exporté (clé : identifiant de l'objet ou UID de l'événement).
        CREATE TABLE connector_links (
          connection_id TEXT NOT NULL REFERENCES connector_connections(id),
          entry_key TEXT NOT NULL,
          item_id TEXT,
          row_key TEXT,
          base TEXT NOT NULL,
          sync_id TEXT NOT NULL,
          PRIMARY KEY (connection_id, entry_key)
        );
        CREATE TABLE connector_syncs (
          id TEXT PRIMARY KEY,
          connection_id TEXT NOT NULL REFERENCES connector_connections(id),
          project_id TEXT NOT NULL,
          at TEXT NOT NULL,
          by_name TEXT NOT NULL,
          outcome TEXT NOT NULL CHECK (outcome IN ('applied', 'failed')),
          error TEXT,
          file_name TEXT NOT NULL,
          file_before TEXT,
          file_after TEXT,
          previous_copy TEXT,
          counts TEXT NOT NULL,
          pending_conflicts INTEGER NOT NULL DEFAULT 0,
          -- JSON : lignes analysées et appliquées (changements, conflits et choix, erreurs), avertissements
          details TEXT NOT NULL,
          decision_confirmation TEXT
        );
        CREATE INDEX connector_syncs_connection ON connector_syncs (connection_id, at);
        -- La trace d'une synchronisation est un constat : elle ne se modifie ni ne se supprime.
        CREATE TRIGGER connector_syncs_no_update BEFORE UPDATE ON connector_syncs BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: la trace d’une synchronisation ne se modifie pas');
        END;
        CREATE TRIGGER connector_syncs_no_delete BEFORE DELETE ON connector_syncs BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: la trace d’une synchronisation ne se supprime pas');
        END;
      `);
    },
  },
  {
    id: 'connectors.0002_transport_politique',
    description: 'Connecteurs : transport réseau (WebDAV), politique d’écriture de la connexion, mode d’application de chaque synchronisation',
    up(db) {
      db.exec(`
        -- 'file' (fichier local, défaut) ou 'webdav' ; pour 'webdav', file_path garde l'adresse du fichier distant.
        ALTER TABLE connector_connections ADD COLUMN transport TEXT NOT NULL DEFAULT 'file' CHECK (transport IN ('file', 'webdav'));
        -- JSON : serveur (adresse, authentification, identifiant ; jamais de secret), NULL pour un fichier local.
        ALTER TABLE connector_connections ADD COLUMN remote TEXT;
        -- JSON : politique d'écriture (RC-01, RC-04) avec son auteur et le périmètre accordé ; NULL = confirmation.
        ALTER TABLE connector_connections ADD COLUMN policy TEXT;
        -- 'confirmed' (confirmation humaine) ou 'policy' (application par la politique) ; JSON de la politique appliquée.
        ALTER TABLE connector_syncs ADD COLUMN mode TEXT NOT NULL DEFAULT 'confirmed' CHECK (mode IN ('confirmed', 'policy'));
        ALTER TABLE connector_syncs ADD COLUMN policy TEXT;
      `);
    },
  },
];
