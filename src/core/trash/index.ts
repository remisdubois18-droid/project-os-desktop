/**
 * Corbeille commune (audit du 2026-12-11, DATA-03 et DATA-05 ; D-326) : forme d'une ligne de la corbeille, partagée par le contrat
 * `trash.*`, les modules qui gardent des objets supprimés (crochet `trash` de `src/backend/modules/types.ts`) et l'écran
 * « Éléments supprimés ».
 *
 * Un objet supprimé reste en corbeille, restaurable, jusqu'à ce que le chef de projet le **supprime définitivement** (une ligne) ou
 * **vide la corbeille** (tout le projet). Une suppression définitive efface l'objet, tout ce qui lui appartient (contenu, pièces,
 * commentaires, listes, temps…), et remplace dans le journal le contenu des événements qui le concernent par un jeton : le journal
 * garde son ordre et ses lignes (seq, date, auteur, nature de l'action), plus le texte effacé.
 */
import type { ProjectFolderRemovalReport } from '../contracts/project-folder';

/** Genre d'objet de la corbeille : élément d'un projet (`item`), point d'avancement (`report`), sondage (`survey`), pièce jointe retirée (`file`, sur ce poste seulement). */
export type TrashKind = 'item' | 'report' | 'survey' | 'file';

export const TRASH_KINDS: readonly TrashKind[] = ['item', 'report', 'survey', 'file'];

export interface TrashEntry {
  kind: TrashKind;
  id: string;
  projectId: string;
  /** Référence affichée (`A-12`), ou `null` pour un objet sans référence (point, sondage). */
  ref: string | null;
  title: string;
  /** Libellé du genre ou du type (« Action », « Point d’avancement », « Sondage »). */
  typeLabel: string;
  deletedAt: string;
  deletedBy: string;
}

export interface TrashTarget {
  kind: TrashKind;
  id: string;
}

/** Compte rendu d'une suppression définitive : ce qui a été effacé, sans aucun contenu. */
export interface TrashPurgeResult {
  /** Identifiant de la suppression (`trash_purges.id`), cité par les événements effacés. */
  purgeId: string;
  /** Objets de la corbeille effacés (genre et nombre). */
  purged: { kind: TrashKind; count: number }[];
  /** Événements du journal dont le contenu a été remplacé par le jeton. */
  events: number;
  /** Fichiers retirés du disque. */
  files: number;
  /** Fichiers qui n'ont pas pu être retirés (verrouillés par une autre application) : chemins relatifs à l'espace. */
  filesLeft: string[];
}

/** Compte rendu de l'effacement définitif d'un projet supprimé (D-379) : nombres seulement, aucun contenu. */
export interface ProjectPurgeResult {
  purgeId: string;
  /** Éléments du projet effacés. */
  items: number;
  /** Lignes effacées, toutes tables comprises. */
  rows: number;
  /** Événements du journal dont le contenu a été remplacé par le jeton. */
  events: number;
  /** Fichiers et dossiers retirés du disque. */
  files: number;
  /** Fichiers qui n'ont pas pu être retirés (verrouillés par une autre application) : chemins relatifs à l'espace. */
  filesLeft: string[];
  /** Dossier du projet (D-485), s'il en avait un : ce qui a pu en être retiré. */
  projectFolder?: ProjectFolderRemovalReport;
}

/** Jeton posé dans `events.data` d'un événement effacé ; `changes` devient `[]`. */
export interface PurgedEventData {
  purged: string;
}

export const PURGED_EVENT_LABEL = 'Contenu effacé définitivement';

export function isPurgedEventData(data: unknown): data is PurgedEventData {
  return typeof data === 'object' && data !== null && typeof (data as Record<string, unknown>)['purged'] === 'string' && Object.keys(data).length === 1;
}

/**
 * Retire d'une valeur JSON gardée (instantané, cliché, annexe) toute entrée de liste, et vide toute clé (`null`), qui **est** un objet effacé : son `id` vaut l'un
 * des identifiants donnés ; une entrée sans `id` propre (pièce d'annexe, ligne de cliché) l'est si une propriété directe en `…Id`
 * (`documentId`, `itemId`…) en vaut un. Une entrée qui a son propre `id` et ne fait que citer un objet effacé (`parentId`, `fromId`)
 * reste : seul l'identifiant opaque demeure, sans contenu. Un objet seul, valeur d'une propriété (« prochaine action » d'un point),
 * devient `null` si son propre `id` est effacé. Parcours en profondeur. Rend la valeur nettoyée et le nombre d'entrées retirées.
 */
export function scrubPurged(value: unknown, ids: ReadonlySet<string>): { value: unknown; removed: number } {
  let removed = 0;
  const cites = (o: object) => {
    const own = (o as Record<string, unknown>)['id'];
    if (typeof own === 'string') return ids.has(own);
    return Object.entries(o).some(([k, v]) => /Id$/.test(k) && typeof v === 'string' && ids.has(v));
  };
  const erased = (v: unknown): boolean => {
    const own = typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>)['id'] : undefined;
    return typeof own === 'string' && ids.has(own);
  };
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) {
      const kept = v.filter((e) => {
        const drop = typeof e === 'object' && e !== null && !Array.isArray(e) && cites(e);
        if (drop) removed++;
        return !drop;
      });
      return kept.map(walk);
    }
    if (typeof v === 'object' && v !== null) {
      const out: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v)) {
        const drop = erased(x);
        if (drop) removed++;
        out[k] = drop ? null : walk(x);
      }
      return out;
    }
    return v;
  };
  const out = walk(value);
  return { value: out, removed };
}

/** `scrubPurged` sur un texte JSON gardé : texte nettoyé, ou `null` s'il n'y avait rien à retirer (ou si le texte est illisible). */
export function scrubPurgedJson(text: string | null, ids: ReadonlySet<string>): string | null {
  if (text === null || ids.size === 0) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  const r = scrubPurged(parsed, ids);
  return r.removed === 0 ? null : JSON.stringify(r.value);
}
