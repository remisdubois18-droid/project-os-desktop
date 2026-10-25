/**
 * CONTRAT DE MODULE « checklists » — responsable : chantier P3b (liste à cocher libre sur une action, UC-31, RC-15).
 * Les méthodes de ce module sont préfixées par `checklist.`. Seul le responsable du module modifie ce fichier.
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
import { idSchema, type ModuleApi } from './common';

/** Nombre maximal de cases d'une action : très au-delà de l'usage réel, borne contre une entrée fabriquée. */
export const CHECKLIST_MAX_ENTRIES = 200;
/** Longueur maximale du texte d'une case. */
export const CHECKLIST_TEXT_MAX = 500;

export interface ChecklistEntry {
  id: string;
  itemId: string;
  position: number;
  text: string;
  done: boolean;
  /** Date et auteur du dernier cochage ; `null` tant que la case n'est pas cochée. */
  doneAt: Timestamp | null;
  doneBy: string | null;
  updatedAt: Timestamp;
  updatedBy: string;
}

export interface Checklist {
  itemId: string;
  entries: ChecklistEntry[];
  done: number;
  total: number;
}

const text = z.string().trim().min(1, 'Le texte de la case est obligatoire.').max(CHECKLIST_TEXT_MAX);

export const checklistParams = {
  'checklist.list': z.strictObject({ itemId: idSchema }),
  'checklist.add': z.strictObject({ itemId: idSchema, text }),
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
}

export type ChecklistApi = ModuleApi<typeof checklistParams, ChecklistResults>;
