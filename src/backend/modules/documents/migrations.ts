/** Schéma du module Documents. Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const documentsMigrations: Migration[] = [
  {
    id: 'documents.0001_init',
    description: 'Documents : modèles versionnés, correspondances, documents gérés et versions de fichier',
    up(db) {
      db.exec(`
        -- Modèle documentaire rattaché à une méthode et à un type de document (trait « document »).
        CREATE TABLE document_templates (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          method_key TEXT NOT NULL,
          type_key TEXT NOT NULL,
          format TEXT NOT NULL,
          archived_at TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE INDEX document_templates_method ON document_templates (method_key);

        -- Versions d'un modèle : fichier sous files/documents/modeles/, emplacements détectés, correspondances.
        -- Une version publiée est figée (déclencheurs) ; seul un brouillon est modifiable ou supprimable.
        CREATE TABLE document_template_versions (
          id TEXT PRIMARY KEY,
          template_id TEXT NOT NULL REFERENCES document_templates (id),
          version INTEGER NOT NULL,
          status TEXT NOT NULL CHECK (status IN ('draft', 'published')),
          file_name TEXT NOT NULL,
          relative_path TEXT NOT NULL UNIQUE,
          size INTEGER NOT NULL,
          sha256 TEXT NOT NULL,
          slots TEXT NOT NULL,
          problems TEXT NOT NULL,
          bindings TEXT NOT NULL,
          note TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          published_at TEXT,
          published_by TEXT,
          validated_method_version TEXT,
          UNIQUE (template_id, version)
        );
        CREATE TRIGGER document_template_versions_frozen BEFORE UPDATE ON document_template_versions
        WHEN OLD.status = 'published'
        BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: version de modèle publiée'); END;
        CREATE TRIGGER document_template_versions_no_delete BEFORE DELETE ON document_template_versions
        WHEN OLD.status = 'published'
        BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: version de modèle publiée'); END;

        -- Compléments d'un objet document : modèle d'origine, copie de travail, archivage.
        CREATE TABLE document_details (
          document_id TEXT PRIMARY KEY REFERENCES items (id),
          project_id TEXT NOT NULL REFERENCES projects (id),
          template_id TEXT REFERENCES document_templates (id),
          working_path TEXT NOT NULL,
          archived_at TEXT,
          archived_by TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL
        );
        CREATE INDEX document_details_project ON document_details (project_id);

        -- Versions d'un document : jamais remplacées ni supprimées (déclencheurs).
        CREATE TABLE document_versions (
          id TEXT PRIMARY KEY,
          document_id TEXT NOT NULL REFERENCES items (id),
          version INTEGER NOT NULL,
          source TEXT NOT NULL CHECK (source IN ('generated', 'external', 'imported')),
          file_name TEXT NOT NULL,
          relative_path TEXT NOT NULL UNIQUE,
          size INTEGER NOT NULL,
          sha256 TEXT NOT NULL,
          template_version_id TEXT REFERENCES document_template_versions (id),
          bindings TEXT,
          reference_values TEXT,
          report TEXT,
          content_text TEXT NOT NULL DEFAULT '',
          state_at_creation TEXT,
          note TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          UNIQUE (document_id, version)
        );
        CREATE TRIGGER document_versions_no_update BEFORE UPDATE ON document_versions
        BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: version de document'); END;
        CREATE TRIGGER document_versions_no_delete BEFORE DELETE ON document_versions
        BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: version de document'); END;
      `);
    },
  },
  {
    id: 'documents.0002_bibliotheque',
    description: 'Documents : association facultative des modèles (bibliothèque générique), origine, informations d’import',
    up(db) {
      // Association facultative : '' dans method_key / type_key signifie « non associé » (colonnes NOT NULL de la
      // migration 0001, conservées telles quelles : aucune donnée existante n'est convertie ni supprimée).
      db.exec(`
        ALTER TABLE document_templates ADD COLUMN origin TEXT NOT NULL DEFAULT 'imported' CHECK (origin IN ('imported', 'library', 'copy'));
        ALTER TABLE document_templates ADD COLUMN origin_ref TEXT;
        ALTER TABLE document_template_versions ADD COLUMN notices TEXT NOT NULL DEFAULT '[]';
      `);
    },
  },
  {
    id: 'documents.0003_portee',
    description: 'Documents : portée des modèles (privé ou bibliothèque générique de l’espace)',
    up(db) {
      // Migration distincte : 0002 est déjà livrée et ne doit jamais être modifiée. Les modèles existants restent privés.
      db.exec(`ALTER TABLE document_templates ADD COLUMN scope TEXT NOT NULL DEFAULT 'private' CHECK (scope IN ('private', 'library'));`);
    },
  },
  {
    id: 'documents.0004_marques_ouverture',
    description: 'Documents : marque d’ouverture pour modification, propre au poste (PC partagé, sd-FUITE-PC)',
    up(db) {
      // Table propre au poste (`replication.stationTables`) : jamais copiée vers le point ni par `sync.join`. Une ligne
      // par document : compte qui a ouvert la copie de travail par « Ouvrir pour modifier », version de base (identifiant,
      // jamais le numéro), ouverture de l'espace où la marque a été posée (tirée à chaque ouverture) et numéro d'historique
      // au moment de la pose (`choice_seq` : un changement de compte inscrit après la rend invalide ; aucune heure comparée).
      // `at` n'est qu'affiché. Aucune clé étrangère : la marque ne bloque ni la suppression ni le réalignement.
      db.exec(`
        CREATE TABLE document_edit_marks (
          document_id TEXT PRIMARY KEY,
          account_id TEXT NOT NULL,
          account_name TEXT NOT NULL,
          at TEXT NOT NULL,
          base_version_id TEXT NOT NULL,
          opening TEXT NOT NULL,
          choice_seq INTEGER NOT NULL
        );
      `);
    },
  },
];
