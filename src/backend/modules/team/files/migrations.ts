import type { Migration } from '../../../db/migrations';
import { AWAITED_CONTENTS_TABLE } from '../../../workspace/awaited-contents';

export const filesMigrations: Migration[] = [
  {
    id: 'team.0801_files',
    description: 'Mode équipe : fichiers déposés d’ici, fichiers attendus, pièces jointes posées sur ce poste (D-538)',
    up(db) {
      db.exec(`
        -- Les empreintes sont dans des colonnes « content » : une colonne « sha256 » retiendrait le fichier après son effacement (stored-contents.ts).
        -- Morceaux de fichiers que cet ordinateur a déposés, pour les retirer un jour. owners : lignes qui citaient le fichier.
        -- uncited_at : depuis quand plus rien ne le cite.
        CREATE TABLE team_files_sent (
          scope TEXT NOT NULL,
          name TEXT NOT NULL,
          content TEXT NOT NULL,
          owners TEXT NOT NULL CHECK (json_valid(owners)),
          uncited_at TEXT,
          PRIMARY KEY (scope, name)
        );
        CREATE INDEX team_files_sent_content ON team_files_sent (scope, content);
        -- Fichiers cités par ce qui est arrivé de l'équipe, et pas encore ici.
        CREATE TABLE ${AWAITED_CONTENTS_TABLE} (
          content TEXT PRIMARY KEY,
          size INTEGER NOT NULL,
          -- 0 : le partage s'est arrêté avant son arrivée.
          coming INTEGER NOT NULL DEFAULT 1 CHECK (coming IN (0, 1))
        );
        -- Fichiers mis dans ce projet ici, ou reçus et contrôlés : les seuls que cet ordinateur dépose (provenance.ts). of_project vide : modèles.
        CREATE TABLE team_files_known (
          of_project TEXT NOT NULL,
          content TEXT NOT NULL,
          PRIMARY KEY (of_project, content)
        );
        -- Lignes venues de l'équipe dont le fichier n'est pas encore arrivé : à elles seules, elles ne font rien partir d'ici.
        CREATE TABLE team_files_doubted (
          of_project TEXT NOT NULL,
          content TEXT NOT NULL,
          -- Table de la ligne, ou original : le fichier d'origine d'une version.
          source TEXT NOT NULL,
          owner TEXT NOT NULL,
          PRIMARY KEY (content, source, owner, of_project)
        );
        -- Pièces jointes des projets partagés, posées à leur place : retirées ailleurs, elles partent d'ici aussi.
        CREATE TABLE team_files_posed (
          rel TEXT PRIMARY KEY,
          content TEXT NOT NULL
        );
      `);
    },
  },
];
export const FILES_STATION_TABLES = ['team_files_sent', AWAITED_CONTENTS_TABLE, 'team_files_known', 'team_files_doubted', 'team_files_posed'] as const;
