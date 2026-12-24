/** Schéma « membres et clés » du module « team » (D-533) : numéros 0300 à 0399. Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../../db/migrations';

export const membersMigrations: Migration[] = [
  {
    id: 'team.0300_members',
    description: 'Équipe de cet Espace de travail : place de cet ordinateur, actes signés reçus, invitations faites ici',
    up(db) {
      db.exec(`
        -- Tables propres au poste. Aucune clé privée ici : elles vivent dans le coffre de l'ordinateur (keys/identity.ts).
        CREATE TABLE team_self (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          -- joining : demande d'entrée faite ici ; active : admis (ou créateur). Un retrait se lit dans les actes, jamais ici.
          status TEXT NOT NULL CHECK (status IN ('joining', 'active')),
          team_id TEXT NOT NULL,
          name TEXT NOT NULL,
          -- Empreinte du lot d'ouverture : seul départ reconnu.
          root TEXT NOT NULL,
          member_id TEXT NOT NULL,
          -- Identité dont le coffre garde les clés, et celle qui la remplacera une fois son inscription déposée (base restaurée).
          device_id TEXT NOT NULL,
          next_device_id TEXT,
          device_label TEXT NOT NULL,
          since TEXT NOT NULL,
          -- Demande d'entrée en cours (JSON : code, offre, demande, mots de contrôle, refus). NULL une fois admis.
          entry TEXT CHECK (entry IS NULL OR json_valid(entry)),
          -- Clés de l'équipe remises à l'entrée (actes key-turn, JSON), enfermées pour cet ordinateur : elles ouvrent les premiers lots.
          welcome TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(welcome))
        );
        -- Actes de la portée « équipe », un rang par lot reçu ou écrit ici. Ceux d'une équipe quittée restent tant qu'on n'entre pas dans une autre.
        CREATE TABLE team_acts (
          n INTEGER PRIMARY KEY,
          team_id TEXT NOT NULL,
          device_id TEXT NOT NULL,
          seq INTEGER NOT NULL,
          sha256 TEXT NOT NULL,
          stamp TEXT NOT NULL,
          seen TEXT NOT NULL CHECK (json_valid(seen)),
          acts TEXT NOT NULL CHECK (json_valid(acts)),
          UNIQUE (team_id, device_id, seq)
        );
        -- Invitations faites sur cet ordinateur : lui seul peut recevoir la demande. Le code y reste tant qu'il sert ; jamais exporté.
        CREATE TABLE team_invitations (
          id TEXT PRIMARY KEY,
          -- open : offre faite ; asked : demande reçue ; answered : réponse faite ; closed : à retirer du dossier de l'équipe.
          status TEXT NOT NULL CHECK (status IN ('open', 'asked', 'answered', 'closed')),
          code TEXT NOT NULL,
          member_id TEXT NOT NULL,
          name TEXT NOT NULL,
          person_id TEXT,
          admin INTEGER NOT NULL CHECK (admin IN (0, 1)),
          is_new INTEGER NOT NULL CHECK (is_new IN (0, 1)),
          nonce TEXT NOT NULL,
          offer TEXT NOT NULL CHECK (json_valid(offer)),
          request TEXT CHECK (request IS NULL OR json_valid(request)),
          answer TEXT CHECK (answer IS NULL OR json_valid(answer)),
          -- Dernière étape déposée : offer, reveal, answer. NULL : rien encore.
          placed TEXT,
          created_at TEXT NOT NULL,
          asked_at TEXT,
          expires_at TEXT NOT NULL
        );
      `);
    },
  },
  {
    id: 'team.0301_held',
    description: 'Mode équipe : ce que cet ordinateur tenait d’un ordinateur retiré quand il a appris ce retrait',
    up(db) {
      db.exec("ALTER TABLE team_acts ADD COLUMN held TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(held))");
    },
  },
  {
    id: 'team.0310_rescue',
    description: 'Feuilles de secours : contenus fermés gardés pour toute l’équipe, et retour d’un ordinateur avec une feuille',
    up(db) {
      db.exec(`
        -- Contenu fermé de chaque feuille de secours de l'équipe, tel que déposé : chaque ordinateur en garde une copie, et la remet si elle manque. Personne n'y lit rien.
        CREATE TABLE team_sheets (
          device_id TEXT PRIMARY KEY,
          content BLOB NOT NULL,
          -- Vu en place pour la dernière fois ; NULL : pas encore déposé.
          placed_at TEXT
        );
        -- Retour avec une feuille de secours, en cours ou fini (JSON : la feuille, ce qui manque, ordinateurs perdus, lot signé). Jamais les mots.
        ALTER TABLE team_self ADD COLUMN rescue TEXT CHECK (rescue IS NULL OR json_valid(rescue));
        -- Ordinateurs entrés avec une feuille de secours et reconnus ici par un administrateur (JSON) : les autres restent annoncés.
        ALTER TABLE team_self ADD COLUMN known_returns TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(known_returns));
      `);
    },
  },
];
