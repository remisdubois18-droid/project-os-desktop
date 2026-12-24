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
      `);
    },
  },
  {
    id: 'team.0202_exchange',
    description: 'Mode équipe : suite des lots reçus de chaque ordinateur, dépôts faits, et saisies à redonner sous une identité neuve',
    up(db) {
      db.exec(`
        -- Équipe à qui sont les lots du registre. shared : le créateur a donné ce que l'équipe a en commun.
        CREATE TABLE team_book (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          team_id TEXT NOT NULL,
          shared INTEGER NOT NULL DEFAULT 0 CHECK (shared IN (0, 1))
        );
        -- Dernier lot d'ici déposé, par portée.
        CREATE TABLE team_sent (
          scope TEXT PRIMARY KEY,
          seq INTEGER NOT NULL
        );
        -- Portées lues en entier au moins une fois : avant, ne rien y avoir reçu d'un ordinateur ne veut rien dire.
        CREATE TABLE team_looked (scope TEXT PRIMARY KEY);
        -- Lots des autres, signature et suite contrôlées, qu'on les lise ou non : un retrait cite le dernier. seal : preuve d'un double.
        -- envelope : à ouvrir dès que sa clé est là ; vide ensuite, ou quand cet ordinateur contrôle sans avoir le droit de lire.
        CREATE TABLE team_links (
          scope TEXT NOT NULL,
          device_id TEXT NOT NULL,
          seq INTEGER NOT NULL,
          sha256 TEXT NOT NULL,
          seal TEXT NOT NULL,
          envelope TEXT,
          PRIMARY KEY (scope, device_id, seq)
        );
        CREATE INDEX team_links_closed ON team_links (scope, device_id, seq) WHERE envelope IS NOT NULL;
        -- Gestes d'ici jamais partis, retirés du registre parce que leur identité ou leur numéro ne vaut plus. reason : pourquoi on n'a pas pu les redonner.
        CREATE TABLE team_unsent (
          n INTEGER PRIMARY KEY,
          op TEXT NOT NULL CHECK (json_valid(op)),
          reason TEXT
        );
      `);
    },
  },
  {
    id: 'team.0203_waiting',
    description: 'Mode équipe : trouver les lots qui attendent sans relire tout l’historique',
    up(db) {
      db.exec("CREATE INDEX team_ops_waiting ON team_ops (scope, device_id, seq) WHERE state = 'waiting'");
    },
  },
  {
    id: 'team.0204_kept',
    description: 'Mode équipe : enveloppes des lots reçus et lus, à redonner à un ordinateur qui ne les a pas',
    up(db) {
      db.exec(`
        CREATE TABLE team_kept (
          scope TEXT NOT NULL,
          device_id TEXT NOT NULL,
          seq INTEGER NOT NULL,
          sha256 TEXT NOT NULL,
          envelope TEXT NOT NULL,
          PRIMARY KEY (scope, device_id, seq)
        );
        -- Lots redonnés par ce poste, encore dans le dossier.
        CREATE TABLE team_given (
          name TEXT PRIMARY KEY,
          scope TEXT NOT NULL
        );
      `);
    },
  },
  {
    id: 'team.0205_pace',
    description: 'Mode équipe : un échange ne relit plus tout l’historique',
    up(db) {
      db.exec(`
        CREATE INDEX team_ops_open ON team_ops (scope, device_id, seq) WHERE sha256 IS NULL;
        CREATE INDEX team_links_keys ON team_links (scope, json_extract(seal, '$.header.keyId'));
      `);
    },
  },
  {
    id: 'team.0206_purged_rows',
    description: 'Mode équipe : un effacement définitif dit aussi de quelle table vient la ligne effacée',
    up(db) {
      db.exec(`
        CREATE TABLE team_purged_rows (
          tbl TEXT NOT NULL,
          id TEXT NOT NULL,
          scope TEXT NOT NULL REFERENCES team_scopes (scope) ON DELETE CASCADE,
          device_id TEXT NOT NULL,
          seq INTEGER NOT NULL,
          purge_id TEXT NOT NULL,
          stamp TEXT NOT NULL,
          target INTEGER NOT NULL CHECK (target IN (0, 1)),
          -- 1 : son contenu a aussi quitté le registre.
          tidied INTEGER NOT NULL DEFAULT 0 CHECK (tidied IN (0, 1)),
          PRIMARY KEY (tbl, id, scope, device_id, seq)
        );
        -- seq : premier morceau du geste ; la ligne peut être dans un autre.
        INSERT INTO team_purged_rows (tbl, id, scope, device_id, seq, purge_id, stamp, target, tidied)
          SELECT DISTINCT r.tbl, p.id, p.scope, p.device_id, p.seq, p.purge_id, p.stamp, CASE WHEN r.tbl IN ('projects', 'items', 'survey_defs', 'progress_reports') THEN 1 ELSE 0 END, p.tidied
          FROM team_purged p
          JOIN team_ops o ON o.scope = p.scope AND o.device_id = p.device_id AND o.seq = p.seq
          JOIN team_rows r ON r.scope = p.scope AND r.device_id = p.device_id AND r.seq >= p.seq AND r.seq < p.seq + o.part_of AND r.kind = 'purge' AND r.key = json_array(p.id);
        DROP TABLE team_purged;
        ALTER TABLE team_purged_rows RENAME TO team_purged;
        CREATE INDEX team_purged_id ON team_purged (id, scope);
      `);
    },
  },
];
export const CHANGES_STATION_TABLES = ['team_scopes', 'team_writer', 'team_seens', 'team_ops', 'team_rows', 'team_heads', 'team_texts', 'team_aside', 'team_conflicts', 'team_purged', 'team_book', 'team_sent', 'team_looked', 'team_links', 'team_kept', 'team_given', 'team_unsent'] as const;
