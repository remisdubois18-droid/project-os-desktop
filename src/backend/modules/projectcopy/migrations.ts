/** Schéma du module « projectcopy » (D-485). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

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
];
