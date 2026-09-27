/** Schéma du module Extensions (UC-38). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const extensionsMigrations: Migration[] = [
  {
    id: 'extensions.0001_registry',
    description: 'Extensions : extensions installées, versions installées (manifeste, empreinte) et contributions avec leur origine',
    up(db) {
      db.exec(`
        CREATE TABLE extensions (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          description TEXT NOT NULL,
          publisher TEXT,
          license TEXT,
          current_version TEXT NOT NULL,
          state TEXT NOT NULL CHECK (state IN ('active', 'disabled', 'uninstalled')),
          state_reason TEXT,
          installed_at TEXT NOT NULL,
          installed_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE TABLE extension_versions (
          extension_id TEXT NOT NULL REFERENCES extensions(id),
          version TEXT NOT NULL,
          manifest TEXT NOT NULL,
          sha256 TEXT NOT NULL,
          stored_path TEXT,
          complete INTEGER NOT NULL DEFAULT 0,
          installed_at TEXT NOT NULL,
          installed_by TEXT NOT NULL,
          PRIMARY KEY (extension_id, version)
        );
        CREATE TABLE extension_contributions (
          extension_id TEXT NOT NULL,
          version TEXT NOT NULL,
          contribution_id TEXT NOT NULL,
          kind TEXT NOT NULL CHECK (kind IN ('method', 'template')),
          name TEXT NOT NULL,
          sha256 TEXT NOT NULL,
          -- 'added' : apportée par l'extension ; 'identical' : déjà présente à l'identique avant l'installation.
          outcome TEXT NOT NULL CHECK (outcome IN ('added', 'identical')),
          method_key TEXT,
          method_version TEXT,
          template_id TEXT,
          -- Mise hors service par la désactivation de l'extension (remise en service à la réactivation).
          disabled_by_extension INTEGER NOT NULL DEFAULT 0,
          installed_at TEXT NOT NULL,
          PRIMARY KEY (extension_id, version, contribution_id),
          FOREIGN KEY (extension_id, version) REFERENCES extension_versions(extension_id, version)
        );
        CREATE INDEX extension_contributions_method ON extension_contributions (method_key, method_version);
        CREATE INDEX extension_contributions_template ON extension_contributions (template_id);
        -- Aucune suppression : une extension désinstallée reste connue, ses contributions gardent leur origine.
        CREATE TRIGGER extensions_no_delete BEFORE DELETE ON extensions BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: une extension ne se supprime pas (désinstallation = changement d’état)');
        END;
        CREATE TRIGGER extension_versions_no_delete BEFORE DELETE ON extension_versions BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: une version installée ne se supprime pas');
        END;
        CREATE TRIGGER extension_contributions_no_delete BEFORE DELETE ON extension_contributions BEGIN
          SELECT RAISE(ABORT, 'IMMUTABLE: une contribution installée ne se supprime pas');
        END;
      `);
    },
  },
];
