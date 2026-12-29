/** Schéma du module Documents. Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';
import { DOCUMENT_USES } from '../../workspace/document-contents';
import { citationTriggers } from '../../workspace/stored-contents';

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
    id: 'documents.0004_replication',
    description: 'Documents : projet des versions (fichiers gérés de l’équipe) et base de la copie de travail (table propre au poste)',
    up(db) {
      // `document_versions` est immuable (déclencheur sur tout UPDATE) : le déclencheur est levé pour remplir la colonne, puis
      // recréé identique dans la même migration (C7). Le projet d'une version est celui de son document (`items`).
      db.exec(`
        ALTER TABLE document_versions ADD COLUMN project_id TEXT REFERENCES projects (id);
        DROP TRIGGER document_versions_no_update;
        UPDATE document_versions SET project_id = (SELECT i.project_id FROM items i WHERE i.id = document_versions.document_id);
        CREATE TRIGGER document_versions_no_update BEFORE UPDATE ON document_versions
        BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: version de document'); END;
        CREATE INDEX document_versions_project ON document_versions (project_id);

        -- Propre au poste (jamais envoyée ni reçue) : de quelle version vient la copie de travail de ce poste.
        CREATE TABLE document_working_copies (
          document_id TEXT PRIMARY KEY,
          base_version_id TEXT NOT NULL,
          base_sha256 TEXT NOT NULL,
          base_size INTEGER NOT NULL
        );
      `);
    },
  },
  {
    id: 'documents.0005_modele_document_attendu',
    description: 'Documents : lien d’un modèle à un document attendu d’une méthode (SM-19, ARB-R-16) ; le lien n’entre jamais dans la définition',
    up(db) {
      // Table neuve, à sens unique : aucune ligne existante n'est lue ni réécrite. Un document attendu a au plus un modèle (clé
      // primaire) ; un modèle peut servir plusieurs documents. Ni suppression ni copie d'un modèle : le lien seul se pose et se retire.
      db.exec(`
        CREATE TABLE document_template_links (
          method_key TEXT NOT NULL,
          deliverable_id TEXT NOT NULL,
          template_id TEXT NOT NULL REFERENCES document_templates (id),
          linked_at TEXT NOT NULL,
          linked_by TEXT NOT NULL,
          PRIMARY KEY (method_key, deliverable_id)
        );
        CREATE INDEX document_template_links_template ON document_template_links (template_id);
      `);
    },
  },
  {
    id: 'documents.0006_marque_origine',
    description: 'Documents : marque « venu d’Internet » d’un document reçu, propre au poste (audit du 16/12/2026, SEC-N17, D-377)',
    up(db) {
      // Table neuve, propre au poste (jamais envoyée ni reçue), sans clé étrangère comme `document_working_copies` : la plus
      // grande zone de Windows relevée sur les fichiers importés ici (0 : aucune marque). Un document sans ligne est jugé à
      // l'ouverture (reçu d'ailleurs ou antérieur : marqué s'il a une version qui n'a pas été produite par Project OS).
      db.exec(`
        CREATE TABLE document_origin_marks (
          document_id TEXT PRIMARY KEY,
          zone_id INTEGER NOT NULL CHECK (zone_id BETWEEN 0 AND 4),
          recorded_at TEXT NOT NULL
        );
      `);
    },
  },
  {
    id: 'documents.0007_marque_origine_modeles',
    description: 'Documents : marque « venu d’Internet » d’une version de modèle reçue, propre au poste (audit du 21/12/2026, ATQ-02)',
    up(db) {
      // Table neuve, propre au poste (jamais envoyée ni reçue), sur le modèle de `document_origin_marks` : la plus grande zone de
      // Windows relevée sur le fichier d'une version de modèle importée ici (0 : aucune marque). Un document généré depuis cette
      // version reçoit au moins cette zone. Une version sans ligne (antérieure à cette règle) est jugée à la génération.
      db.exec(`
        CREATE TABLE template_origin_marks (
          template_version_id TEXT PRIMARY KEY,
          zone_id INTEGER NOT NULL CHECK (zone_id BETWEEN 0 AND 4),
          recorded_at TEXT NOT NULL
        );
      `);
    },
  },
  {
    id: 'documents.0008_contents',
    description: 'Documents : contenus cités par les versions, les modèles et les fichiers d’origine (D-500)',
    up(db) {
      const uses = DOCUMENT_USES;
      db.exec(citationTriggers('document_versions', uses.version));
      db.exec(citationTriggers('document_template_versions', uses.template));
      // L'empreinte d'un fichier d'origine n'est que dans l'événement de son import : c'est lui qui le cite, tant que la version existe.
      const cited = (row: string) => `json_extract(${row}data, '$.original.sha256'), '${uses.original}', json_extract(${row}data, '$.original.versionId'), json_extract(${row}data, '$.original.size')`;
      const isImport = (row: string) => `${row}action IN ('documents.imported', 'documents.version_imported') AND json_type(${row}data, '$.original.sha256') = 'text' AND json_type(${row}data, '$.original.versionId') = 'text' AND json_type(${row}data, '$.original.size') = 'integer'`;
      db.exec(`
        CREATE TRIGGER events_document_original_added AFTER INSERT ON events WHEN ${isImport('NEW.')} BEGIN
          INSERT OR REPLACE INTO stored_contents (sha256, use, owner_id, size) VALUES (${cited('NEW.')});
        END;
        -- Version remise avec sa suite (reprise d'un projet, D-485) : l'événement de son import, lui, n'a pas quitté le Journal.
        CREATE TRIGGER document_versions_original_added AFTER INSERT ON document_versions BEGIN
          INSERT OR REPLACE INTO stored_contents (sha256, use, owner_id, size)
            SELECT ${cited('')} FROM events WHERE entity_id = NEW.document_id AND ${isImport('')} AND json_extract(data, '$.original.versionId') = NEW.id;
        END;
        CREATE TRIGGER document_versions_original_removed AFTER DELETE ON document_versions BEGIN
          DELETE FROM stored_contents WHERE use = '${uses.original}' AND owner_id = OLD.id;
        END;
        INSERT OR REPLACE INTO stored_contents (sha256, use, owner_id, size)
          SELECT ${cited('')} FROM events WHERE ${isImport('')} AND json_extract(data, '$.original.versionId') IN (SELECT id FROM document_versions);
      `);
    },
  },
  {
    id: 'documents.0009_dossiers',
    description: 'Documents : classement en dossiers et place de chaque document (D-591)',
    up(db) {
      // Pas de nom unique imposé par la base : deux postes peuvent créer le même dossier en même temps, le service refuse le doublon.
      db.exec(`
        CREATE TABLE document_folders (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          parent_id TEXT REFERENCES document_folders (id),
          name TEXT NOT NULL,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE INDEX document_folders_project ON document_folders (project_id);
        CREATE INDEX document_folders_parent ON document_folders (parent_id);
        CREATE TABLE document_shelves (
          document_id TEXT PRIMARY KEY REFERENCES items (id),
          project_id TEXT NOT NULL REFERENCES projects (id),
          folder_id TEXT NOT NULL REFERENCES document_folders (id),
          placed_at TEXT NOT NULL,
          placed_by TEXT NOT NULL
        );
        CREATE INDEX document_shelves_folder ON document_shelves (folder_id);
        CREATE INDEX document_shelves_project ON document_shelves (project_id);
      `);
    },
  },
  {
    id: 'documents.0010_depart',
    description: 'Documents : version dont chaque version part, pour montrer celles faites en même temps (D-538)',
    up(db) {
      // Sans clé étrangère, et sous un nom qui ne promet pas une ligne présente : la version de départ peut être effacée depuis, ou arriver après celle qui la cite.
      db.exec('ALTER TABLE document_versions ADD COLUMN made_from TEXT');
    },
  },
  {
    id: 'documents.0011_ouvertures',
    description: 'Documents ouverts depuis ce poste, dans un dossier de projet tenu à plusieurs (D-538)',
    up(db) {
      // Propre au poste, sans clé étrangère comme `document_working_copies`. seen : empreinte du fichier à son ouverture. locked : un logiciel a posé son
      // fichier de verrou depuis ; quand il n'y est plus, le document est refermé.
      db.exec(`
        CREATE TABLE document_openings (
          document_id TEXT PRIMARY KEY,
          opened_at TEXT NOT NULL,
          seen TEXT NOT NULL,
          locked INTEGER NOT NULL DEFAULT 0 CHECK (locked IN (0, 1))
        );
      `);
    },
  },
  {
    id: 'documents.0012_ouvertures_reconnues',
    description: 'Documents ouverts depuis ce poste : texte reconnu comme celui de la personne, pas encore enregistré (D-538)',
    up(db) {
      // written : empreinte de ce texte. Rouvrir le document ne le fait pas passer pour celui d'un collègue, ni l'inverse.
      db.exec('ALTER TABLE document_openings ADD COLUMN written TEXT');
    },
  },
  {
    id: 'documents.0013_modeles_de_schemas',
    description: 'Modèles de schémas de l’espace, communs à tous les projets (D-687)',
    up(db) {
      // content : le modèle du schéma, en JSON. team_id : équipe à qui il a été proposé ; vide, il reste chez son auteur (D-660).
      db.exec(`
        CREATE TABLE diagram_templates (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          kind TEXT NOT NULL,
          content TEXT NOT NULL,
          archived_at TEXT,
          team_id TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          rev INTEGER NOT NULL DEFAULT 1
        );
      `);
    },
  },
  {
    id: 'documents.0014_charte',
    description: 'Charte de l’espace : couleurs, polices, logo, en-tête et pied de page (D-690)',
    up(db) {
      // Une seule ligne, au même identifiant partout : en équipe, la charte est commune. logo : image PNG ou JPEG en base64. Retirer la
      // charte marque la ligne, sans la supprimer, comme les jours de travail.
      db.exec(`
        CREATE TABLE document_charter (
          id TEXT PRIMARY KEY,
          content TEXT NOT NULL,
          logo TEXT,
          removed_at TEXT,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          rev INTEGER NOT NULL DEFAULT 1
        );
      `);
    },
  },
  {
    id: 'documents.0015_pages_communes',
    description: 'Documents : montré dans tous les projets (D-1083)',
    up(db) {
      // Vide : le document ne se voit que dans son projet, comme avant.
      db.exec('ALTER TABLE document_details ADD COLUMN common_at TEXT');
    },
  },
];
