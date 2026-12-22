/** Schéma du module « trash » (D-326). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const trashMigrations: Migration[] = [
  {
    id: 'trash.0001_purges',
    description: 'Suppressions définitives de la corbeille : trace minimale (qui, quand, quel projet, combien), sans aucun contenu effacé',
    up(db) {
      db.exec(`
        -- Une suppression définitive (trash.purge, trash.empty). Trace minimale : ni titre, ni référence, ni identifiant d'objet effacé.
        -- Les événements du journal effacés citent cette ligne (events.data = {"purged": id}).
        CREATE TABLE trash_purges (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          at TEXT NOT NULL,
          by TEXT NOT NULL,
          counts TEXT NOT NULL,
          events INTEGER NOT NULL
        );
        CREATE INDEX trash_purges_project ON trash_purges (project_id, at);

        -- Une suppression définitive se dit, elle ne se défait pas.
        CREATE TRIGGER trash_purges_no_update BEFORE UPDATE ON trash_purges
        BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: suppressions définitives en ajout seul'); END;
        CREATE TRIGGER trash_purges_no_delete BEFORE DELETE ON trash_purges
        BEGIN SELECT RAISE(ABORT, 'IMMUTABLE: suppressions définitives en ajout seul'); END;
      `);
    },
  },
  {
    id: 'trash.0002_pending_files',
    description: 'Effacement d’un projet : fichiers encore à retirer du disque (reprise après un arrêt)',
    up(db) {
      db.exec(`
        -- Fichiers d'un projet effacé, notés dans la transaction de l'effacement et retirés de la liste une fois partis du disque.
        -- Propre au poste, vide en temps normal. erased_id : identifiant du projet effacé (un projet revenu entre-temps garde ses fichiers).
        CREATE TABLE trash_pending_files (
          purge_id TEXT NOT NULL,
          erased_id TEXT NOT NULL,
          kind TEXT NOT NULL CHECK (kind IN ('file', 'dir', 'content')),
          path TEXT NOT NULL,
          PRIMARY KEY (purge_id, kind, path)
        );
      `);
    },
  },
];
