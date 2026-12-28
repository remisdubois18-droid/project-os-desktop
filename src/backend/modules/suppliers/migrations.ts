/** Schéma du module « suppliers » (D-786). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const suppliersMigrations: Migration[] = [
  {
    id: 'suppliers.0001_annuaire',
    description: 'Annuaire des fournisseurs, commun à tous les projets (D-786)',
    up(db) {
      db.exec(`
        -- Le nom n'est pas unique dans la base : dans une équipe, deux ordinateurs peuvent créer la même fiche. La page propose alors de les réunir.
        CREATE TABLE suppliers_cards (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          other_names TEXT NOT NULL,
          contact TEXT NOT NULL,
          phone TEXT NOT NULL,
          email TEXT NOT NULL,
          address TEXT NOT NULL,
          notes TEXT NOT NULL,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          rev INTEGER NOT NULL DEFAULT 1
        );
      `);
    },
  },
];
