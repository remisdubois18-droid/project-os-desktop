/** Schéma du module « retention » (FDP-09, D-469). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const retentionMigrations: Migration[] = [
  {
    id: 'retention.0001_rule',
    description: 'Durée de conservation des projets clos : règle (aucune au départ), projets annoncés, projets gelés, comptes rendus',
    up(db) {
      db.exec(`
        -- Tables propres au poste, vides au départ : sans règle, rien n'est annoncé ni effacé.
        CREATE TABLE retention_rule (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          years INTEGER NOT NULL CHECK (years >= 1),
          mode TEXT NOT NULL CHECK (mode IN ('announce', 'erase')),
          set_at TEXT NOT NULL,
          set_by TEXT NOT NULL,
          -- Marque tenue aussi dans les réglages du poste : si elle diffère, l'espace est une copie restaurée ou déplacée.
          station_token TEXT NOT NULL,
          blocked_at TEXT,
          blocked_message TEXT,
          -- Dernier jour où une copie de sécurité a été faite pour un effacement qui n'a pas abouti : pas plus d'une par jour.
          failed_on TEXT
        );
        CREATE TABLE retention_announcements (
          project_id TEXT PRIMARY KEY REFERENCES projects (id) ON DELETE CASCADE,
          closed_on TEXT NOT NULL,
          announced_on TEXT NOT NULL,
          erase_on TEXT NOT NULL,
          reminded_on TEXT
        );
        CREATE TABLE retention_holds (
          project_id TEXT PRIMARY KEY REFERENCES projects (id) ON DELETE CASCADE,
          reason TEXT NOT NULL,
          held_at TEXT NOT NULL,
          held_by TEXT NOT NULL
        );
        -- Compte rendu d'un effacement : des nombres, jamais un nom ni un identifiant de projet.
        CREATE TABLE retention_reports (
          id TEXT PRIMARY KEY,
          at TEXT NOT NULL,
          automatic INTEGER NOT NULL,
          projects INTEGER NOT NULL,
          items INTEGER NOT NULL,
          files INTEGER NOT NULL,
          people INTEGER NOT NULL,
          files_left INTEGER NOT NULL,
          copy_name TEXT NOT NULL,
          seen_at TEXT
        );
      `);
    },
  },
];
