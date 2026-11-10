/**
 * « Ce qui change » entre deux versions d'une méthode (SM-16, §25-§26) — fonction pure, sans écran, sans appel au serveur.
 * ÉTAPE DES ESSAIS ROUGES : seules les formes sont posées, le calcul n'existe pas encore.
 */
import type { MethodDefinition } from '../contracts/method';

export type ChangeKind = 'step' | 'type' | 'field' | 'state' | 'role' | 'view' | 'category' | 'document' | 'meeting' | 'rule' | 'point' | 'setting';
export type ChangeType = 'added' | 'removed' | 'modified' | 'renamed';

export interface MethodChange {
  kind: ChangeKind;
  change: ChangeType;
  /** Nom affiché (jamais un identifiant ni une clé). */
  name: string;
  /** Nom d'avant (renommage). */
  before?: string;
  /** Où l'élément se trouve (étape, sorte), en nom affiché. */
  where?: string;
  /** Ce qui change, en mots simples. */
  details: string[];
}

export interface MethodChanges {
  changes: MethodChange[];
  stepOrderChanged: boolean;
  /** Vrai quand des prérequis sans nom ont été comparés par position. */
  checksByPosition: boolean;
}

export function diffMethods(_before: MethodDefinition, _after: MethodDefinition): MethodChanges {
  return { changes: [], stepOrderChanged: false, checksByPosition: false };
}
