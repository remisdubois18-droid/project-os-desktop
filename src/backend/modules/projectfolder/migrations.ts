/** Schéma du module « projectfolder » (D-485). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const projectfolderMigrations: Migration[] = [
  {
    id: 'projectfolder.0001_folders',
    description: 'Dossier propre à un projet : son chemin sur ce poste et l’identifiant de sa fiche',
    up(db) {
      db.exec(`
        -- Table propre au poste, vide au départ : un projet sans ligne est rangé dans l'Espace de travail.
        CREATE TABLE project_folders (
          project_id TEXT PRIMARY KEY REFERENCES projects (id) ON DELETE CASCADE,
          -- Identifiant écrit dans la fiche d'identité du dossier.
          folder_id TEXT NOT NULL UNIQUE,
          -- Chemin tel que la personne l'a choisi, et chemin réel relevé ce jour-là (comparé sans toucher à un serveur coupé).
          folder TEXT NOT NULL,
          real_folder TEXT NOT NULL,
          chosen_at TEXT NOT NULL,
          located_at TEXT
        );
      `);
    },
  },
  {
    id: 'projectfolder.0002_files',
    description: 'Fichiers rangés dans le dossier d’un projet, déplacement en cours, retraits à faire et trace laissée dans une sauvegarde',
    up(db) {
      db.exec(`
        -- Sous-dossiers que l'application a créés elle-même (liste JSON) : seuls ceux-là sont retirés, et seulement vides.
        ALTER TABLE project_folders ADD COLUMN created_dirs TEXT NOT NULL DEFAULT '[]';
        -- Dernière sauvegarde de l'Espace de travail, et si elle a pris les fichiers de ce dossier (1) ou non (0).
        ALTER TABLE project_folders ADD COLUMN last_backup_at TEXT;
        ALTER TABLE project_folders ADD COLUMN last_backup_taken INTEGER;

        -- Fichiers suivis. « rel » : le chemin que le fichier a, ou aurait, dans l'Espace de travail (« files/… ») ; il reste le nom du
        -- fichier partout ailleurs. Une ligne ne vaut que si le projet a sa ligne dans project_folders.
        CREATE TABLE project_folder_files (
          rel TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
          dir TEXT NOT NULL CHECK (dir IN ('documents', 'minutes', 'attachments')),
          -- Relatif au sous-dossier, séparateurs « / ».
          file_name TEXT NOT NULL,
          -- Second contenu gardé pour ce même document (reprise d'un dossier après une restauration), à montrer à la personne.
          other TEXT
        );
        CREATE INDEX project_folder_files_project ON project_folder_files (project_id);

        -- Déplacement commencé : « out » vers le dossier, « back » vers l'Espace de travail. Il se reprend ou s'annule après un arrêt.
        CREATE TABLE project_folder_moves (
          project_id TEXT PRIMARY KEY REFERENCES projects (id) ON DELETE CASCADE,
          direction TEXT NOT NULL CHECK (direction IN ('out', 'back')),
          -- « copying » : rien n'a basculé ; « switched » : la bascule est faite, les anciens fichiers restent à ranger.
          step TEXT NOT NULL CHECK (step IN ('copying', 'switched')),
          -- Reprise d'un dossier qui a déjà les fichiers du projet.
          rebind INTEGER NOT NULL DEFAULT 0,
          folder_id TEXT NOT NULL,
          folder TEXT NOT NULL,
          real_folder TEXT NOT NULL,
          created_dirs TEXT NOT NULL,
          started_at TEXT NOT NULL
        );
        CREATE TABLE project_folder_move_files (
          project_id TEXT NOT NULL REFERENCES project_folder_moves (project_id) ON DELETE CASCADE,
          rel TEXT NOT NULL,
          dir TEXT NOT NULL,
          file_name TEXT NOT NULL,
          sha256 TEXT NOT NULL,
          -- « planned » : nom retenu, copie pas encore contrôlée ; « copied » : copie contrôlée ; « bound » : déjà dans le dossier.
          state TEXT NOT NULL CHECK (state IN ('planned', 'copied', 'bound')),
          other TEXT,
          other_sha256 TEXT,
          PRIMARY KEY (project_id, rel)
        );

        -- Fichiers à retirer d'un dossier après un effacement définitif ; gardés tant que le dossier ne répond pas.
        CREATE TABLE project_folder_removals (
          id TEXT PRIMARY KEY,
          -- Pas « project_id » : l'effacement d'un projet vide toute table qui porte cette colonne, et ce retrait doit lui survivre.
          of_project TEXT NOT NULL,
          folder_id TEXT NOT NULL,
          folder TEXT NOT NULL,
          real_folder TEXT NOT NULL,
          -- Fichiers (JSON), et le dossier entier de l'application (fiche, « .project-os ») si le projet est effacé.
          files TEXT NOT NULL,
          whole INTEGER NOT NULL,
          created_dirs TEXT NOT NULL
        );

        -- Anciens fichiers mis de côté par un déplacement : retirés si le projet ou l'élément est effacé définitivement.
        CREATE TABLE project_folder_asides (
          path TEXT PRIMARY KEY,
          project_id TEXT NOT NULL,
          rel TEXT NOT NULL
        );

        -- Écrite dans une sauvegarde seulement : ce projet avait son dossier. Jamais le chemin, seulement le nom du dossier.
        CREATE TABLE project_folder_traces (
          project_id TEXT PRIMARY KEY REFERENCES projects (id) ON DELETE CASCADE,
          folder_id TEXT NOT NULL,
          folder_name TEXT NOT NULL,
          -- 1 : les fichiers du dossier sont dans la sauvegarde ; 0 : le dossier ne répondait pas.
          taken INTEGER NOT NULL,
          saved_at TEXT NOT NULL
        );
      `);
    },
  },
  {
    id: 'projectfolder.0003_minutes',
    description: 'Comptes rendus validés écrits dans le dossier de leur projet',
    up: (db) => {
      db.exec(`
        -- Comptes rendus validés déjà écrits dans le dossier de leur projet : un fichier par version validée, jamais réécrit.
        CREATE TABLE project_folder_minutes (
          minutes_id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
          meeting_id TEXT NOT NULL,
          file_name TEXT NOT NULL,
          sha256 TEXT NOT NULL
        );
      `);
    },
  },
  {
    id: 'projectfolder.0004_together',
    description: 'Dossier d’un projet tenu par plusieurs ordinateurs d’une équipe',
    up: (db) => {
      db.exec(`
        -- 1 : cet ordinateur dépose la copie chiffrée du projet dans ce dossier ; 0 : un collègue s'en charge.
        ALTER TABLE project_folders ADD COLUMN kept INTEGER NOT NULL DEFAULT 1;
        -- Équipe nommée par la fiche du dossier, telle qu'elle a été écrite ou lue ici ; NULL : dossier tenu seul.
        ALTER TABLE project_folders ADD COLUMN team TEXT;
        ALTER TABLE project_folder_moves ADD COLUMN kept INTEGER NOT NULL DEFAULT 1;
        ALTER TABLE project_folder_moves ADD COLUMN team TEXT;
      `);
    },
  },
  {
    id: 'projectfolder.0005_drawings',
    description: 'Dessins des schémas écrits dans le dossier de leur projet',
    up: (db) => {
      db.exec(`
        -- Dessin (SVG) de la dernière version de chaque schéma, écrit à côté de lui dans le dossier du projet : un par document.
        CREATE TABLE project_folder_drawings (
          document_id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
          version_id TEXT NOT NULL,
          file_name TEXT NOT NULL,
          sha256 TEXT NOT NULL
        );
      `);
    },
  },
];
