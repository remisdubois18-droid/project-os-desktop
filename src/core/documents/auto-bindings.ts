/**
 * Règles pures de reprise et de liaison des correspondances d'un modèle (UC-24, B2). Une seule règle de reprise
 * (`keptBindings`), appelée par le service (copie d'un modèle, nouvelle version) et par l'écran (correction d'un brouillon).
 */
import type { Binding } from '../contracts/api/documents';

/** Emplacement détecté dans un fichier : nom et nature (valeur simple ou liste). */
export interface SlotShape {
  slot: string;
  kind: string;
}

/** Correspondances reprises pour les emplacements conservés : même nom, même nature. Les autres sont écartées. */
export function keptBindings(previous: readonly Binding[], slots: readonly SlotShape[]): Binding[] {
  return previous.filter((b) => slots.some((s) => s.slot === b.slot && s.kind === b.kind));
}
