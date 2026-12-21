/**
 * Chemin de la méthode à montrer (ERG-01) : quand un problème ou un lien mène à un réglage rangé dans une ligne repliée (un
 * prérequis de jalon), l'éditeur publie ici son chemin (`phases`, `0`, `exit`, `checks`, `1`, `message`) ; la ligne qui le
 * contient se déplie. `n` distingue deux demandes de suite pour le même chemin. Hors de l'éditeur : `null`, rien ne se déplie seul.
 */
import { createContext } from 'react';

export interface RevealRequest {
  segments: string[];
  n: number;
}

export const RevealContext = createContext<RevealRequest | null>(null);

/** Rang de l'élément de la liste `base` visé par la demande (`base`, puis un rang), ou `null` si elle vise autre chose. */
export function revealedIndex(request: RevealRequest | null, base: readonly (string | number)[]): number | null {
  if (!request || request.segments.length <= base.length) return null;
  if (!base.every((s, i) => String(s) === request.segments[i])) return null;
  const rank = request.segments[base.length]!;
  return /^\d+$/.test(rank) ? Number(rank) : null;
}
