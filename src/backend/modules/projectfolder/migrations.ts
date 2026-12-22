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
];
