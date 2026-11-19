/** Schéma du module « activity » (BAO-21, marque « vu » de « Pour vous »). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const activityMigrations: Migration[] = [
  {
    id: 'activity.0001_seen',
    description: 'Marque « vu jusqu’ici » de « Pour vous », propre au poste et au compte',
    up(db) {
      db.exec(`
        -- Une ligne par compte de ce poste (« local » hors équipe, identifiant du compte en équipe) : le numéro d'ordre du dernier
        -- événement d'historique vu. Minimisation : aucun nom, aucun texte. Propre au poste (le numéro d'ordre l'est aussi).
        CREATE TABLE activity_seen (
          account_key TEXT PRIMARY KEY,
          seq INTEGER NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);
    },
  },
];
