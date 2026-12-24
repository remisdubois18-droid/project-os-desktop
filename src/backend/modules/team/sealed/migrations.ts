/** Valeurs fermées pour leurs seuls lecteurs (D-544) : identifiants `team.09NN_nom`. */
import type { Migration } from '../../../db/migrations';

export const sealedMigrations: Migration[] = [
  {
    id: 'team.0901_sealed',
    description: 'Mode équipe : notes des temps et taux des personnes échangés fermés, avec les clés remises à leurs seuls lecteurs',
    up(db) {
      db.exec(`
        -- Échangées avec les temps du projet. Personne : celle à qui les heures appartiennent ; vide pour les taux du projet.
        -- Une clé remise à un ordinateur (device_id) par un autre (giver_id), que lui seul ouvre.
        CREATE TABLE sealed_keys (
          project_id TEXT NOT NULL,
          person_id TEXT NOT NULL,
          key_id TEXT NOT NULL,
          device_id TEXT NOT NULL,
          giver_id TEXT NOT NULL,
          wrap TEXT NOT NULL,
          PRIMARY KEY (project_id, person_id, key_id, device_id, giver_id)
        );
        CREATE TABLE sealed_notes (
          item_id TEXT NOT NULL,
          person_id TEXT NOT NULL,
          day TEXT NOT NULL,
          project_id TEXT NOT NULL,
          sealed TEXT NOT NULL,
          PRIMARY KEY (project_id, item_id, person_id, day)
        );
        CREATE TABLE sealed_rates (
          project_id TEXT NOT NULL,
          person_id TEXT NOT NULL,
          sealed TEXT NOT NULL,
          PRIMARY KEY (project_id, person_id)
        );

        -- Propres au poste. Note montrée ici (shown), et la valeur fermée dont elle vient (sealed ; NULL : aucune) ; elles restent quand les heures sont
        -- retirées, pour la note de celles qui reviendraient. due : à refermer si elle a changé, dès que le coffre est ouvert. due_note, due_at : note qui
        -- attend, et sa date.
        CREATE TABLE team_shown_notes (
          item_id TEXT NOT NULL,
          person_id TEXT NOT NULL,
          day TEXT NOT NULL,
          project_id TEXT NOT NULL,
          sealed TEXT,
          shown TEXT,
          due INTEGER NOT NULL,
          due_note TEXT,
          due_at TEXT,
          PRIMARY KEY (item_id, person_id, day)
        );
        -- Clés tirées par cet ordinateur : les seules avec lesquelles il ferme. Rien de secret ici.
        CREATE TABLE team_drawn_keys (
          key_id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL,
          person_id TEXT NOT NULL,
          device_id TEXT NOT NULL
        );
      `);
      // Notes d'avant : sans date, elles ne remplacent aucune note déjà échangée. Un Espace de travail peut ne pas avoir les temps.
      if (!db.get("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'timesheets_entries'")) return;
      db.exec(`
        INSERT INTO team_shown_notes (item_id, person_id, day, project_id, due, due_note, due_at)
          SELECT item_id, person_id, day, project_id, 1, note, '' FROM timesheets_entries WHERE note IS NOT NULL AND project_id IN (SELECT of_project FROM team_scopes WHERE closed_at IS NULL);
      `);
    },
  },
];
/** Hors d'un fichier de projet, comme les temps. */
export const SEALED_STATION_TABLES = ['sealed_keys', 'sealed_notes', 'sealed_rates', 'team_shown_notes', 'team_drawn_keys'] as const;
