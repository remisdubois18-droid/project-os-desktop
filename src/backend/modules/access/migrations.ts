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
  {
    id: 'access.0003_sharing_roles',
    description: 'Rôles système du partage simple d’un projet (P1a) : Lecture, Modification, Propriétaire, à identifiants fixes',
    up(db) {
      // Lignes identiques sur tous les postes (identifiants et dates fixes, aucun identifiant tiré au sort) : insertion
      // idempotente, rien à rejouer. Contenu gelé ici (`SHARING_ROLE_PERMISSIONS` de `core/access/sharing.ts` le reflète).
      const ws = '"scope":{"kind":"workspace"}';
      const reads = `{"grant":{"kind":"nature","nature":"read"},${ws}}`;
      const writes = `{"grant":{"kind":"nature","nature":"write"},${ws}}`;
      const share = (m: string) => `{"grant":{"kind":"capability","method":"${m}"},${ws}}`;
      const rows: [string, string, string, string][] = [
        ['systeme-lecture', 'Partage : Lecture', 'Voir tout le projet, sans rien modifier. Rôle système.', `[${reads}]`],
        ['systeme-modification', 'Partage : Modification', 'Tout le projet, sauf la gestion de la liste des accès et le changement de propriétaire. Rôle système.', `[${reads},${writes}]`],
        [
          'systeme-proprietaire',
          'Partage : Propriétaire',
          'Modification, plus la gestion de la liste des accès et le changement de propriétaire. Rôle système.',
          `[${reads},${writes},${share('access.projectShares')},${share('access.shareProject')},${share('access.transferProjectOwner')}]`,
        ],
      ];
      for (const [id, name, description, permissions] of rows) {
        db.run(
          `INSERT OR IGNORE INTO access_roles (id, name, description, permissions, from_preset, created_at, created_by, updated_at, updated_by, rev)
           VALUES (?, ?, ?, ?, NULL, '2026-10-25T00:00:00.000Z', 'système', '2026-10-25T00:00:00.000Z', 'système', 1)`,
          id,
          name,
          description,
          permissions,
        );
      }
    },
  },
  {
    id: 'access.0004_manager',
    description: 'Responsable (N+1) d’un compte (P1b) : colonne additive, vide pour tous les comptes existants',
    up(db) {
      // Aucune clé étrangère : un compte reçu avant son responsable (réplication) ne doit pas échouer ; les cycles et les
      // comptes inconnus sont refusés par `access.updateAccount`, et le calcul des lectures dérivées ignore un lien orphelin.
      db.exec(`ALTER TABLE access_accounts ADD COLUMN manager_id TEXT;`);
    },
  },
  {
    id: 'access.0005_profiles',
    description: 'Droits simples (S3a-1b) : colonne du réglage d’un profil sur un rôle ; profils de base des rôles système Lecture et Modification ; rôle système « Partage : Suppression »',
    up(db) {
      // Déterministe et rejouable (étude S0-D6 : cette migration repasse sur chaque copie servie par un point d'avant, donc
      // sur des lignes système qui portent encore leurs permissions d'avant) : rien ne varie d'une base à l'autre —
      // identifiants, date et révision fixes, aucune heure du poste, aucun identifiant tiré au sort, rien qui dépende d'un
      // choix de l'administrateur. Aucun profil d'exemple n'est créé ici (D-277 : un geste les ajoute).
      // Contenu gelé ici ; `BASE_PROFILES` de `core/access/profiles.ts` le reflète (un essai compare les deux). Les droits des
      // trois rôles système ne sont de toute façon jamais lus dans leur ligne (`profileOfRole`) : la colonne les montre.
      const profile = (cells: string) => `{"format":"project-os/access-profile","version":1,"cells":{${cells}}}`;
      const every = (right: string) => ['pilotage', 'taches', 'risques', 'decisions', 'budget', 'temps', 'reunions', 'documents', 'autres'].map((r) => `"${r}":"${right}"`).join(',');
      // Colonne nulle pour tout rôle d'avant (ses permissions enregistrées font foi). Gardée : rejouer la migration ne casse rien.
      const present = db.all<{ name: string }>('PRAGMA table_info(access_roles)').some((c) => c.name === 'profile');
      if (!present) db.exec(`ALTER TABLE access_roles ADD COLUMN profile TEXT;`);
      // Rôles système d'avant : profil de base, permissions vidées (S0-D6, (e) et (b)). Date et révision de la ligne inchangées.
      db.run(`UPDATE access_roles SET profile = ?, permissions = '[]' WHERE id = 'systeme-lecture'`, profile(''));
      db.run(`UPDATE access_roles SET profile = ?, permissions = '[]' WHERE id = 'systeme-modification'`, profile(every('edit')));
      // « Partage : Suppression » : ligne à identifiant fixe, créée même si un rôle libre porte déjà ce nom (le nom n'est pas
      // une clé de la table) ; déjà là (rejeu, ou ligne servie par un point à jour) : remise au même contenu.
      db.run(
        `INSERT OR IGNORE INTO access_roles (id, name, description, permissions, from_preset, created_at, created_by, updated_at, updated_by, rev, profile)
         VALUES ('systeme-suppression', 'Partage : Suppression', 'Tout le projet, suppression comprise, sauf la gestion de la liste des accès et le changement de propriétaire. Rôle système.', '[]', NULL, '2026-12-02T00:00:00.000Z', 'système', '2026-12-02T00:00:00.000Z', 'système', 1, ?)`,
        profile(every('delete')),
      );
      db.run(`UPDATE access_roles SET profile = ?, permissions = '[]' WHERE id = 'systeme-suppression'`, profile(every('delete')));
    },
  },
];
