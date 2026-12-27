/** Schéma du module « people » (RES-PERS, liste des personnes). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const peopleMigrations: Migration[] = [
  {
    id: 'people.0001_init',
    description: 'Liste des personnes de l’espace et leurs autres écritures (propres au poste tant que le partage en équipe est en pause)',
    up(db) {
      db.exec(`
        -- Une personne : un nom, un compte lié facultatif. Minimisation : aucune autre donnée personnelle. Le nom est unique à l'écriture
        -- exacte (espaces de bord retirés avant l'écriture) ; un compte n'est lié qu'à une personne.
        CREATE TABLE people (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          account_id TEXT,
          created_at TEXT NOT NULL
        );
        CREATE UNIQUE INDEX people_name ON people (name);
        CREATE UNIQUE INDEX people_account ON people (account_id) WHERE account_id IS NOT NULL;

        -- Autre écriture du nom d'une personne, posée par une fusion confirmée : qui a confirmé, et quand. Une écriture ne désigne qu'une
        -- personne (clé primaire). Aucune clé étrangère : retirer une personne retire ses alias dans la même transaction.
        CREATE TABLE people_aliases (
          alias TEXT PRIMARY KEY,
          person_id TEXT NOT NULL,
          position INTEGER NOT NULL,
          confirmed_at TEXT NOT NULL,
          confirmed_by TEXT NOT NULL
        );
        CREATE INDEX people_aliases_person ON people_aliases (person_id, position);
      `);
    },
  },
  {
    id: 'people.0002_distinct',
    description: 'Refus mémorisés de la liste des personnes : paires de noms dites « deux personnes différentes » (propres au poste)',
    up(db) {
      db.exec(`
        -- RES-PERS2 : un refus (« ce sont deux personnes différentes ») pour deux noms écrits ainsi, dans l'ordre des propositions de fusion
        -- (alphabétique français, espaces de bord retirés avant l'écriture) ; qui a décidé, et quand. Jamais une fusion : aucune clé vers
        -- people ni people_aliases, un refus ne suit ni un renommage ni un retrait.
        CREATE TABLE people_distinct (
          name_a TEXT NOT NULL,
          name_b TEXT NOT NULL,
          decided_at TEXT NOT NULL,
          decided_by TEXT NOT NULL,
          PRIMARY KEY (name_a, name_b)
        );
      `);
    },
  },
  {
    id: 'people.0003_account_links',
    description: 'Historique du lien entre une personne de la liste et un compte : qui l’a posé ou retiré, et quand (propre au poste)',
    up(db) {
      db.exec(`
        -- EQUIPE-DROITS 5 (D-274, réponse 27) : une ligne par lien posé (linked = 1) ou retiré (linked = 0). Minimisation : la personne, le
        -- compte relié, le compte auteur (identifiants seuls, aucun nom recopié) et la date ; id : ordre des lignes. Aucune clé étrangère :
        -- retirer une personne efface ses lignes dans la même transaction ; 20 lignes par personne au plus (bornées à l'écriture).
        CREATE TABLE people_account_links (
          id INTEGER PRIMARY KEY,
          person_id TEXT NOT NULL,
          account_id TEXT NOT NULL,
          by_account_id TEXT NOT NULL,
          changed_at TEXT NOT NULL,
          linked INTEGER NOT NULL CHECK (linked IN (0, 1))
        );
        CREATE INDEX people_account_links_person ON people_account_links (person_id, id);
      `);
    },
  },
  {
    id: 'people.0004_drop_account_links',
    description: 'Audit du 2026-12-11 (D-313) : la V1 est individuelle ; le lien personne-compte et son historique sont retirés',
    up(db) {
      db.exec(`
        UPDATE people SET account_id = NULL;
        DROP TABLE IF EXISTS people_account_links;
      `);
    },
  },
  {
    id: 'people.0005_me',
    description: 'Fiches de personnes uniques (D-319) : la fiche « moi » de ce poste, dont « Mon travail » lit les éléments',
    up(db) {
      db.exec(`
        -- Une fiche au plus porte la marque (index unique partiel) ; la marque suit la fiche quand elle est renommée.
        ALTER TABLE people ADD COLUMN me INTEGER NOT NULL DEFAULT 0 CHECK (me IN (0, 1));
        CREATE UNIQUE INDEX people_me ON people (me) WHERE me = 1;
      `);
    },
  },
  {
    id: 'people.0006_drop_account',
    description: 'Constat RCD-11 (audit du 21/12/2026) : colonne de compte retirée, vide depuis people.0004 et jamais lue',
    up(db) {
      db.exec(`
        DROP INDEX IF EXISTS people_account;
        ALTER TABLE people DROP COLUMN account_id;
      `);
    },
  },
  {
    id: 'people.0007_team',
    description: 'Mode équipe (D-539) : fiche fusionnée derrière une autre écriture, personnes citées dans un projet partagé, dernier nom suivi d’un membre',
    up(db) {
      db.exec(`
        -- Vide : l'écriture ne vient pas d'une fiche inscrite. L'identifiant seul : ce qui cite encore la fiche fusionnée se lit sous la fiche gardée.
        ALTER TABLE people_aliases ADD COLUMN absorbed_id TEXT;
        -- Dernier nom que les projets de ce poste ont suivi ; vide : fiche de cette seule liste, que rien de reçu ne change. Ne part pas.
        ALTER TABLE people ADD COLUMN followed TEXT;
        -- Nom et capacité des personnes citées par les temps d'un projet partagé : ils voyagent avec ce projet seul.
        CREATE TABLE people_cited (
          project_id TEXT NOT NULL,
          person_id TEXT NOT NULL,
          name TEXT NOT NULL,
          capacities TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(capacities)),
          PRIMARY KEY (project_id, person_id)
        );
        CREATE INDEX people_cited_person ON people_cited (person_id);
      `);
    },
  },
  {
    id: 'people.0008_came_with',
    description: 'Liste des personnes : avec quelle fiche fusionnée une autre écriture est arrivée, pour la rendre avec elle',
    up(db) {
      db.exec(`
        -- '' : ancien nom de la personne ; sinon le nom de la fiche fusionnée (cette écriture même, ou celle qu'elle a suivie). Vide : inconnu.
        ALTER TABLE people_aliases ADD COLUMN came_with TEXT;
      `);
    },
  },
  {
    id: 'people.0009_profiles',
    description: 'Profils à pourvoir et compétences (D-728, D-729) : fiche qui n’est encore personne, mots qui disent ce qu’une personne sait faire',
    up(db) {
      db.exec(`
        ALTER TABLE people ADD COLUMN profile INTEGER NOT NULL DEFAULT 0 CHECK (profile IN (0, 1));
        -- Demandées par un profil, ou notées pour une personne. Aucune clé étrangère : elles partent avec la fiche, dans la même transaction.
        CREATE TABLE people_skills (
          person_id TEXT NOT NULL,
          skill TEXT NOT NULL,
          PRIMARY KEY (person_id, skill)
        );
      `);
    },
  },
];
