/** Schéma du module Points d'avancement (BAO-7). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

export const reportsMigrations: Migration[] = [
  {
    id: 'reports.0001_init',
    description: 'Points d’avancement : jour, météo choisie par une personne, commentaire, cliché du projet, référence et totaux du budget lus à la création',
    up(db) {
      db.exec(`
        -- Point d'avancement d'un projet (BAO-7, D-259). Répliquée, portée projet (colonne project_id).
        -- snapshot : JSON du cliché (identifiant, référence, titre, type, catégorie d'état, échéance ; aucun champ, aucun nom).
        -- budget : JSON des totaux prévu, engagé, réalisé lus à la création, ou NULL.
        CREATE TABLE progress_reports (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          report_date TEXT NOT NULL,
          weather TEXT NOT NULL CHECK (weather IN ('good', 'watch', 'bad')),
          weather_note TEXT NOT NULL DEFAULT '',
          snapshot TEXT NOT NULL,
          baseline_id TEXT,
          budget TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          rev INTEGER NOT NULL DEFAULT 1
        );
        CREATE INDEX progress_reports_project ON progress_reports (project_id, report_date, created_at);
      `);
    },
  },
  {
    // MANDAT-AUTONOMIE, tranche l3-4b (L3.8-e, L3.8-d ; D-288) : annexe du point, à part du cliché (jamais dans `snapshot`).
    id: 'reports.0002_point_annex',
    description: 'Annexe d’un point d’avancement : éditions diffusées et pièces ajoutées après le point, en ajout seul, sans aucun nom',
    up(db) {
      db.exec(`
        -- annex : JSON { editions, addedPieces } ou NULL (point sans édition ni pièce ajoutée). Éditions : document, version, nom du
        -- fichier, empreinte, taille et date de la version ; pièces : identifiant, référence, titre, version. Aucun nom de personne.
        ALTER TABLE progress_reports ADD COLUMN annex TEXT;
      `);
    },
  },
  {
    // MANDAT-AUTONOMIE, tranche b3-editeur (choix provisoire de la coordination, question 1 de b3-notes ; D-288) : choix du
    // diaporama d'un point gardés avec lui, à part du cliché (jamais dans `snapshot`).
    id: 'reports.0003_deck_choices',
    description: 'Choix du diaporama d’un point d’avancement (notes de l’orateur, provenance, frise des jalons, images), gardés avec le point',
    up(db) {
      db.exec(`
        -- deck : JSON des choix « Notes et images du diaporama… » (schéma reportDeckOptionsSchema), ou NULL (aucun choix gardé).
        ALTER TABLE progress_reports ADD COLUMN deck TEXT;
      `);
    },
  },
  {
    // Audit du 2026-12-11, DATA-03 (D-326) : un point supprimé passe par la corbeille commune, restaurable avec son contenu.
    id: 'reports.0004_trash',
    description: 'Points d’avancement supprimés gardés en corbeille (date et auteur de la suppression), restaurables',
    up(db) {
      db.exec(`
        ALTER TABLE progress_reports ADD COLUMN deleted_at TEXT;
        ALTER TABLE progress_reports ADD COLUMN deleted_by TEXT;
      `);
    },
  },
  {
    // Une suppression définitive laissait au cliché la prochaine action et la prochaine réunion effacées, avec leur titre.
    id: 'reports.0005_purged_next',
    description: 'Points d’avancement déjà gardés : prochaine action et prochaine réunion effacées définitivement retirées du cliché',
    up(db) {
      const purged = (id: unknown) =>
        typeof id === 'string' &&
        db.get('SELECT 1 FROM items WHERE id = ?', id) === undefined &&
        db.get(`SELECT 1 FROM events WHERE entity_id = ? AND data LIKE '{"purged":"%' LIMIT 1`, id) !== undefined;
      for (const r of db.all<{ id: string; snapshot: string }>('SELECT id, snapshot FROM progress_reports ORDER BY id')) {
        let kept: { frozen?: Record<string, { id?: unknown } | null> | null } | null;
        try {
          kept = JSON.parse(r.snapshot);
        } catch {
          continue;
        }
        const frozen = kept?.frozen;
        if (!frozen) continue;
        const gone = ['nextAction', 'nextMeeting'].filter((k) => purged(frozen[k]?.id));
        if (gone.length === 0) continue;
        for (const k of gone) frozen[k] = null;
        db.run('UPDATE progress_reports SET snapshot = ? WHERE id = ?', JSON.stringify(kept), r.id);
      }
    },
  },
];
