/** Avis de l'équipe (D-618) : identifiants `team.10NN_nom`. Propre au poste, comme le registre des lots. */
import type { Migration } from '../../../db/migrations';

export const lifeMigrations: Migration[] = [
  {
    id: 'team.1001_notices',
    description: 'Mode équipe : ce que la personne d’ici sait déjà de ses accès et de sa place dans l’équipe',
    up(db) {
      db.exec(`
        -- Dernier état vu de chaque sujet : me, admin, project:<id>, profile:<id>. Des identifiants seulement, jamais un nom.
        CREATE TABLE team_notices_seen (
          team_id TEXT NOT NULL,
          member_id TEXT NOT NULL,
          subject TEXT NOT NULL,
          state TEXT NOT NULL,
          PRIMARY KEY (team_id, member_id, subject)
        );
      `);
    },
  },
];
export const LIFE_STATION_TABLES = ['team_notices_seen'] as const;
