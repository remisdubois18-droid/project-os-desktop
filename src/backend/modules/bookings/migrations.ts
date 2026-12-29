/** Schéma du module « bookings » (D-806, D-807). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const bookingsMigrations: Migration[] = [
  {
    id: 'bookings.0001_materiel_et_salles',
    description: 'Matériel et salles communs à tous les projets, et leurs réservations (D-806, D-807)',
    up(db) {
      db.exec(`
        -- material_id : l'objet reçu d'une commande que l'on partage, s'il y en a un ; il est d'un autre module, sans clé étrangère.
        CREATE TABLE bookings_things (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          kind TEXT NOT NULL CHECK (kind IN ('room', 'equipment')),
          place TEXT NOT NULL,
          count INTEGER NOT NULL CHECK (count >= 1),
          notes TEXT NOT NULL,
          material_id TEXT,
          retired_at TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          rev INTEGER NOT NULL DEFAULT 1
        );

        -- start_at, end_at : AAAA-MM-JJTHH:MM, à l'heure du lieu ; la fin n'est pas comprise. Aucune clé vers projects ni items : dans une
        -- équipe, une réservation se voit aussi chez qui n'a pas le projet.
        CREATE TABLE bookings_slots (
          id TEXT PRIMARY KEY,
          thing_id TEXT NOT NULL REFERENCES bookings_things (id),
          project_id TEXT,
          item_id TEXT,
          start_at TEXT NOT NULL,
          end_at TEXT NOT NULL CHECK (end_at > start_at),
          quantity INTEGER NOT NULL CHECK (quantity >= 1),
          label TEXT NOT NULL,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          rev INTEGER NOT NULL DEFAULT 1
        );
        CREATE INDEX bookings_slots_thing ON bookings_slots (thing_id, end_at);
        CREATE INDEX bookings_slots_project ON bookings_slots (project_id);
        CREATE INDEX bookings_slots_item ON bookings_slots (item_id);
      `);
    },
  },
  {
    id: 'bookings.0002_reservations_qui_se_repetent',
    description: 'Réservations faites en une fois, chaque semaine ou pour une série de réunions (D-820)',
    up(db) {
      db.exec(`
        -- series_id : lien entre les réservations faites en une fois ; sans REFERENCES, la première peut être annulée.
        ALTER TABLE bookings_slots ADD COLUMN series_id TEXT;
        CREATE INDEX bookings_slots_series ON bookings_slots (series_id) WHERE series_id IS NOT NULL;
      `);
    },
  },
  {
    id: 'bookings.0003_auteur_stable',
    description: 'Identité stable de qui a réservé, pour ne plus se fier au nom affiché (D-855, EQ-3)',
    up(db) {
      db.exec(`
        -- created_by_member : identifiant de membre de l'équipe, le même sur tous les ordinateurs. Vide pour une réservation d'avant cette
        -- version ou faite hors équipe ; on retombe alors sur le nom. Deux personnes homonymes ne peuvent plus annuler la réservation l'une de
        -- l'autre, ni masquer leurs propres conflits en se renommant.
        ALTER TABLE bookings_slots ADD COLUMN created_by_member TEXT;
      `);
    },
  },
  {
    id: 'bookings.0004_avis_annulation',
    description: 'Avis à l’auteur d’une réservation annulée par un autre membre (D-891, EQ-6)',
    up(db) {
      db.exec(`
        -- Avis partagé, écrit par qui annule la réservation d'un autre, lu par l'auteur de la réservation (for_member, identité stable) sur son
        -- ordinateur. La réservation effacée ne lui reviendrait pas autrement, surtout sans projet (son Journal ne se partage pas). « J'ai vu »
        -- l'efface pour tous (DELETE).
        CREATE TABLE booking_cancel_notices (
          id TEXT PRIMARY KEY,
          booking_id TEXT NOT NULL,
          for_member TEXT NOT NULL,
          by_name TEXT NOT NULL,
          title TEXT NOT NULL,
          span TEXT NOT NULL,
          at TEXT NOT NULL
        );
        CREATE INDEX booking_cancel_notices_for ON booking_cancel_notices (for_member);
      `);
    },
  },
];
