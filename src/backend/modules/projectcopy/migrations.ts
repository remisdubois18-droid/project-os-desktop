/** Schéma du module « projectcopy » (D-485). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';
import { markProjectsKeyDue } from '../../workspace/project-keys';
import { ASIDE_USE } from '../../workspace/aside-events';

export const projectcopyMigrations: Migration[] = [
  {
    id: 'projectcopy.0001_keys',
    description: 'Clé de chaque dossier de projet, telle que l’Espace de travail veut l’y voir, et signatures de ses propres postes',
    up(db) {
      db.exec(`
        -- Tables propres à l'Espace de travail, vides au départ. La clé qui ouvre les enveloppes est dans workspace_meta.
        CREATE TABLE project_copy_keys (
          -- Identifiant de la fiche du dossier : un projet qui change de dossier garde aussi la clé de l'ancien.
          folder_id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
          -- Contenu voulu du fichier de clé : la référence. Celui du dossier n'est jamais suivi. NULL : clé demandée, pas encore tirée (dossier
          -- absent, ou place déjà prise : voir refusal).
          key_file TEXT,
          -- Empreintes des contenus successifs voulus ici (liste JSON) : reconnaît un fichier que l'application a posé elle-même.
          known_sha256 TEXT NOT NULL CHECK (json_valid(known_sha256)),
          -- Empreinte du dernier contenu posé et relu dans le dossier ; NULL : encore rien.
          placed_sha256 TEXT,
          placed_at TEXT,
          -- Pourquoi le fichier trouvé dans le dossier n'a pas été remplacé ; NULL : pas de refus.
          refusal TEXT
        );
        CREATE INDEX idx_project_copy_keys_project ON project_copy_keys (project_id);

        -- Empreintes des clés avec lesquelles cet Espace de travail a signé ses copies : sur un ordinateur neuf, elles restent les siennes.
        CREATE TABLE project_copy_own_signatures (
          fingerprint TEXT PRIMARY KEY,
          added_at TEXT NOT NULL
        );
      `);
    },
  },
  {
    id: 'projectcopy.0002_copies',
    description: 'Copies chiffrées posées dans les dossiers de projet, et ce que le dernier passage y a trouvé',
    up(db) {
      db.exec(`
        -- Copies posées par cet Espace de travail : lui seul peut les retirer. La colonne ne s'appelle pas project_id : le nombre de ces
        -- lignes ne doit pas entrer dans la copie elle-même, qui changerait à chaque dépôt.
        CREATE TABLE project_copies (
          file_id TEXT PRIMARY KEY,
          folder_id TEXT NOT NULL,
          of_project TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
          file_name TEXT NOT NULL,
          -- placing : inscrite avant d'être écrite ; un arrêt au milieu ne laisse pas un fichier inconnu. placed : relue et déchiffrée.
          state TEXT NOT NULL CHECK (state IN ('placing', 'placed')),
          size INTEGER,
          sha256 TEXT,
          -- Empreinte du corps : le même contenu n'est pas déposé deux fois.
          body_sha256 TEXT,
          -- Dernier événement du projet dans la copie.
          head_event TEXT,
          made_at TEXT NOT NULL
        );
        CREATE INDEX idx_project_copies_project ON project_copies (of_project, folder_id);

        -- Dossiers où une clé ou une copie a été posée, celui d'aujourd'hui et les anciens : un projet effacé y est effacé aussi.
        CREATE TABLE project_copy_folders (
          folder_id TEXT PRIMARY KEY,
          of_project TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
          folder TEXT NOT NULL,
          real_folder TEXT NOT NULL,
          -- Empreinte de ce poste dans ce dossier : dit si la marque de passage est la nôtre.
          own_tag TEXT NOT NULL,
          -- Dernier événement du projet déjà dans le dossier ; NULL : rien encore.
          head_event TEXT,
          copy_at TEXT,
          -- Pourquoi la copie attend, et depuis quand ; NULL : elle n'attend pas.
          waiting TEXT,
          waiting_since TEXT,
          lost_at TEXT,
          -- Copies d'un autre état du projet (liste JSON), et celles que la personne ne veut plus voir signalées (liste JSON d'identifiants).
          others TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(others)),
          seen TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(seen)),
          holder TEXT CHECK (holder IS NULL OR json_valid(holder)),
          former_files INTEGER NOT NULL DEFAULT 0
        );
        CREATE INDEX idx_project_copy_folders_project ON project_copy_folders (of_project);
      `);
    },
  },
  {
    id: 'projectcopy.0003_take_over',
    description: 'Projet repris depuis son dossier : événements d’une suite gardée à part, et postes dont les copies reviennent à cet Espace de travail',
    up(db) {
      db.exec(`
        -- Deux suites d'un même projet : celle que la personne n'a pas choisie reste au Journal, et n'est plus dans le projet. Voir
        -- workspace/aside-events.ts.
        CREATE TABLE project_events_aside (
          event_id TEXT PRIMARY KEY,
          of_project TEXT NOT NULL,
          -- Empreinte de son contenu tel qu'une copie le porte, pour reconnaître le sien dans la copie gardée.
          content_sha256 TEXT NOT NULL,
          set_aside_at TEXT NOT NULL,
          -- Dossier où sa copie est gardée.
          folder_id TEXT,
          -- Quelque chose a été supprimé pour de bon depuis. 1 : les copies de cette suite doivent quitter le dossier, elle ne se reprend
          -- plus ; 2 : elles l'ont quitté. Une copie posée plus tard par un poste qui suit encore cette suite est la sienne : elle reste.
          dropped INTEGER NOT NULL DEFAULT 0 CHECK (dropped IN (0, 1, 2))
        );
        CREATE INDEX idx_project_events_aside_project ON project_events_aside (of_project);

        -- Dossiers dont la reprise a commencé et n'est pas finie : leur fiche porte peut-être déjà le nom de cet Espace de travail.
        CREATE TABLE project_takes_begun (
          folder_id TEXT PRIMARY KEY,
          begun_at TEXT NOT NULL
        );

        -- Lignes de cette suite qu'aucune copie ne porte (JSON) : remises en place si elle revient.
        CREATE TABLE project_rows_aside (
          of_project TEXT NOT NULL,
          table_name TEXT NOT NULL,
          row TEXT NOT NULL CHECK (json_valid(row)),
          set_aside_at TEXT NOT NULL
        );
        CREATE INDEX idx_project_rows_aside_project ON project_rows_aside (of_project);

        -- Fichiers de cette suite restés dans l'Espace de travail : ils ne sont ni sans propriétaire, ni absents des sauvegardes.
        CREATE TABLE project_files_aside (
          path TEXT PRIMARY KEY,
          of_project TEXT NOT NULL,
          sha256 TEXT NOT NULL,
          -- Place qu'une version de document a laissée à celle de l'autre suite ; vide : le fichier n'a pas bougé.
          origin TEXT,
          set_aside_at TEXT NOT NULL
        );
        CREATE INDEX idx_project_files_aside_project ON project_files_aside (of_project);

        -- Empreintes des postes dont les copies étaient là quand le dossier a été repris (liste JSON) : une fois relues, elles se retirent
        -- comme les nôtres, sinon rien ne les enlèverait après un effacement définitif.
        ALTER TABLE project_copy_folders ADD COLUMN inherited TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(inherited));
      `);
    },
  },
  {
    id: 'projectcopy.0004_aside_contents',
    description: 'Projet repris depuis son dossier : contenus cités par les fichiers d’une suite gardée à part (D-500)',
    up(db) {
      // La taille n'est pas notée avec le fichier : celle d'une autre citation du même contenu, sinon 0, inconnue.
      const cite = (row: string) => `${row}sha256, '${ASIDE_USE}', ${row}path, COALESCE((SELECT c.size FROM stored_contents c WHERE c.sha256 = ${row}sha256 LIMIT 1), 0)`;
      const drop = (row: string) => `DELETE FROM stored_contents WHERE use = '${ASIDE_USE}' AND owner_id = ${row}.path;`;
      const add = `${drop('NEW')} INSERT INTO stored_contents (sha256, use, owner_id, size) VALUES (${cite('NEW.')});`;
      db.exec(`
        CREATE TRIGGER project_files_aside_content_added AFTER INSERT ON project_files_aside BEGIN ${add} END;
        CREATE TRIGGER project_files_aside_content_changed AFTER UPDATE OF path, sha256 ON project_files_aside BEGIN ${drop('OLD')} ${add} END;
        CREATE TRIGGER project_files_aside_content_removed AFTER DELETE ON project_files_aside BEGIN ${drop('OLD')} END;
        INSERT INTO stored_contents (sha256, use, owner_id, size) SELECT ${cite('f.')} FROM project_files_aside f;
      `);
    },
  },
  {
    id: 'projectcopy.0005_renewal',
    description: 'Renouvellement de la clé des projets : mots de passe à redonner, dossiers à mettre à jour, clé de chaque copie',
    up(db) {
      db.exec(`
        -- Le projet a perdu son mot de passe avec un renouvellement ; NULL : non, ou la personne en a choisi la suite.
        ALTER TABLE project_copy_keys ADD COLUMN password_dropped_at TEXT;
        -- Dernier renouvellement de tout : due, ce dossier n'a pas encore sa clé et une copie fermée avec elle ; done, il les a.
        ALTER TABLE project_copy_keys ADD COLUMN renewal TEXT CHECK (renewal IN ('due', 'done'));
        -- Clé qui ferme la copie ; NULL : copie posée avant cette colonne.
        ALTER TABLE project_copies ADD COLUMN key_id TEXT;
      `);
      // Base revenue d'une sauvegarde plus ancienne que cette version : elle n'a pas pu recevoir la marque (`detachProjectFolders`).
      if (db.get("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'project_folder_traces'") && db.get('SELECT 1 AS x FROM project_folder_traces LIMIT 1')) markProjectsKeyDue(db);
    },
  },
  {
    id: 'projectcopy.0006_versions',
    description: 'Anciennes versions des documents déposées, chiffrées, dans le dossier du projet (D-500)',
    up(db) {
      db.exec(`
        -- Une ligne par version, fichier d'origine ou fichier d'une suite mise de côté, et par dossier. Aucune empreinte : une colonne qui en
        -- porterait une retiendrait le contenu dans l'Espace de travail après un effacement définitif.
        CREATE TABLE project_copy_versions (
          folder_id TEXT NOT NULL,
          -- Identifiant de la version, « original:<version> », « aside:<place> », ou « gone:<nom> » : fichier à retirer, dit par son seul nom.
          owner TEXT NOT NULL,
          of_project TEXT NOT NULL,
          -- Nom du fichier : le même pour deux lignes au contenu identique.
          name TEXT NOT NULL,
          key_id TEXT NOT NULL,
          -- 0 : inscrite avant d'être écrite ou relue ; 1 : relue dans le dossier, déchiffrée et comparée à son empreinte.
          checked INTEGER NOT NULL CHECK (checked IN (0, 1)),
          -- Version effacée (« gone:<nom> ») : quand son fichier n'y était plus. Gardée un temps, une synchronisation peut l'y remettre.
          gone_at TEXT,
          PRIMARY KEY (folder_id, owner)
        );
        CREATE INDEX idx_project_copy_versions_project ON project_copy_versions (of_project);
      `);
    },
  },
  {
    id: 'projectcopy.0007_structure',
    description: 'Copie d’un projet : structure de la base qui l’a faite, pour la refaire après une mise à jour de Project OS (D-619)',
    up(db) {
      db.exec(`
        -- Empreinte des évolutions de la base que la copie annonce ; NULL : copie posée avant cette colonne, donc avant une mise à jour.
        ALTER TABLE project_copies ADD COLUMN structure TEXT;
      `);
    },
  },
];
