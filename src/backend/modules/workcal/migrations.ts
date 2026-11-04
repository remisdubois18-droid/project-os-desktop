/** Schéma du module Jours de travail (CAL-b). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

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
];
