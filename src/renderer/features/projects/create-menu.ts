/**
 * Création d'un élément (UX-N07, lot C5 de l'audit du 16/12/2026) : bouton principal propre à la rubrique et menu « Autre élément… »
 * rangé par famille. Fonctions pures, essayées seules (tests/unit-web/c5-creation-menu.test.ts).
 */
import type { Trait } from '../../../core/contracts/method';

/** Ce que les fonctions lisent d'un type d'élément (les traits peuvent manquer : boutons essayés seuls). */
export interface CreatableType {
  key: string;
  traits?: readonly string[];
}

/** Familles du menu « Autre élément… », dans l'ordre d'affichage ; un type sans trait reconnu va dans la dernière. */
const FAMILIES: readonly (readonly Trait[])[] = [
  ['action', 'milestone', 'deliverable'],
  ['meeting', 'decision', 'document'],
  ['risk', 'change'],
  ['cost'],
];

export function familyOf(type: CreatableType): number {
  const i = FAMILIES.findIndex((f) => (type.traits ?? []).some((t) => (f as readonly string[]).includes(t)));
  return i < 0 ? FAMILIES.length : i;
}

/**
 * Types rangés par famille (ordre de la méthode gardé dans une famille), avec le trait de séparation entre deux familles.
 * `here` (D-1289) : ce que la rubrique affichée sait montrer vient en tête, dans l'ordre qu'elle déclare ; le reste suit.
 */
export function groupedCreateTypes<T extends CreatableType>(types: readonly T[], here: readonly string[] = []): { type: T; separatorBefore: boolean }[] {
  const place = (t: T) => here.indexOf(t.key);
  const sorted = types.map((type, i) => ({ type, i: place(type) < 0 ? i : place(type), f: place(type) < 0 ? familyOf(type) : -1 })).sort((a, b) => a.f - b.f || a.i - b.i);
  return sorted.map((s, n) => ({ type: s.type, separatorBefore: n > 0 && sorted[n - 1]!.f !== s.f }));
}

/**
 * Type du bouton principal : celui de la vue affichée, sinon celui que la rubrique déclare (`createTypes`) ; une liste vide (vue de
 * tous les types, tableau de bord) : une action, sinon le premier type de la méthode.
 * S2 (audit de simplicité, règle « un seul bouton bleu par page ») : une rubrique qui ne déclare rien (`undefined` : fiche, historique,
 * schémas, imports, éléments supprimés…, ou rubrique qui porte son propre bouton de création) n'a **pas** de bouton dans l'en-tête ;
 * jamais un « + Action » hors sujet.
 */
export function primaryCreateType<T extends CreatableType>(types: readonly T[], shown: readonly string[] | undefined): T | undefined {
  if (shown === undefined) return undefined;
  const fromShown = shown.map((k) => types.find((t) => t.key === k)).find((t) => t !== undefined);
  // Une rubrique dont la personne ne peut créer aucun type (droits de l'équipe) ne propose pas une action à la place (D-1289).
  if (shown.length > 0) return fromShown;
  return types.find((t) => (t.traits ?? []).includes('action')) ?? types[0];
}
