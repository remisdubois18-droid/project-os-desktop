/** Schéma du module « access » (chantier K). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const accessMigrations: Migration[] = [
  {
    id: 'access.0001_initial',
    description: 'Comptes et droits : mode d’équipe, comptes, rôles personnalisables, attributions, compte choisi sur chaque poste',
    up(db) {
      db.exec(`
        CREATE TABLE access_settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );

        CREATE TABLE access_accounts (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
          note TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          rev INTEGER NOT NULL DEFAULT 1
        );

        CREATE TABLE access_roles (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          permissions TEXT NOT NULL DEFAULT '[]',
          from_preset TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          rev INTEGER NOT NULL DEFAULT 1
        );

        CREATE TABLE access_assignments (
          id TEXT PRIMARY KEY,
          account_id TEXT NOT NULL REFERENCES access_accounts (id),
          role_id TEXT NOT NULL REFERENCES access_roles (id),
          scope_kind TEXT NOT NULL CHECK (scope_kind IN ('workspace', 'project')),
          project_id TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          UNIQUE (account_id, role_id, scope_kind, project_id)
        );
        CREATE INDEX access_assignments_account ON access_assignments (account_id);

        -- Compte choisi sur un poste (profil local du poste) : donnée propre au poste, jamais un secret.
        CREATE TABLE access_local_choices (
          profile_id TEXT PRIMARY KEY,
          account_id TEXT NOT NULL REFERENCES access_accounts (id),
          chosen_at TEXT NOT NULL
        );
      `);
    },
  },
  {
    id: 'access.0002_station_settings',
    description: 'Réglages propres au poste du module access (politique « code exigé à la sélection », CH-96)',
    up(db) {
      db.exec(`
        -- Réglages du module propres à ce poste pour cet espace (clé/valeur) : donnée propre au poste, jamais
        -- répliquée ni sauvegardée au point, jamais un secret (les codes restent dans le coffre du poste).
        -- Clé 'require_code' : '1' = un code local est exigé pour choisir un compte sur ce poste.
        CREATE TABLE access_station_settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );
      `);
    },
  },
];
