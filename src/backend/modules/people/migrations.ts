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
];
