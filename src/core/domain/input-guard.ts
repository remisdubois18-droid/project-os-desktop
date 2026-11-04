/**
 * Garde d'entrée JSON (SM-04, ARB-R-20, ARB-I-19) : appelée AVANT toute validation par zod, par chaque entrée d'une définition de
 * méthode (brouillon, publication, import d'un fichier de méthode ou de la bibliothèque, fichier du projet, validation à la demande).
 *
 * - profondeur : 64 niveaux au plus (au-delà, zod et les parcours récursifs du noyau débordent de la pile : 1 500 niveaux passaient,
 *   2 000 donnaient une erreur INTERNAL) ;
 * - clés `__proto__`, `constructor` et `prototype` refusées à toute profondeur, dans les objets comme dans les tableaux ; la clé
 *   `category` ne l'est pas ici (propriété légitime d'un état) : seule une CLÉ DE CHAMP « category » est refusée, par la validation ;
 * - parcours itératif (jamais récursif) : une structure circulaire ou démesurée est refusée par la profondeur, sans déborder.
 *
 * Fonction pure : aucune écriture, aucune valeur du contenu n'est recopiée dans la phrase (sauf le nom de la clé interdite, qui est
 * l'une des trois clés connues).
 */
import { PosError } from '../contracts/errors';

/** Profondeur maximale d'un contenu JSON accepté (même valeur que la garde du fichier du projet, `project-file.ts`). */
export const GUARD_MAX_DEPTH = 64;

export const GUARD_FORBIDDEN_KEYS: readonly string[] = ['__proto__', 'constructor', 'prototype'];

/** `null` si le contenu est admis, sinon la phrase française du refus. */
export function guardJson(value: unknown): string | null {
  const stack: { v: unknown; d: number }[] = [{ v: value, d: 0 }];
  while (stack.length > 0) {
    const { v, d } = stack.pop()!;
    if (v === null || typeof v !== 'object') continue;
    if (d > GUARD_MAX_DEPTH) {
      return `Ce contenu est imbriqué sur plus de ${GUARD_MAX_DEPTH} niveaux : il est refusé. Simplifiez la méthode, ou demandez un nouvel export à son auteur.`;
    }
    if (Array.isArray(v)) {
      for (const x of v) stack.push({ v: x, d: d + 1 });
      continue;
    }
    for (const k of Object.keys(v)) {
      if (GUARD_FORBIDDEN_KEYS.includes(k)) {
        return `Ce contenu porte une clé interdite (« ${k} ») : il est refusé. Cette clé est réservée au fonctionnement du logiciel.`;
      }
      stack.push({ v: (v as Record<string, unknown>)[k], d: d + 1 });
    }
  }
  return null;
}

/** Comme `guardJson`, mais lève le refus `VALIDATION` que renvoient les appels de l'API. */
export function assertGuardedJson(value: unknown): void {
  const refusal = guardJson(value);
  if (refusal !== null) throw new PosError('VALIDATION', refusal);
}
