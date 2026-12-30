/** Schéma du module « resources » (BAO-5 : taux, affectations). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const resourcesMigrations: Migration[] = [
  {
    id: 'resources.0001_init',
    description: 'Taux des personnes et affectations des éléments à plusieurs personnes (propres au poste tant que le partage en équipe est en pause)',
    up(db) {
      db.exec(`
        -- Taux d'une personne de la liste des personnes : un montant par unité de charge, dans une devise (« 450 € par j »).
        -- Donnée personnelle. Rangé par identifiant de personne, jamais par un nom ; aucune clé étrangère (la liste est d'un autre
        -- module) : une personne absorbée par une fusion garde ici sa ligne tant qu'un seul taux n'est pas choisi.
        CREATE TABLE resources_rates (
          person_id TEXT PRIMARY KEY,
          amount REAL NOT NULL,
          currency TEXT NOT NULL,
          unit TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );

        -- Part (%) de la charge d'un élément donnée à une personne de la liste. Aucune clé étrangère vers items ni projects :
        -- les affectations d'un élément supprimé sont ignorées à la lecture, jamais effacées en silence.
        CREATE TABLE resources_assignments (
          project_id TEXT NOT NULL,
          item_id TEXT NOT NULL,
          person_id TEXT NOT NULL,
          percent REAL NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          PRIMARY KEY (item_id, person_id)
        );
        CREATE INDEX resources_assignments_project ON resources_assignments (project_id);

        -- Empreinte (condensat tronqué, jamais le nom) du nom d'une personne qui a un taux ou une affectation, au dernier
        -- enregistrement : elle seule permet de reconnaître, après une fusion, la personne gardée (la fusion retire la personne
        -- absorbée de la liste et fait de son nom une autre écriture de la personne gardée).
        CREATE TABLE resources_known_people (
          person_id TEXT PRIMARY KEY,
          name_key TEXT NOT NULL
        );
      `);
    },
  },
  {
    id: 'resources.0002_capacities',
    description: 'Capacité unique d’une personne de la liste, par unité de charge et par période (D-328, audit US-012) : lue par les projets et le portefeuille',
    up(db) {
      db.exec(`
        -- D-328 : remplace la capacité par projet (finance_capacities) et la capacité partagée (portfolio_capacities), rangées par nom.
        -- Rangée par identifiant de personne, jamais par un nom ; aucune clé étrangère (la liste est d'un autre module), comme les taux.
        CREATE TABLE resources_capacities (
          person_id TEXT NOT NULL,
          unit TEXT NOT NULL,
          period TEXT NOT NULL CHECK (period IN ('week', 'month')),
          capacity REAL NOT NULL CHECK (capacity >= 0),
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          PRIMARY KEY (person_id, unit, period)
        );
      `);
    },
  },
  {
    id: 'resources.0003_project_rates',
    description: 'Mode équipe (D-544) : taux des personnes d’un projet partagé, lisibles de ses responsables seulement',
    up(db) {
      db.exec(`
        -- Taux d'un projet partagé, ouverts ici pour la personne qui en est responsable ; ils voyagent fermés (sealed_rates). La liste
        -- personnelle (resources_rates) reste sur le poste. amount NULL : aucun taux, dit par un responsable. sealed : la valeur fermée
        -- d'où vient la ligne ; NULL : saisie ici, pas encore fermée. due_at : date de cette saisie, si elle a dû attendre.
        CREATE TABLE resources_project_rates (
          project_id TEXT NOT NULL,
          person_id TEXT NOT NULL,
          amount REAL,
          currency TEXT NOT NULL,
          unit TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          sealed TEXT,
          due_at TEXT,
          PRIMARY KEY (project_id, person_id)
        );
      `);
    },
  },
  {
    id: 'resources.0004_dated_rates',
    description: 'Taux datés (D-1335) : les changements du taux d’une personne, chacun avec sa date',
    up(db) {
      db.exec(`
        -- later : changements datés du taux, dans l'ordre des dates, en JSON (from, amount, currency, unit). amount, currency et unit restent le taux du
        -- début : un taux d'avant cette version vaut comme avant, sans date. Une seule ligne par personne : fusion et partage inchangés.
        ALTER TABLE resources_rates ADD COLUMN later TEXT NOT NULL DEFAULT '[]';
        ALTER TABLE resources_project_rates ADD COLUMN later TEXT NOT NULL DEFAULT '[]';
      `);
    },
  },
];
