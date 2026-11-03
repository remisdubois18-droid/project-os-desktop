/** Schéma du module Règles automatiques (T12). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const rulesMigrations: Migration[] = [
  {
    id: 'rules.0001_init',
    description: 'Règles automatiques « Quand… alors… » du Kanban et leurs exécutions',
    up(db) {
      db.exec(`
        -- Une règle : liste fermée (déclencheur, conditions, actions) en texte JSON validé par le noyau, jamais exécuté comme du code. Mise de côté
        -- (archived_at), jamais supprimée. Les colonnes et étiquettes que la règle désigne sont DANS le texte : aucune colonne *_id qui désignerait
        -- une ligne pouvant disparaître (le fichier du projet signé en ferait une référence à vérifier) ; elles sont revérifiées à chaque lecture.
        CREATE TABLE automation_rules (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          view_key TEXT NOT NULL,
          name TEXT NOT NULL DEFAULT '',
          spec TEXT NOT NULL,
          position INTEGER NOT NULL,
          enabled INTEGER NOT NULL DEFAULT 1,
          archived_at TEXT,
          archived_by TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE INDEX automation_rules_project ON automation_rules (project_id, view_key, position);

        -- Une exécution d'une règle sur une carte (démarrée, faite, partielle, ou sautée avec sa raison de la liste fermée). C'est ce qui sert à compter
        -- l'heure écoulée (plafond). rule et card : sans suffixe _id (la règle est mise de côté, la carte peut disparaître). Aucune ligne n'est supprimée.
        CREATE TABLE rule_runs (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          rule TEXT NOT NULL,
          card TEXT NOT NULL,
          status TEXT NOT NULL CHECK (status IN ('started', 'done', 'partial', 'skipped')),
          reason TEXT NOT NULL DEFAULT '',
          started_at TEXT NOT NULL,
          started_by TEXT NOT NULL,
          started_station TEXT NOT NULL,
          finished_at TEXT
        );
        CREATE INDEX rule_runs_project ON rule_runs (project_id, started_at);
      `);
    },
  },
  {
    id: 'rules.0002_cap',
    description: 'Plafond d’actions de règles par heure et par projet, réglable (10 à 500)',
    up(db) {
      db.exec(`
        -- Une ligne par projet, créée au premier réglage (sans ligne : 100 par heure). Valeur absolue : régler deux fois la même valeur donne le même état.
        -- Les bornes (10 à 500) sont jugées par le noyau à l'écriture ; la lecture est tolérante (une valeur discordante reçue d'un fichier se lit « 100 »).
        CREATE TABLE rule_settings (
          project_id TEXT PRIMARY KEY REFERENCES projects (id),
          max_runs_per_hour INTEGER NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
      `);
    },
  },
  {
    id: 'rules.0003_due_markers',
    description: 'Marques des règles d’échéance : une règle n’agit qu’une fois par carte et par échéance',
    up(db) {
      db.exec(`
        -- Une marque = « la règle a agi sur la carte pour cette échéance » (clé = échéance de la carte + seuil). Clé primaire sur les trois : la réclamer deux fois
        -- est refusé, ici comme chez un autre poste. Ni auteur ni heure : deux postes qui réclament la même marque avant de se recevoir gardent la même ligne
        -- (concordance à l'octet) ; qui a agi et quand se lit dans rule_runs. rule et card : sans suffixe _id (la règle est mise de côté, la carte peut disparaître ;
        -- le fichier du projet signé n'en ferait pas une référence à vérifier). Aucune ligne n'est supprimée.
        CREATE TABLE rule_fired (
          project_id TEXT NOT NULL REFERENCES projects (id),
          rule TEXT NOT NULL,
          card TEXT NOT NULL,
          fire_key TEXT NOT NULL,
          PRIMARY KEY (rule, card, fire_key)
        );
        CREATE INDEX rule_fired_project ON rule_fired (project_id);
      `);
    },
  },
];
