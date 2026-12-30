/**
 * Très gros projet (D-1124) : à partir de quel volume l'application conseille de clôturer et d'archiver. C'est un conseil : rien n'est
 * bloqué ni archivé d'office, et la clôture reste une décision humaine.
 */
import type { ProjectStatus } from '../contracts/entities';

/**
 * Éléments à partir desquels le conseil est donné. Mesures du 29/12/2026 (docs/STATUS.md, « Mesures à la demande ») : avec 3 000
 * éléments tous les écrans d'un projet s'ouvrent en une seconde environ ; avec 10 000, plusieurs demandent nettement plus.
 */
export const BIG_PROJECT_ITEMS = 5_000;

/** Ce qui est conseillé : clôturer d'abord un projet en cours, archiver un projet clôturé ; `null` si rien n'est à dire. */
export type BigProjectAdvice = 'close' | 'archive' | null;

/** `writable` : le projet est à la personne et s'écrit ici (ni copie, ni projet rendu, ni projet dont une autre est responsable). */
export function bigProjectAdvice(p: { status: ProjectStatus; items: number; writable: boolean }): BigProjectAdvice {
  if (!p.writable || p.items < BIG_PROJECT_ITEMS) return null;
  return p.status === 'active' ? 'close' : p.status === 'closed' ? 'archive' : null;
}
