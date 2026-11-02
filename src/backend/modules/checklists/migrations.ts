/** Schéma du module Listes à cocher. Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';

/**
 * COPIE FIGÉE de `defaultListId` (src/core/domain/checklist-lists.ts, T7a) : la migration ne doit jamais changer, même si la
 * fonction du noyau évolue. Ne la modifie jamais ; l'essai `t7-migration.test.ts` vérifie qu'elle est égale à celle du noyau.
 */
export function frozenDefaultListId(itemId: string): string {
  const mix = (text: string, seed: number): number => {
    let h = seed >>> 0;
    for (let i = 0; i < text.length; i++) {
      h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
      h ^= h >>> 15;
      h = Math.imul(h, 0x85ebca6b) >>> 0;
    }
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35) >>> 0;
    h ^= h >>> 16;
    return h >>> 0;
  };
  const words = [0x811c9dc5, 0x9e3779b1, 0x85ebca77, 0xc2b2ae3d].map((seed) => mix(itemId, seed));
  const hex = words.map((w) => w.toString(16).padStart(8, '0')).join('');
  const variant = ((parseInt(hex[16]!, 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export const checklistsMigrations: Migration[] = [
  {
    id: 'checklists.0001_init',
    description: 'Listes à cocher : cases libres d’une action',
    up(db) {
      db.exec(`
        -- Case d'une action (élément de trait « action »). project_id est dénormalisé (portée de réplication projet).
        CREATE TABLE checklist_items (
          id TEXT PRIMARY KEY,
          item_id TEXT NOT NULL REFERENCES items (id),
          project_id TEXT NOT NULL REFERENCES projects (id),
          position INTEGER NOT NULL,
          text TEXT NOT NULL,
          done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1)),
          done_at TEXT,
          done_by TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE INDEX checklist_items_item ON checklist_items (item_id, position);
        CREATE INDEX checklist_items_project ON checklist_items (project_id);
      `);
    },
  },
  {
    id: 'checklists.0002_lists',
    description: 'Listes à cocher : plusieurs listes titrées par carte (table checklist_lists, colonne list_id)',
    up(db) {
      db.exec(`
        -- Liste d'une carte (T7a). Déclarée répliquée de portée projet comme checklist_items.
        CREATE TABLE checklist_lists (
          id TEXT PRIMARY KEY,
          item_id TEXT NOT NULL REFERENCES items (id),
          project_id TEXT NOT NULL REFERENCES projects (id),
          position INTEGER NOT NULL,
          title TEXT NOT NULL,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE INDEX checklist_lists_item ON checklist_lists (item_id, position);
        CREATE INDEX checklist_lists_project ON checklist_lists (project_id);
        ALTER TABLE checklist_items ADD COLUMN list_id TEXT;
        CREATE INDEX checklist_items_list ON checklist_items (list_id, position);
      `);
      // Les cases déjà écrites rejoignent une liste « Liste à cocher » par carte : lignes entièrement déterministes
      // (identifiant dérivé de la carte, acteur et titre constants, dates recopiées de la plus ancienne case).
      const cards = db.all<{ item_id: string; project_id: string; at: string }>(
        'SELECT item_id, project_id, MIN(created_at) AS at FROM checklist_items GROUP BY item_id, project_id ORDER BY item_id',
      );
      for (const c of cards) {
        const id = frozenDefaultListId(c.item_id);
        db.run(
          `INSERT INTO checklist_lists (id, item_id, project_id, position, title, created_at, created_by, updated_at, updated_by)
           VALUES (?, ?, ?, 0, 'Liste à cocher', ?, 'Liste à cocher', ?, 'Liste à cocher')`,
          id, c.item_id, c.project_id, c.at, c.at,
        );
        db.run('UPDATE checklist_items SET list_id = ? WHERE item_id = ?', id, c.item_id);
      }
    },
  },
  {
    id: 'checklists.0003_case_details',
    description: 'Listes à cocher : responsable, échéance et carte créée d’une case (quatre colonnes additives, vides)',
    up(db) {
      db.exec(`
        -- T7b : quatre colonnes facultatives, vides pour les cases existantes. converted_item_id désigne une ligne de items (le fichier
        -- du projet la vérifie comme une référence de ligne).
        ALTER TABLE checklist_items ADD COLUMN assignee TEXT;
        ALTER TABLE checklist_items ADD COLUMN due_on TEXT;
        ALTER TABLE checklist_items ADD COLUMN converted_item_id TEXT;
        -- Heure de la dernière écriture du responsable et de l'échéance : le rejeu d'une écriture plus ancienne ne l'écrase pas.
        ALTER TABLE checklist_items ADD COLUMN details_at TEXT;
      `);
    },
  },
];
