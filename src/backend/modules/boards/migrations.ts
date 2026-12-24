/** Schéma du module Colonnes du tableau (D1B). Ne jamais modifier une migration livrée : en ajouter une nouvelle. */
import type { Migration } from '../../db/migrations';
import { createHash } from 'node:crypto';

export const boardsMigrations: Migration[] = [
  {
    id: 'boards.0001_init',
    description: 'Colonnes du tableau Kanban : colonnes libres, rangement des cartes, réglage d’affichage des étapes de la méthode',
    up(db) {
      db.exec(`
        -- Colonne libre d'un tableau dont les cartes n'ont pas d'étapes. Rang : clé fractionnaire (comparée octet à octet).
        CREATE TABLE board_columns (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          view_key TEXT NOT NULL,
          label TEXT NOT NULL,
          rank TEXT NOT NULL,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE INDEX board_columns_board ON board_columns (project_id, view_key);

        -- Colonne d'une carte d'un tableau libre. Absence de ligne : première colonne. Ni clé étrangère vers la carte ni vers la
        -- colonne : un rejeu applique la liste reçue même si la colonne a disparu entre-temps (le retrait nettoie les orphelines).
        CREATE TABLE board_placements (
          item_id TEXT NOT NULL,
          view_key TEXT NOT NULL,
          project_id TEXT NOT NULL REFERENCES projects (id),
          column_id TEXT NOT NULL,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          PRIMARY KEY (item_id, view_key)
        );
        CREATE INDEX board_placements_board ON board_placements (project_id, view_key, column_id);

        -- Réglage d'affichage d'une étape de la méthode, pour ce projet : nul = valeur de la méthode.
        CREATE TABLE board_display (
          project_id TEXT NOT NULL REFERENCES projects (id),
          view_key TEXT NOT NULL,
          state_key TEXT NOT NULL,
          label TEXT,
          hidden INTEGER NOT NULL DEFAULT 0 CHECK (hidden IN (0, 1)),
          rank TEXT,
          merged_into TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          PRIMARY KEY (project_id, view_key, state_key)
        );
      `);
    },
  },
  {
    id: 'boards.0002_board_limits',
    description: 'Limite de cartes d’une colonne du tableau Kanban (D2a) : un réglage du projet, signalé et jamais bloquant',
    up(db) {
      db.exec(`
        -- Limite de cartes d'une colonne : l'absence de ligne veut dire « aucune limite ». column_key est l'identité stable de la
        -- colonne (D1B) : la clé de l'étape de la méthode (la colonne qui accueille quand des étapes sont regroupées) ou
        -- l'identifiant de la colonne libre. Ni clé étrangère vers la colonne ni vers l'étape : un rejeu applique ce qu'il reçoit
        -- (le retrait d'une colonne libre supprime sa limite).
        CREATE TABLE board_limits (
          project_id TEXT NOT NULL REFERENCES projects (id),
          view_key TEXT NOT NULL,
          column_key TEXT NOT NULL,
          max_cards INTEGER NOT NULL CHECK (max_cards BETWEEN 1 AND 999),
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          PRIMARY KEY (project_id, view_key, column_key)
        );
      `);
    },
  },
  {
    id: 'boards.0003_board_done',
    description: 'Case « Terminé » d’une carte du tableau Kanban (D3) : un simple repère du tableau, sans effet sur le projet',
    up(db) {
      db.exec(`
        -- Une ligne = une carte cochée « Terminé » ; décocher supprime la ligne. Repère du tableau (D-66) : rien du projet ne la
        -- lit. La date de la carte est created_at, la personne created_by. Clé = la carte (existante : aucun identifiant créé).
        -- Ni clé étrangère vers la carte (un rejeu applique ce qu'il reçoit ; la lecture joint items et écarte une ligne forgée).
        CREATE TABLE board_done (
          item_id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL
        );
        CREATE INDEX board_done_project ON board_done (project_id);
      `);
    },
  },
  {
    id: 'boards.0004_free_columns',
    description: 'Colonnes libres sur tous les projets (K-LIBRE) : une colonne de départ par étape de chaque tableau à étapes, cartes rangées, limites recopiées',
    up(db) {
      // Autonome : aucune fonction partagée hors de ce fichier (une migration livrée est figée, voir migrations-frozen). Aucune table
      // existante n'est modifiée ; aucun événement n'est écrit ; aucune carte ne change d'étape.
      const projects = db.all<{ id: string; method_key: string; method_version: string }>(`SELECT id, method_key, method_version FROM projects ORDER BY id`);
      for (const project of projects) {
        const row = db.get<{ definition: string }>(`SELECT definition FROM method_versions WHERE method_key = ? AND version = ?`, project.method_key, project.method_version);
        const views = startViewsOf(row?.definition);
        for (const view of views) {
          if (db.get(`SELECT 1 AS found FROM board_columns WHERE project_id = ? AND view_key = ? LIMIT 1`, project.id, view.key)) continue;
          const settings = db.all<{ state_key: string; label: string | null; hidden: number; rank: string | null; merged_into: string | null }>(
            `SELECT state_key, label, hidden, rank, merged_into FROM board_display WHERE project_id = ? AND view_key = ? ORDER BY state_key`,
            project.id,
            view.key,
          );
          const plan = planStartColumns(view.states, view.initial, settings);
          const idOfState = new Map<string, string>();
          const idOfColumn = new Map<string, string>();
          for (const column of plan) {
            const id = startColumnId(project.id, view.key, column.key);
            idOfColumn.set(column.key, id);
            for (const state of column.stateKeys) idOfState.set(state, id);
            db.run(
              `INSERT INTO board_columns (id, project_id, view_key, label, rank, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              id, project.id, view.key, column.label, column.rank, START_AT, START_BY, START_AT, START_BY,
            );
          }
          // Une carte par ligne, supprimées comprises ; étape inconnue de la méthode ou sans étape : aucune ligne (première colonne).
          const cards = db.all<{ id: string; type_key: string; state: string | null }>(`SELECT id, type_key, state FROM items WHERE project_id = ? ORDER BY id`, project.id);
          for (const card of cards) {
            const target = card.state === null || !view.typeKeys.includes(card.type_key) ? undefined : idOfState.get(card.state);
            if (target === undefined) continue;
            db.run(
              `INSERT INTO board_placements (item_id, view_key, project_id, column_id, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT (item_id, view_key) DO UPDATE SET project_id = excluded.project_id, column_id = excluded.column_id`,
              card.id, view.key, project.id, target, START_AT, START_BY, START_AT, START_BY,
            );
          }
          const limits = db.all<{ column_key: string; max_cards: number }>(`SELECT column_key, max_cards FROM board_limits WHERE project_id = ? AND view_key = ? ORDER BY column_key`, project.id, view.key);
          for (const limit of limits) {
            const target = idOfColumn.get(limit.column_key);
            if (target === undefined) continue;
            db.run(
              `INSERT OR IGNORE INTO board_limits (project_id, view_key, column_key, max_cards, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
              project.id, view.key, target, limit.max_cards, START_AT, START_BY, START_AT, START_BY,
            );
          }
        }
      }
    },
  },
  {
    id: 'boards.0005_archived_cards',
    description: 'Cartes archivées du tableau Kanban (T4a) : un simple repère du tableau, restaurable, sans effet sur le projet',
    up(db) {
      db.exec(`
        -- Une ligne = une carte archivée ; restaurer supprime la ligne (le rang, le rangement, la limite, les étiquettes, la marque
        -- « Terminé » sont intacts). Repère du tableau (D-66) : rien du projet ne la lit. Clé = la carte (existante : aucun identifiant
        -- créé), portée = le projet (toutes les vues Kanban du projet). Ni clé étrangère vers la carte (un rejeu applique ce qu'il reçoit ;
        -- la lecture joint items et écarte une ligne forgée).
        CREATE TABLE board_archived_cards (
          item_id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          archived_at TEXT NOT NULL,
          archived_by TEXT NOT NULL
        );
        CREATE INDEX board_archived_cards_project ON board_archived_cards (project_id);
      `);
    },
  },
  {
    id: 'boards.0006_archived_columns',
    description: 'Colonnes archivées du tableau Kanban (T4b) : un simple repère du tableau, restaurable, sans effet sur le projet',
    up(db) {
      db.exec(`
        -- Une ligne = une colonne archivée ; restaurer supprime la ligne (le nom, la place, la limite et les rangements restent dans
        -- leurs tables, intacts). Repère du tableau (D-66) : rien du projet ne la lit. Clé = la colonne (identifiant existant :
        -- aucun identifiant créé), portée = le projet, tableau = la vue. Ni clé étrangère vers la colonne (un rejeu applique ce qu'il
        -- reçoit ; la lecture joint board_columns et écarte une ligne forgée).
        CREATE TABLE board_archived_columns (
          column_id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          view_key TEXT NOT NULL,
          archived_at TEXT NOT NULL,
          archived_by TEXT NOT NULL
        );
        CREATE INDEX board_archived_columns_project ON board_archived_columns (project_id, view_key);
      `);
    },
  },
  {
    id: 'boards.0007_intake_column',
    description: 'Colonne qui reçoit les cartes nouvelles du tableau Kanban (T4b) : un réglage du tableau, sans effet sur le projet',
    up(db) {
      db.exec(`
        -- Une ligne par tableau (projet, vue) qui a choisi sa colonne d'accueil ; absence de ligne = la première colonne non archivée
        -- (comportement d'avant). Repère du tableau (D-66) : rien du projet ne la lit. Ni clé étrangère vers la colonne (un rejeu applique
        -- ce qu'il reçoit ; la lecture joint board_columns et écarte une ligne forgée ; le retrait d'une colonne rejoué d'un poste ancien
        -- supprime sa ligne).
        CREATE TABLE board_intake (
          project_id TEXT NOT NULL REFERENCES projects (id),
          view_key TEXT NOT NULL,
          column_id TEXT NOT NULL,
          set_at TEXT NOT NULL,
          set_by TEXT NOT NULL,
          PRIMARY KEY (project_id, view_key)
        );
      `);
    },
  },
  {
    id: 'boards.0008_card_templates',
    description: 'Modèles de carte du projet (T5b) : trois tables neuves et vides, un repère du tableau sans effet sur le projet',
    up(db) {
      db.exec(`
        -- Un modèle de carte appartient au projet (portée projet) et suit son fichier. Trois niveaux plutôt qu'un champ JSON : les cases
        -- et les étiquettes d'un modèle sont des lignes que la vérification du fichier du projet voit. Les étiquettes sont gardées par leur
        -- NOM (un identifiant d'étiquette pendrait après un retrait d'étiquette). Toute référence à une ligne s'appelle card_template_id
        -- (jamais template_id : nom réservé de la vérification du fichier du projet, qui ne le contrôlerait pas). Ni clé étrangère vers
        -- un modèle (un rejeu applique ce qu'il reçoit). Repère du tableau (D-66) : rien du projet ne lit ces tables.
        CREATE TABLE board_card_templates (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          type_key TEXT NOT NULL,
          title TEXT NOT NULL,
          fields TEXT NOT NULL,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          archived_at TEXT,
          archived_by TEXT
        );
        CREATE INDEX board_card_templates_project ON board_card_templates (project_id);
        CREATE TABLE board_card_template_labels (
          card_template_id TEXT NOT NULL,
          project_id TEXT NOT NULL REFERENCES projects (id),
          label_name TEXT NOT NULL,
          PRIMARY KEY (card_template_id, label_name)
        );
        CREATE INDEX board_card_template_labels_project ON board_card_template_labels (project_id);
        CREATE TABLE board_card_template_entries (
          id TEXT PRIMARY KEY,
          card_template_id TEXT NOT NULL,
          project_id TEXT NOT NULL REFERENCES projects (id),
          position INTEGER NOT NULL,
          text TEXT NOT NULL
        );
        CREATE INDEX board_card_template_entries_template ON board_card_template_entries (card_template_id);
        CREATE INDEX board_card_template_entries_project ON board_card_template_entries (project_id);
      `);
    },
  },
  {
    id: 'boards.0009_status_choice',
    description: 'Choix du chef de projet : déplacer une carte change-t-il son statut (D-293) ? Une table neuve et vide, une ligne par projet',
    up(db) {
      db.exec(`
        -- boards.0009_status_choice : choix du chef de projet (D-293) ; absence de ligne = pas encore répondu (tableau libre, D-66).
        CREATE TABLE board_status_choice (
          project_id TEXT PRIMARY KEY REFERENCES projects (id),
          follows_status INTEGER NOT NULL CHECK (follows_status IN (0, 1)),
          set_at TEXT NOT NULL,
          set_by TEXT NOT NULL
        );
      `);
    },
  },
  {
    id: 'boards.0010_look',
    description: 'Présentation du tableau : couleur, consigne et minimum des colonnes, couvertures des cartes, affichages gardés (D-551, D-552). Trois tables neuves et vides',
    up(db) {
      db.exec(`
        -- boards.0010_look : repères du tableau (D-66) ; rien du projet ne les lit. Ni clé étrangère vers la colonne, la carte ou la pièce
        -- (un rejeu applique ce qu'il reçoit ; la lecture joint les lignes réelles et écarte une ligne forgée).
        CREATE TABLE board_column_looks (
          column_id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          view_key TEXT NOT NULL,
          color TEXT,
          note TEXT NOT NULL DEFAULT '',
          min_cards INTEGER,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE INDEX board_column_looks_project ON board_column_looks (project_id, view_key);
        CREATE TABLE board_card_covers (
          item_id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          color TEXT,
          file_id TEXT,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          CHECK ((color IS NULL) <> (file_id IS NULL))
        );
        CREATE INDEX board_card_covers_project ON board_card_covers (project_id);
        CREATE TABLE board_views (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          view_key TEXT NOT NULL,
          name TEXT NOT NULL,
          config TEXT NOT NULL,
          is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL
        );
        CREATE INDEX board_views_project ON board_views (project_id, view_key);
      `);
    },
  },
  {
    id: 'boards.0011_extra_boards',
    description: 'Tableaux ajoutés à un projet, en plus de ceux de sa méthode (D-606). Une table neuve et vide',
    up(db) {
      db.exec(`
        -- boards.0011_extra_boards : colonnes, places et réglages du tableau restent dans leurs tables, sous sa clé de vue (view_key).
        -- Pas de clé étrangère vers l'étiquette : une étiquette disparue laisse un tableau vide, jamais un projet illisible.
        CREATE TABLE board_extra (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects (id),
          view_key TEXT NOT NULL,
          name TEXT NOT NULL,
          type_keys TEXT NOT NULL,
          label_id TEXT,
          retired_at TEXT,
          created_at TEXT NOT NULL,
          created_by TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          updated_by TEXT NOT NULL,
          UNIQUE (project_id, view_key)
        );
      `);
    },
  },
];

/* ------------------------------------------------------------------------------------------------- boards.0004 */

/** Heure et auteur constants des lignes de `boards.0004_free_columns` : identiques octet pour octet d'un poste à l'autre. */
const START_AT = '2026-10-29T00:00:00.000Z';
const START_BY = 'système';

interface StartView {
  key: string;
  typeKeys: string[];
  initial: string;
  states: { key: string; label: string }[];
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Vues Kanban d'une méthode (texte JSON de sa définition) dont tous les types ont **le même flux non vide**. Texte illisible
 * ou de forme inattendue : aucune vue, aucune erreur. Copie voulue de `boardMode` (board.ts), figée avec la migration.
 */
export function startViewsOf(definition: string | undefined): StartView[] {
  let def: unknown;
  try {
    def = JSON.parse(definition ?? 'null');
  } catch {
    return [];
  }
  if (!isRecord(def) || !Array.isArray(def.views) || !Array.isArray(def.objectTypes) || !Array.isArray(def.workflows)) return [];
  const out: StartView[] = [];
  for (const view of def.views) {
    if (!isRecord(view) || view.kind !== 'kanban' || typeof view.key !== 'string' || view.key === '' || view.key.length > 100 || !Array.isArray(view.typeKeys)) continue;
    const typeKeys = view.typeKeys.filter((k): k is string => typeof k === 'string');
    if (typeKeys.length !== view.typeKeys.length || typeKeys.length === 0) continue;
    const flows = new Set<string>();
    let known = true;
    for (const key of typeKeys) {
      const type = def.objectTypes.find((t): t is Record<string, unknown> => isRecord(t) && t.key === key);
      if (!type) {
        known = false;
        break;
      }
      flows.add(typeof type.workflow === 'string' ? type.workflow : '');
    }
    if (!known || flows.size !== 1) continue;
    const flowKey = [...flows][0]!;
    const flow = flowKey === '' ? undefined : def.workflows.find((w): w is Record<string, unknown> => isRecord(w) && w.key === flowKey);
    if (!flow || !Array.isArray(flow.states)) continue;
    const states = flow.states
      .filter((st): st is Record<string, unknown> => isRecord(st) && typeof st.key === 'string')
      .map((st) => ({ key: st.key as string, label: typeof st.label === 'string' ? st.label : (st.key as string) }));
    if (states.length === 0) continue;
    out.push({ key: view.key, typeKeys, initial: typeof flow.initial === 'string' ? flow.initial : '', states });
  }
  return out;
}

/** Identifiant d'une colonne de départ : SHA-256 de `k-libre-colonne`, projet, vue et étape (séparés par un octet nul), mis en forme d'UUID (version 8). */
export function startColumnId(projectId: string, viewKey: string, stateKey: string): string {
  const hex = createHash('sha256').update(['k-libre-colonne', projectId, viewKey, stateKey].join('\0')).digest('hex').slice(0, 32);
  const variant = '89ab'[parseInt(hex.charAt(16), 16) & 3]!;
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** Nom d'une colonne de départ : espaces autour retirés, coupé à 60 signes sans séparer un signe de ses accents ; idempotent (copie de `cutColumnName`). */
export function cutStartName(name: string): string {
  const text = name.trim();
  if (text.length <= 60) return text;
  let end = 60;
  if (/[\uD800-\uDBFF]/.test(text.charAt(end - 1))) end -= 1;
  while (end > 0 && /^\p{M}/u.test(text.slice(end))) {
    end -= 1;
    if (end > 0 && /[\uDC00-\uDFFF]/.test(text.charAt(end)) && /[\uD800-\uDBFF]/.test(text.charAt(end - 1))) end -= 1;
  }
  const cut = text.slice(0, end).trimEnd();
  return cut === '' ? text.slice(0, 60).trim() : cut;
}

/**
 * Colonnes de départ d'une vue d'après les réglages d'affichage d'avant : une par étape non regroupée (masquée : visible), dans
 * l'ordre de l'ancien écran (rang réglé octet à octet, puis position), place = index base 62 sur 8 signes de `i + 1` (copie de
 * `rankFromIndex`). Un regroupement n'est retenu que vers une colonne affichée, sans chaîne, cycle ni renvoi à soi, et ni pour
 * la colonne de départ (copie de `resolve`, board.ts). Étapes accueillies : la sienne d'abord.
 */
export function planStartColumns(
  states: { key: string; label: string }[],
  initial: string,
  settings: { state_key: string; label: string | null; hidden: number; rank: string | null; merged_into: string | null }[],
): { key: string; label: string; rank: string; stateKeys: string[] }[] {
  const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  const encode = (n: number): string => {
    let out = '';
    let rest = n;
    for (let i = 0; i < 8; i++) {
      out = alphabet.charAt(rest % 62) + out;
      rest = Math.floor(rest / 62);
    }
    return out;
  };
  const byKey = new Map(settings.map((x) => [x.state_key, x]));
  const known = new Set(states.map((st) => st.key));
  const base = states.map((st, position) => {
    const set = byKey.get(st.key);
    const typed = set?.label?.trim() ?? '';
    return {
      key: st.key,
      label: typed === '' ? st.label : typed,
      methodLabel: st.label,
      rank: set?.rank ?? encode(position + 1),
      hidden: Number(set?.hidden) === 1 && st.key !== initial,
      isInitial: st.key === initial,
      position,
      host: null as string | null,
      stateKeys: [st.key],
    };
  });
  const find = (key: string) => base.find((c) => c.key === key)!;
  for (const c of base) {
    const target = byKey.get(c.key)?.merged_into ?? null;
    if (target === null || !known.has(target) || target === c.key) continue;
    const host = find(target);
    if (c.isInitial || c.hidden || host.hidden) continue;
    if ((byKey.get(host.key)?.merged_into ?? null) !== null) continue;
    c.host = host.key;
  }
  for (const c of base) if (c.host !== null) find(c.host).stateKeys.push(c.key);
  const sorted = [...base].sort((a, b) => (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0) || a.position - b.position);
  return sorted
    .filter((c) => c.host === null)
    .map((c, i) => ({ key: c.key, label: cutStartName(c.label) || cutStartName(c.methodLabel), rank: encode(i + 1), stateKeys: c.stateKeys }));
}
