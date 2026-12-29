/** Schéma du module « search ». Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const searchMigrations: Migration[] = [
  {
    id: 'search.0001_texte_des_scans',
    description: 'Recherche : texte reconnu sur les images et les PDF scannés, propre au poste',
    up(db) {
      db.exec(`
        -- Une ligne par contenu lu (empreinte) : la reconnaissance prend environ une seconde par page, elle ne se refait pas à chaque
        -- ouverture. Propre au poste : jamais dans le fichier d'un projet ni dans les échanges d'une équipe. Une ligne dont plus aucun
        -- document ni aucune pièce jointe ne porte l'empreinte est retirée (scan-texts.ts).
        CREATE TABLE search_scans (
          sha256 TEXT PRIMARY KEY,
          state TEXT NOT NULL CHECK (state IN ('read', 'cut', 'failed')),
          text TEXT NOT NULL,
          -- Lectures manquées de suite : le moteur peut avoir failli, pas le fichier ; on recommence quelques fois.
          tries INTEGER NOT NULL DEFAULT 0,
          read_at TEXT NOT NULL
        );
      `);
    },
  },
];
