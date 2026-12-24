/** « À vérifier » (D-537) : identifiants `team.07NN_nom`. Propre au poste, comme le registre des lots. */
import type { Migration } from '../../../db/migrations';

export const reviewMigrations: Migration[] = [
  {
    id: 'team.0701_review',
    description: 'Mode équipe : lignes gardées malgré une suppression, jusqu’à ce que la personne l’ait lu, et ce qu’elle a déjà vu',
    up(db) {
      db.exec(`
        -- Une ligne retirée d'un côté et modifiée de l'autre reste ; la saisie suivante clôt ce désaccord. L'avis, lui, attend d'être lu.
        CREATE TABLE team_review_kept (
          scope TEXT NOT NULL REFERENCES team_scopes (scope) ON DELETE CASCADE,
          tbl TEXT NOT NULL,
          key TEXT NOT NULL,
          shown TEXT NOT NULL CHECK (json_valid(shown)),
          others TEXT NOT NULL CHECK (json_valid(others)),
          PRIMARY KEY (scope, tbl, key)
        );
        -- Les désaccords se récrivent à chaque passage : le même garde l'avis de la première fois.
        CREATE TRIGGER team_review_keep AFTER INSERT ON team_conflicts WHEN NEW.cell = ''
        BEGIN
          INSERT INTO team_review_kept (scope, tbl, key, shown, others) VALUES (NEW.scope, NEW.tbl, NEW.key, NEW.shown, NEW.others)
          ON CONFLICT (scope, tbl, key) DO UPDATE SET shown = excluded.shown, others = excluded.others WHERE others <> excluded.others;
        END;

        -- Vu sur cet ordinateur. id : l'entrée ; mark : ce qu'elle disait alors. Si elle dit autre chose, elle se montre de nouveau.
        CREATE TABLE team_review_read (
          scope TEXT NOT NULL REFERENCES team_scopes (scope) ON DELETE CASCADE,
          id TEXT NOT NULL,
          mark TEXT NOT NULL,
          PRIMARY KEY (scope, id)
        );

        -- Une création refusée, proposée à nouveau, porte un identifiant neuf : ce qui citait l'ancien le suit.
        CREATE TABLE team_review_redone (
          scope TEXT NOT NULL REFERENCES team_scopes (scope) ON DELETE CASCADE,
          before TEXT NOT NULL,
          now TEXT NOT NULL,
          PRIMARY KEY (scope, before)
        );
      `);
    },
  },
];
export const REVIEW_STATION_TABLES = ['team_review_kept', 'team_review_read', 'team_review_redone'] as const;
