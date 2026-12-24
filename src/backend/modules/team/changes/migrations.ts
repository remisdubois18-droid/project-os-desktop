/** Registre des lots échangés (D-532) : identifiants `team.02NN_nom`. Propre au poste, jamais dans une sauvegarde lisible ni un fichier de projet. */
import type { Migration } from '../../../db/migrations';

export const changesMigrations: Migration[] = [
  {
    id: 'team.0201_changes',
    description: 'Mode équipe : registre des lots de changements envoyés et reçus, et ce qui est mis de côté en les réunissant',
    up(db) {
      db.exec(`
        -- Portées suivies ici : « team », ou un projet partagé. project : son identifiant.
        CREATE TABLE team_scopes (
          scope TEXT PRIMARY KEY,
          descriptor TEXT NOT NULL CHECK (json_valid(descriptor)),
          of_project TEXT,
          since TEXT NOT NULL,
          closed_at TEXT
        );
        CREATE UNIQUE INDEX team_scopes_project ON team_scopes (of_project) WHERE closed_at IS NULL AND of_project IS NOT NULL;

        -- Identité sous laquelle ce poste écrit, et dernière date logique émise.
        CREATE TABLE team_writer (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          device_id TEXT NOT NULL,
          member_id TEXT NOT NULL,
          stamp TEXT NOT NULL
        );

        -- Listes « ce que l'auteur avait reçu », partagées par les lots qui portent la même.
        CREATE TABLE team_seens (
          id INTEGER PRIMARY KEY,
          seen TEXT NOT NULL UNIQUE
        );

        CREATE TABLE team_ops (
          scope TEXT NOT NULL REFERENCES team_scopes (scope) ON DELETE CASCADE,
          device_id TEXT NOT NULL,
          seq INTEGER NOT NULL,
          op_id TEXT NOT NULL,
          gesture_id TEXT NOT NULL,
          member_id TEXT NOT NULL,
          method TEXT NOT NULL,
          at TEXT NOT NULL,
          schema TEXT NOT NULL,
          part_n INTEGER NOT NULL,
          part_of INTEGER NOT NULL,
          stamp TEXT NOT NULL,
          -- Ce que cite l'en-tête : tant que le lot attend, et toujours dans la portée « équipe ». Listes entières une fois son tour venu.
          news TEXT,
          seen_id INTEGER REFERENCES team_seens (id),
          team_seen_id INTEGER REFERENCES team_seens (id),
          files TEXT NOT NULL,
          acts TEXT NOT NULL,
          -- Empreinte de l'enveloppe ; vide pour un lot d'ici pas encore fermé.
          sha256 TEXT,
          envelope TEXT,
          state TEXT NOT NULL CHECK (state IN ('waiting', 'accepted', 'refused')),
          reason TEXT,
          PRIMARY KEY (scope, device_id, seq)
        );

        CREATE TABLE team_rows (
          scope TEXT NOT NULL,
          device_id TEXT NOT NULL,
          seq INTEGER NOT NULL,
          n INTEGER NOT NULL,
          tbl TEXT NOT NULL,
          key TEXT NOT NULL,
          kind TEXT NOT NULL,
          cells TEXT NOT NULL,
          PRIMARY KEY (scope, device_id, seq, n),
          FOREIGN KEY (scope, device_id, seq) REFERENCES team_ops (scope, device_id, seq) ON DELETE CASCADE
        );
        CREATE INDEX team_rows_key ON team_rows (tbl, key, scope);

        -- Où en est chaque ordinateur dans une portée : dernier lot reçu et jugé, accepté ou non.
        CREATE TABLE team_heads (
          scope TEXT NOT NULL REFERENCES team_scopes (scope) ON DELETE CASCADE,
          device_id TEXT NOT NULL,
          seq INTEGER NOT NULL,
          sha256 TEXT,
          stamp TEXT NOT NULL,
          seen_id INTEGER NOT NULL REFERENCES team_seens (id),
          team_seen_id INTEGER NOT NULL REFERENCES team_seens (id),
          PRIMARY KEY (scope, device_id)
        );

        -- Textes trop longs pour une case, par empreinte.
        CREATE TABLE team_texts (
          sha256 TEXT PRIMARY KEY,
          text TEXT NOT NULL
        );

        -- Lignes que la base ne peut pas montrer telles qu'elles ont été saisies : cachées, ou avec une valeur dérivée (shown).
        CREATE TABLE team_aside (
          scope TEXT NOT NULL REFERENCES team_scopes (scope) ON DELETE CASCADE,
          tbl TEXT NOT NULL,
          key TEXT NOT NULL,
          reason TEXT NOT NULL,
          hidden INTEGER NOT NULL CHECK (hidden IN (0, 1)),
          by_key TEXT,
          wanted TEXT NOT NULL,
          shown TEXT NOT NULL,
          PRIMARY KEY (scope, tbl, key)
        );

        -- Saisies faites en même temps : cell « colonne » ou « colonne/clé » ; « » : une ligne retirée d'un côté, modifiée de l'autre.
        CREATE TABLE team_conflicts (
          scope TEXT NOT NULL REFERENCES team_scopes (scope) ON DELETE CASCADE,
          tbl TEXT NOT NULL,
          key TEXT NOT NULL,
          cell TEXT NOT NULL,
          shown TEXT NOT NULL,
          others TEXT NOT NULL,
          PRIMARY KEY (scope, tbl, key, cell)
        );

        -- Objets effacés pour de bon par un lot accepté. target : objet choisi par la personne ; sinon, ce qui lui appartenait.
        CREATE TABLE team_purged (
          id TEXT NOT NULL,
          scope TEXT NOT NULL REFERENCES team_scopes (scope) ON DELETE CASCADE,
          device_id TEXT NOT NULL,
          seq INTEGER NOT NULL,
          purge_id TEXT NOT NULL,
          stamp TEXT NOT NULL,
          target INTEGER NOT NULL CHECK (target IN (0, 1)),
          -- 1 : son contenu a aussi quitté le registre.
          tidied INTEGER NOT NULL DEFAULT 0 CHECK (tidied IN (0, 1)),
          PRIMARY KEY (id, scope, device_id, seq)
        );

        -- Identifiants de naissance (jamais un texte saisi) d'une ligne dont les écritures ont été retirées : le contrôle des droits en a besoin.
        CREATE TABLE team_births (
          scope TEXT NOT NULL REFERENCES team_scopes (scope) ON DELETE CASCADE,
          tbl TEXT NOT NULL,
          key TEXT NOT NULL,
          facts TEXT NOT NULL,
          PRIMARY KEY (scope, tbl, key)
        );
      `);
    },
  },
];
export const CHANGES_STATION_TABLES = ['team_scopes', 'team_writer', 'team_seens', 'team_ops', 'team_rows', 'team_heads', 'team_texts', 'team_aside', 'team_conflicts', 'team_purged', 'team_births'] as const;
