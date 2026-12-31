/** Schéma du module Jours de travail (CAL-b). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';
import { LEAVE_REQUESTS_DESCRIPTION, LEAVE_REQUESTS_SQL } from './leave-migration';

export const workcalMigrations: Migration[] = [
  {
    id: 'workcal.0001_init',
    description: 'Jours de travail : jours de l’équipe et jours des personnes (portée espace, retrait marqué et restaurable)',
    up(db) {
      db.exec(`
        -- Réglage de l'équipe : une seule ligne (id 'team'), créée au premier réglage ; sans ligne, le départ (lundi à vendredi, fériés de
        -- métropole) s'applique. rhythm : texte JSON validé par le noyau (une ou deux semaines, ancre), NULL = lundi à vendredi.
        -- alsace_moselle : case [H] (Vendredi saint et 26 décembre). Aucune colonne *_id qui désignerait une ligne d'un autre type.
        CREATE TABLE workcal_team (
          id TEXT PRIMARY KEY,
          rhythm TEXT,
          alsace_moselle INTEGER NOT NULL DEFAULT 0,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );

        -- Dates de l'équipe : fermeture (closed), jour travaillé quand même (worked), férié retiré pour une année (holiday_off, key = clé stable).
        -- Identifiant déterministe tiré de la date (même ligne sur tous les postes, rien à imposer au rejeu). Retirer = marquer retiré
        -- (removed_at), jamais supprimer (D-64) ; ressaisir la même date rétablit la ligne. Jamais de motif. Pas de date de création : qui et quand
        -- se lit au Journal, et la ligne ne dépend que des opérations (même contenu partout après une ressaisie).
        CREATE TABLE workcal_team_days (
          id TEXT PRIMARY KEY,
          kind TEXT NOT NULL CHECK (kind IN ('closed', 'worked', 'holiday_off')),
          from_day TEXT NOT NULL,
          to_day TEXT NOT NULL,
          part TEXT NOT NULL DEFAULT 'day' CHECK (part IN ('day', 'am', 'pm')),
          key TEXT NOT NULL DEFAULT '',
          removed_at TEXT,
          removed_by TEXT,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE INDEX workcal_team_days_kind ON workcal_team_days (kind, from_day);

        -- Personnes (vide jusqu'à CAL-c) : une ligne par nom (espaces de bord retirés, PD-5), rythme propre facultatif (JSON, NULL = celui de
        -- l'équipe). Aucun motif. La personne est désignée par son nom libre : pas de colonne *_id.
        CREATE TABLE workcal_people (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          rhythm TEXT,
          removed_at TEXT,
          removed_by TEXT,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE UNIQUE INDEX workcal_people_name ON workcal_people (name);

        -- Jours d'une personne (vide jusqu'à CAL-c) : « ne travaille pas » (off) et « travaille quand même » (worked), sans motif.
        CREATE TABLE workcal_person_days (
          id TEXT PRIMARY KEY,
          person TEXT NOT NULL,
          kind TEXT NOT NULL CHECK (kind IN ('off', 'worked')),
          from_day TEXT NOT NULL,
          to_day TEXT NOT NULL,
          part TEXT NOT NULL DEFAULT 'day' CHECK (part IN ('day', 'am', 'pm')),
          removed_at TEXT,
          removed_by TEXT,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE INDEX workcal_person_days_person ON workcal_person_days (person, from_day);
      `);
    },
  },
  {
    id: 'workcal.0002_person_accounts_rhythms',
    description: 'Jours de travail des personnes (CAL-c) : jours rattachés à un compte ou à un nom ; rythmes datés (retrait marqué et restaurable)',
    up(db) {
      db.exec(`
        -- Personne rattachée à un compte (D-150) : account = identifiant du compte, name reste vide (le nom affiché vient du compte, qui peut le
        -- changer sans jamais écrire les jours d'un autre). NULL = personne sans compte, rattachée à son nom (espaces de bord retirés), unique
        -- parmi les personnes sans compte. Identifiants de ligne déterministes (compte ou empreinte du nom) : mêmes lignes sur tous les postes.
        ALTER TABLE workcal_people ADD COLUMN account TEXT;
        DROP INDEX workcal_people_name;
        CREATE UNIQUE INDEX workcal_people_name ON workcal_people (name) WHERE account IS NULL;
        CREATE UNIQUE INDEX workcal_people_account ON workcal_people (account) WHERE account IS NOT NULL;

        -- Rythme d'une personne à partir d'une date : le passé garde l'ancien (rhythm NULL = celui de l'équipe à partir de cette date).
        -- person = identifiant de la ligne de workcal_people. Retirer = marquer retiré (D-64) ; ressaisir la même date rétablit la ligne.
        CREATE TABLE workcal_person_rhythms (
          id TEXT PRIMARY KEY,
          person TEXT NOT NULL,
          from_day TEXT NOT NULL,
          rhythm TEXT,
          removed_at TEXT,
          removed_by TEXT,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE INDEX workcal_person_rhythms_person ON workcal_person_rhythms (person, from_day);
      `);
    },
  },
  {
    id: 'workcal.0003_team_rhythms',
    description: 'Jours de travail de l’équipe (CAL-k) : rythmes datés de l’équipe (le passé garde l’ancien ; retrait marqué et restaurable)',
    up(db) {
      db.exec(`
        -- Rythme de l'équipe à partir d'une date : le passé garde l'ancien (Q3). Le rythme de base (workcal_team.rhythm) reste celui de tout jour d'avant
        -- la première date. rhythm : texte JSON validé par le noyau, NULL = lundi à vendredi. Identifiant déterministe tiré de la date (mêmes lignes sur
        -- tous les postes) ; la date est choisie par l'écran et reçue telle quelle, jamais calculée par le serveur. Retirer = marquer retiré (D-64) ;
        -- ressaisir la même date rétablit la ligne.
        CREATE TABLE workcal_team_rhythms (
          id TEXT PRIMARY KEY,
          from_day TEXT NOT NULL,
          rhythm TEXT,
          removed_at TEXT,
          removed_by TEXT,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE INDEX workcal_team_rhythms_from ON workcal_team_rhythms (from_day);
      `);
    },
  },
  {
    id: 'workcal.0004_project_copies',
    description: 'Jours de travail portés par un projet prêté (CAL-i) : instantané en lecture seule, dates seules, hors réplication',
    up(db) {
      db.exec(`
        -- Copie des jours de travail qui voyage avec un projet prêté (D-136 Q5 (a)) : une ligne pour l'équipe du prêteur, une par personne nommée dans
        -- le projet. Portée projet directe sur project_id ; jamais répliquée ni servie par le point (condition I1) ; écrite par le seul prêt.
        -- data : texte JSON de dates seules (jamais de compte, de motif, de qui ni de quand), borné ; id : UUID aléatoire (jamais un identifiant
        -- horodaté), aucune autre colonne *_id, aucun horodatage ni auteur. Les contraintes font refuser un fichier forgé.
        CREATE TABLE workcal_project_copies (
          id TEXT PRIMARY KEY NOT NULL,
          project_id TEXT NOT NULL REFERENCES projects (id),
          kind TEXT NOT NULL CHECK (kind IN ('team', 'person')),
          name TEXT,
          data TEXT NOT NULL CHECK (json_valid(data) AND length(data) <= 1000000),
          CHECK ((kind = 'team' AND name IS NULL) OR (kind = 'person' AND name IS NOT NULL AND length(name) BETWEEN 1 AND 500))
        );
        CREATE UNIQUE INDEX workcal_project_copies_team ON workcal_project_copies (project_id) WHERE kind = 'team';
        CREATE UNIQUE INDEX workcal_project_copies_person ON workcal_project_copies (project_id, name) WHERE kind = 'person';
      `);
    },
  },
  {
    // BAO-27 (D-259) : demandes d'absence, table propre au poste ; texte dans `leave-migration.ts`.
    id: 'workcal.0005_leave_requests',
    description: LEAVE_REQUESTS_DESCRIPTION,
    up(db) {
      db.exec(LEAVE_REQUESTS_SQL);
    },
  },
  {
    id: 'workcal.0006_drop_leave_requests',
    description: 'Audit du 2026-12-11 (D-313) : la V1 est individuelle ; la table des demandes d’absence entre comptes est retirée',
    up(db) {
      db.exec(`DROP TABLE IF EXISTS workcal_leave_requests;`);
    },
  },
  {
    id: 'workcal.0007_project_days',
    description: 'Jours de travail propres à un projet (D-1367) : une ligne par projet réglé, posée par-dessus les jours de l’équipe ; aucun projet existant ne change',
    up(db) {
      db.exec(`
        -- Une ligne par projet, créée au premier réglage ; elle voyage avec le projet. rhythm, closed, worked : textes JSON jugés par le noyau à
        -- l'écriture et à la lecture (une valeur illisible se dit, elle n'est jamais remplacée par les jours de l'équipe). rhythm NULL = celui de l'équipe.
        CREATE TABLE workcal_project_days (
          project_id TEXT PRIMARY KEY REFERENCES projects (id),
          rhythm TEXT,
          closed TEXT NOT NULL DEFAULT '[]',
          worked TEXT NOT NULL DEFAULT '[]',
          open_on_closures INTEGER NOT NULL DEFAULT 0,
          open_on_holidays INTEGER NOT NULL DEFAULT 0,
          everyone INTEGER NOT NULL DEFAULT 0,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
      `);
    },
  },
];
