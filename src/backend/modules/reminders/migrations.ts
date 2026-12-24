/** Schéma du module « reminders » (D-602). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const remindersMigrations: Migration[] = [
  {
    id: 'reminders.0001_personal',
    description: 'Rappels posés par la personne, à une date et une heure ou avant une échéance',
    up(db) {
      db.exec(`
        -- Un rappel : instant choisi (remind_at) ou jours avant l'échéance (days_before, time_of_day), jamais les deux.
        -- notified_for : moment déjà signalé (instant choisi, ou jour et heure du poste pour une échéance : un changement de fuseau n'y touche pas) ; un autre instant (rappel reporté, échéance déplacée) est signalé de nouveau.
        CREATE TABLE personal_reminders (
          id TEXT PRIMARY KEY,
          project_id TEXT,
          item_id TEXT,
          note TEXT NOT NULL,
          remind_at TEXT,
          days_before INTEGER,
          time_of_day TEXT,
          notified_for TEXT,
          rev INTEGER NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          CHECK ((remind_at IS NULL) <> (days_before IS NULL)),
          CHECK ((days_before IS NULL) = (time_of_day IS NULL)),
          CHECK ((item_id IS NULL) = (project_id IS NULL)),
          CHECK (item_id IS NOT NULL OR (note <> '' AND remind_at IS NOT NULL))
        );
        CREATE INDEX personal_reminders_item ON personal_reminders (item_id);
        CREATE INDEX personal_reminders_project ON personal_reminders (project_id);
      `);
    },
  },
];
