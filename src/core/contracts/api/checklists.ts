/**
 * CONTRAT DE MODULE « checklists » — responsable : chantier T7-LISTES-A-COCHER (titulaire du module depuis P3b ; UC-16 partiel).
 * Les méthodes de ce module sont préfixées par `checklist.`. Seul le responsable du module modifie ce fichier.
 *
 * T7a : une carte porte plusieurs listes (`checklist_lists`, jusqu'à 20, titre de 100 signes au plus) ; chaque case désigne sa
 * liste (`listId`). `Checklist.entries` garde toutes les cases dans l'ordre des listes. `checklist.counts` rend, par carte,
 * la progression (jamais de texte de case) pour les cartes que l'appelant peut lire.
 *
 * Principes :
 * - la liste est portée par une table propre répliquée (`checklist_items`, portée projet) : `Item.fields` et le contrat
 *   de méthode ne changent pas, aucune migration de projet n'est nécessaire, toutes les méthodes en profitent ;
 * - elle ne s'applique qu'aux éléments dont le type porte le trait `action` ;
 * - cocher n'est jamais une règle de clôture : aucune transition d'état ne dépend de la liste ;
 * - `checklist.toggle` pose l'état demandé (`done`) au lieu de l'inverser : deux postes qui cochent la même case
 *   convergent, et le rejeu est déterministe.
 */
import { z } from 'zod';
import type { Timestamp } from '../entities';
import { CHECKLIST_LIST_TITLE_MAX, CHECKLIST_MAX_LISTS } from '../../domain/checklist-lists';
import { CASE_ASSIGNEE_MAX } from '../../domain/checklist-cases';
import { idSchema, type ModuleApi } from './common';

export { CHECKLIST_LIST_TITLE_MAX, CHECKLIST_MAX_LISTS };

/** Nombre maximal de cases d'une action : très au-delà de l'usage réel, borne contre une entrée fabriquée. */
export const CHECKLIST_MAX_ENTRIES = 200;
/** Longueur maximale du texte d'une case. */
export const CHECKLIST_TEXT_MAX = 500;

export interface ChecklistEntry {
  id: string;
  itemId: string;
  /** Liste qui porte la case. */
  listId: string;
  position: number;
  text: string;
  done: boolean;
  /** Responsable de la case (T7b), `null` : aucun. */
  assignee: string | null;
  /** Échéance de la case, AAAA-MM-JJ sans heure (T7b), `null` : aucune. */
  dueOn: string | null;
  /** `true` : une carte a été créée depuis cette case (T7b). La case n'est ni retirée ni cochée. */
  converted: boolean;
  /** Identifiant de la carte créée, **seulement si l'appelant la lit** et qu'elle n'est pas supprimée ; sinon `null` (la case dit alors « Carte créée » sans référence). */
  convertedItemId: string | null;
  /** Date et auteur du dernier cochage ; `null` tant que la case n'est pas cochée. */
  doneAt: Timestamp | null;
  doneBy: string | null;
  updatedAt: Timestamp;
  updatedBy: string;
}

export interface ChecklistList {
  id: string;
  itemId: string;
  /** Rang d'affichage (1..n). */
  position: number;
  title: string;
  entries: ChecklistEntry[];
  done: number;
  total: number;
}

export interface Checklist {
  itemId: string;
  lists: ChecklistList[];
  /** Toutes les cases de la carte, dans l'ordre des listes. */
  entries: ChecklistEntry[];
  done: number;
  total: number;
}

/**
 * Progression d'une carte ; `nextDue` : plus proche échéance d'une case non cochée (T7b) ; `dues` : les échéances des cases non cochées,
 * triées (200 au plus) — l'écran compte celles qui sont passées avec la date du jour qu'il connaît, jamais le serveur (aucun calcul qui
 * dépende du jour). Jamais de texte de case.
 */
export interface ChecklistCardCount {
  done: number;
  total: number;
  nextDue: string | null;
  dues: string[];
}

export interface ChecklistCounts {
  projectId: string;
  counts: Record<string, ChecklistCardCount>;
}

const text = z.string().trim().min(1, 'Le texte de la case est obligatoire.').max(CHECKLIST_TEXT_MAX);

/** Le titre est jugé par le service (`normalizeListTitle`) pour que le refus dise la phrase en français ; ici une borne contre une entrée démesurée. */
const listTitle = z.string().max(CHECKLIST_LIST_TITLE_MAX * 20);

export const checklistParams = {
  'checklist.list': z.strictObject({ itemId: idSchema }),
  'checklist.add': z.strictObject({ itemId: idSchema, text, listId: idSchema.optional() }),
  'checklist.addList': z.strictObject({ itemId: idSchema, title: listTitle }),
  'checklist.renameList': z.strictObject({ id: idSchema, title: listTitle }),
  'checklist.removeList': z.strictObject({ id: idSchema }),
  'checklist.moveList': z.strictObject({ id: idSchema, direction: z.enum(['up', 'down']) }),
  'checklist.counts': z.strictObject({ projectId: idSchema }),
  // T7b : valeurs absolues (jamais « basculer »). Le service juge le contenu (phrase en français) ; ici une borne contre une entrée démesurée.
  'checklist.setDetails': z.strictObject({ id: idSchema, assignee: z.string().max(CASE_ASSIGNEE_MAX * 4).nullable(), dueOn: z.string().max(40).nullable() }),
  'checklist.markConverted': z.strictObject({ id: idSchema, itemId: idSchema }),
  'checklist.toggle': z.strictObject({ id: idSchema, done: z.boolean() }),
  'checklist.rename': z.strictObject({ id: idSchema, text }),
  'checklist.remove': z.strictObject({ id: idSchema }),
  'checklist.move': z.strictObject({ id: idSchema, direction: z.enum(['up', 'down']) }),
};

export interface ChecklistResults {
  'checklist.list': Checklist;
  'checklist.add': Checklist;
  'checklist.toggle': Checklist;
  'checklist.rename': Checklist;
  'checklist.remove': Checklist;
  'checklist.move': Checklist;
  'checklist.addList': Checklist;
  'checklist.renameList': Checklist;
  'checklist.removeList': Checklist;
  'checklist.moveList': Checklist;
  'checklist.counts': ChecklistCounts;
  'checklist.setDetails': Checklist;
  'checklist.markConverted': Checklist;
}

export type ChecklistApi = ModuleApi<typeof checklistParams, ChecklistResults>;
