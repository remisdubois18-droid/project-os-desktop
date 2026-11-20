/** Schéma du module « timesheets » (BAO-4, temps passés). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const timesheetsMigrations: Migration[] = [
  {
    id: 'timesheets.0001_init',
    description: 'Temps passés : temps saisis par élément, personne et jour, et reste à faire réestimé (propres au poste tant que le partage en équipe est en pause)',
    up(db) {
      db.exec(`
        -- Un temps saisi : élément, personne de la liste (identifiant, jamais un nom), jour, quantité dans l'unité de charge de la méthode au
        -- moment de la saisie (gardée : un temps d'une autre unité n'est ni compté ni converti). Minimisation : qui a saisi et quand, rien
        -- d'autre — aucune note libre, aucune heure de début ni de fin, aucune localisation. Une ligne par (élément, personne, jour) ; une
        -- quantité nulle retire la ligne. updated_at, updated_by : la dernière saisie de la case (colonnes déjà reconnues par l'export anonymisé).
        -- Aucune clé étrangère : les temps d'un élément supprimé restent, ne comptent plus, et reviennent
        -- à sa restauration ; ceux d'une personne retirée de la liste restent comptés, sans nom.
        CREATE TABLE timesheets_entries (
          project_id TEXT NOT NULL,
          item_id TEXT NOT NULL,
          person_id TEXT NOT NULL,
          day TEXT NOT NULL,
          quantity REAL NOT NULL CHECK (quantity > 0),
          unit TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          PRIMARY KEY (item_id, person_id, day)
        );
        CREATE INDEX timesheets_entries_project ON timesheets_entries (project_id, person_id, day);

        -- Reste à faire réestimé d'un élément (au plus une ligne par élément) : la valeur et son unité, qui a réestimé et quand. Sans
        -- ligne, le reste à faire est calculé (prévu − réalisé, jamais négatif). Retirer la réestimation supprime la ligne.
        CREATE TABLE timesheets_remaining (
          item_id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL,
          remaining REAL NOT NULL CHECK (remaining >= 0),
          unit TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE INDEX timesheets_remaining_project ON timesheets_remaining (project_id);
      `);
    },
  },
  {
    id: 'timesheets.0002_note',
    description: 'Temps passés : note facultative d’un temps (relance D-264, R-b) — une ligne de texte, 500 caractères au plus',
    up(db) {
      db.exec(`
        -- Relance D-264, étape R-b (D-264 question 5 : « Note facultative » ; D-265 question 16 : « La personne et le responsable ») : une
        -- note facultative par temps saisi (élément, personne, jour). Elle revient sur la minimisation de 0001 (« aucune note libre ») par
        -- décision du propriétaire ; 0001 n'est pas modifiée (migration livrée). Donnée personnelle : lue par la personne et par qui tient
        -- timesheets.setFor ; jamais au Journal ni dans sync_ops ; retirée de l'export anonymisé ; propre au poste comme la table.
        -- NULL : aucune note. Jamais vide (le service rend NULL une note vide après rognage).
        ALTER TABLE timesheets_entries ADD COLUMN note TEXT CHECK (note IS NULL OR length(note) BETWEEN 1 AND 500);
      `);
    },
  },
];
