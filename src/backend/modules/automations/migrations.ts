/** Schéma du module Automatisations (boutons du Kanban, T11a). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const automationsMigrations: Migration[] = [
  {
    id: 'automations.0001_buttons',
    description: 'Boutons de carte et de tableau du Kanban, interrupteur de pause du projet, exécutions',
    up(db) {
      db.exec(`
        -- Un bouton : liste fermée de gestes (texte JSON validé par le noyau, jamais exécuté comme du code). Mis de côté (archived_at), jamais supprimé.
        -- Les colonnes, modèles et étiquettes que les gestes désignent sont DANS le texte des gestes : aucune colonne *_id qui désignerait
        -- une ligne pouvant disparaître (le fichier du projet signé en ferait une référence à vérifier).
        CREATE TABLE automation_buttons (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          view_key TEXT NOT NULL,
          scope TEXT NOT NULL CHECK (scope IN ('card', 'board')),
          title TEXT NOT NULL,
          steps TEXT NOT NULL,
          paused INTEGER NOT NULL DEFAULT 0,
          archived_at TEXT,
          archived_by TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE INDEX automation_buttons_project ON automation_buttons (project_id, view_key);

        -- Interrupteur « Mettre en pause » du projet (une ligne par projet, créée au premier réglage).
        CREATE TABLE automation_settings (
          project_id TEXT PRIMARY KEY REFERENCES projects (id),
          paused INTEGER NOT NULL DEFAULT 0,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );

        -- Une exécution : ligne « réclamée » d'abord (started), bilan ensuite. Identifiant déterministe dérivé de la clé
        -- (source_kind, source_id, occurrence_on) : deux postes qui réclament la même clé convergent sur UNE ligne.
        -- occurrence_on vaut '' et non NULL (SQLite n'applique pas UNIQUE aux NULL). target_card : sans suffixe _id (la carte peut disparaître).
        CREATE TABLE automation_runs (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          source_kind TEXT NOT NULL CHECK (source_kind IN ('button', 'repeat', 'due')),
          source_id TEXT NOT NULL,
          target_card TEXT NOT NULL DEFAULT '',
          occurrence_on TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL CHECK (status IN ('started', 'done', 'partial', 'undone', 'partly_undone')),
          effects TEXT NOT NULL DEFAULT '',
          started_at TEXT NOT NULL,
          started_by TEXT NOT NULL,
          started_account TEXT NOT NULL,
          started_station TEXT NOT NULL,
          finished_at TEXT,
          undone_at TEXT,
          undone_by TEXT,
          UNIQUE (source_kind, source_id, occurrence_on)
        );
        CREATE INDEX automation_runs_project ON automation_runs (project_id, id);
      `);
    },
  },
  {
    id: 'automations.0002_due_repeats',
    description: 'Échéance qui se répète : séries et occurrences rangées',
    up(db) {
      db.exec(`
        -- Une série : l'échéance d'une carte revient (tous les N jours, semaines ou mois). Elle est portée par la carte propre du moment
        -- (target_card, sans suffixe _id : la carte peut disparaître) ; une règle retirée est mise de côté (archived_at), jamais supprimée.
        CREATE TABLE automation_due_repeats (
          series TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          view_key TEXT NOT NULL,
          target_card TEXT NOT NULL,
          -- Cadence : validée par le noyau à l'écriture et relue de façon tolérante (aucune contrainte ici : un fichier du projet valide qui porte
          -- une cadence discordante doit se tirer, la répétition est alors simplement « illisible » et ne s'exécute pas).
          unit TEXT NOT NULL,
          every INTEGER NOT NULL,
          anchor_day INTEGER NOT NULL,
          paused INTEGER NOT NULL DEFAULT 0,
          archived_at TEXT,
          archived_by TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE INDEX automation_due_repeats_project ON automation_due_repeats (project_id, target_card);

        -- Une occurrence rangée : la carte terminée, archivée telle quelle (commentaires, cases, informations), et la carte propre qui la
        -- remplace. Identifiant déterministe (celui de l'exécution) : deux postes convergent sur UNE ligne. Rien n'est jamais supprimé.
        CREATE TABLE automation_due_occurrences (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          series TEXT NOT NULL,
          card TEXT NOT NULL,
          next_card TEXT NOT NULL,
          due_on TEXT NOT NULL,
          undone INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          account TEXT NOT NULL
        );
        CREATE INDEX automation_due_occurrences_series ON automation_due_occurrences (project_id, series);
      `);
    },
  },
  {
    id: 'automations.0003_card_repeats',
    description: 'Cartes qui se répètent à l’ouverture du tableau',
    up(db) {
      db.exec(`
        -- Une répétition : une carte faite d'un modèle de carte (T5b), créée à l'ouverture du tableau quand sa date est venue. Mise de côté
        -- (archived_at), jamais supprimée. template_id : un modèle est mis de côté, jamais supprimé (colonne de la liste d'exception du fichier du
        -- projet). La colonne visée peut disparaître : target_column, sans suffixe _id, relue de façon tolérante ('' : la colonne des cartes nouvelles).
        -- Cadence sans contrainte : validée par le noyau à l'écriture, relue de façon tolérante (une cadence discordante reçue se lit « illisible »).
        CREATE TABLE automation_card_repeats (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          view_key TEXT NOT NULL,
          template_id TEXT NOT NULL,
          target_column TEXT NOT NULL DEFAULT '',
          unit TEXT NOT NULL,
          every INTEGER NOT NULL,
          first_on TEXT NOT NULL,
          due_offset INTEGER,
          paused INTEGER NOT NULL DEFAULT 0,
          archived_at TEXT,
          archived_by TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE INDEX automation_card_repeats_project ON automation_card_repeats (project_id, view_key);
      `);
    },
  },
  {
    id: 'automations.0004_barriere_jours_travail',
    description: 'Répétitions « tous les N jours de travail » (CAL-l) : barrière de version — index sans effet sur les données ; une version sans l’unité refuse l’espace',
    up(db) {
      db.exec(`
        -- Barrière de version (CAL-l, D-185) : une version qui ne connaît pas cette migration refuse d'ouvrir l'espace (WORKSPACE_TOO_NEW), d'en restaurer une
        -- sauvegarde, de lire un fichier de projet d'un poste à jour ou de rejoindre l'équipe. Elle lirait une répétition « jours de travail » (unité 'workday',
        -- rangée dans la colonne existante) comme illisible et pourrait la réécrire en « mois » sans le geste « Changer la façon de compter ».
        -- Index seul, sans table ni colonne : l'empreinte de l'état commun d'un prêt ne change pas.
        CREATE INDEX IF NOT EXISTS automation_card_repeats_unit ON automation_card_repeats (project_id, unit);
      `);
    },
  },
  {
    id: 'automations.0005_cadences_fines',
    description: 'Répétitions « chaque année », « jours choisis », « 2e mardi du mois » (D-564) : barrière de version — index sans effet sur les données',
    up(db) {
      db.exec(`
        -- Même barrière que la 0004 : une version qui ne connaît pas ces unités lirait la répétition comme illisible et ne l'exécuterait pas.
        CREATE INDEX IF NOT EXISTS automation_due_repeats_unit ON automation_due_repeats (project_id, unit);
      `);
    },
  },
];
