/**
 * Documents attendus d'une méthode (SM-17, UC-20, UC-22 ; D-139 Q-FOURNI, ARB-I-09) : fonctions pures, sans React ni client d'API.
 * Les obligations se **calculent** depuis le modèle interprété et les éléments du projet ; rien n'en est stocké (ARB-R-05).
 *
 * Étape 1 (essais rouges) : signatures seulement.
 */
import type { CheckResult, Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import type { Deliverable } from '../contracts/method-v2';
import type { MethodModel } from './method-reader';

/** Où un document est contrôlé : un point de validation, la sortie de l'étape, la clôture, ou un simple rappel (étape sans point). */
export interface Checkpoint {
  kind: 'point' | 'exit' | 'closure' | 'reminder';
  phaseKey: string | null;
  /** Identifiant du point d'étape (`kind: 'point'`) ; sinon `null`. */
  pointId: string | null;
}

export interface DeliverableObligation {
  deliverable: Deliverable;
  required: boolean;
  checkpoint: Checkpoint;
  /** Libellé de la catégorie, `null` sans catégorie. */
  categoryLabel: string | null;
}

export interface DeliverableStatus {
  obligation: DeliverableObligation;
  provided: boolean;
  /** Éléments qui portent ce document (tous états confondus, hors supprimés) et ceux qui le fournissent. */
  carrierIds: string[];
  providedIds: string[];
}

export const DELIVERABLES_CHECK_MESSAGE = 'Documents obligatoires fournis';

const todo = (): never => {
  throw new Error('SM-17 : non implémenté');
};

export function deliverableObligations(_model: MethodModel): DeliverableObligation[] {
  return todo();
}
export function providesDeliverable(_def: MethodDefinition, _deliverable: Deliverable, _item: Item): boolean {
  return todo();
}
export function deliverableStatuses(_model: MethodModel, _items: readonly Item[]): DeliverableStatus[] {
  return todo();
}
export type CheckpointSelector = { kind: 'point'; phaseKey: string; pointId: string } | { kind: 'exit'; phaseKey: string } | { kind: 'closure' };
export function statusesAt(_statuses: readonly DeliverableStatus[], _at: CheckpointSelector): DeliverableStatus[] {
  return todo();
}
export function deliverablesCheck(_statuses: readonly DeliverableStatus[]): CheckResult | null {
  return todo();
}
