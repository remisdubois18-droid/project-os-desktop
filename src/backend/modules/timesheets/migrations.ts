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
  {
    id: 'timesheets.0003_visas',
    description: 'Temps passés : validation des temps au choix par projet (relance D-264, R-c) — réglage du projet et visas ou refus par personne et période',
    up(db) {
      db.exec(`
        -- Relance D-264, étape R-c (D-264 question 3 : « Pas de validation et visa » ; D-265 questions 19 et 20). Propres au poste comme les
        -- temps (ni répliquées, ni dans le fichier d'un projet). Aucune clé étrangère, comme 0001.
        -- Réglage d'un projet : sans ligne, « Pas de validation » (aucun projet existant ne change). updated_by : nom déjà reconnu par
        -- l'export anonymisé.
        CREATE TABLE timesheets_review_settings (
          project_id TEXT PRIMARY KEY,
          mode TEXT NOT NULL CHECK (mode IN ('none', 'visa')),
          period TEXT NOT NULL CHECK (period IN ('week', 'month', 'quarter', 'semester')),
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );

        -- Visa (approved) ou refus (refused, avec un motif obligatoire d'une ligne, 1 à 500 caractères) d'une personne de la liste (par
        -- son identifiant) sur une période finie. La trace (qui, quand) est ici et jamais au Journal du projet (constat B2). Clé : projet,
        -- personne, bornes ; deux périodes d'une même personne dans un projet ne se chevauchent jamais (m5, déclencheurs ci-dessous).
        -- reason : donnée personnelle, retirée de l'export anonymisé ; created_by : nom déjà reconnu par l'export anonymisé.
        CREATE TABLE timesheets_visas (
          project_id TEXT NOT NULL,
          person_id TEXT NOT NULL,
          period_start TEXT NOT NULL,
          period_end TEXT NOT NULL CHECK (period_end >= period_start),
          state TEXT NOT NULL CHECK (state IN ('approved', 'refused')),
          reason TEXT CHECK ((state = 'refused' AND reason IS NOT NULL AND length(reason) BETWEEN 1 AND 500) OR (state = 'approved' AND reason IS NULL)),
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          PRIMARY KEY (project_id, person_id, period_start, period_end)
        );
        CREATE INDEX timesheets_visas_person ON timesheets_visas (person_id);
        CREATE TRIGGER timesheets_visas_no_overlap_insert BEFORE INSERT ON timesheets_visas
        WHEN EXISTS (SELECT 1 FROM timesheets_visas v WHERE v.project_id = NEW.project_id AND v.person_id = NEW.person_id
          AND v.period_start <= NEW.period_end AND NEW.period_start <= v.period_end)
        BEGIN SELECT RAISE(ABORT, 'timesheets_visas: chevauchement de deux périodes d''une même personne'); END;
        CREATE TRIGGER timesheets_visas_no_overlap_update BEFORE UPDATE OF project_id, person_id, period_start, period_end ON timesheets_visas
        WHEN EXISTS (SELECT 1 FROM timesheets_visas v WHERE v.rowid <> OLD.rowid AND v.project_id = NEW.project_id AND v.person_id = NEW.person_id
          AND v.period_start <= NEW.period_end AND NEW.period_start <= v.period_end)
        BEGIN SELECT RAISE(ABORT, 'timesheets_visas: chevauchement de deux périodes d''une même personne'); END;
      `);
    },
  },
  {
    id: 'timesheets.0004_visa_author',
    description: 'Temps passés : compte de l’auteur d’un visa ou d’un refus (relance 9, C1) — en équipe, un visa de ses propres temps ne vaut jamais',
    up(db) {
      db.exec(`
        -- Relance 9 (contre-relecture de niveau 3, C1) : le compte qui a posé le visa ou le refus (created_by ne garde qu'un nom). En
        -- équipe, une ligne posée par le compte lié à la personne visée ne compte pas, à la lecture comme au verrou. NULL : ligne posée
        -- avant cette migration (le nom de created_by décide alors). 0003 n'est pas modifiée (migration livrée). Nom de colonne déjà
        -- reconnu par l'export anonymisé comme un identifiant de compte (suffixe account_id).
        ALTER TABLE timesheets_visas ADD COLUMN created_by_account_id TEXT;
      `);
    },
  },
  {
    id: 'timesheets.0005_drop_visa_author_account',
    description: 'Restes du mode équipe (D-460, suite de D-428) : la V1 est individuelle ; le compte de l’auteur d’un visa, jamais lu, est retiré',
    up(db) {
      // Colonne écrite sans jamais être lue depuis D-313 : `created_by` garde le nom de l'auteur. Aucun index, déclencheur ni contrainte ne
      // la cite (les déclencheurs de chevauchement ne lisent que le projet, la personne et les bornes).
      db.exec(`ALTER TABLE timesheets_visas DROP COLUMN created_by_account_id;`);
    },
  },
  {
    id: 'timesheets.0006_visa_covered',
    description: 'Mode équipe (D-539) : un visa garde les quantités qu’il a validées, pour dire si des temps saisis sans être connus de son auteur les changent',
    up(db) {
      // JSON : identifiant d'élément et unité → quantité visée. Vide : visa posé avant cette colonne, ou refus ; il vaut tel quel.
      db.exec('ALTER TABLE timesheets_visas ADD COLUMN covered TEXT CHECK (covered IS NULL OR json_valid(covered));');
    },
  },
];
