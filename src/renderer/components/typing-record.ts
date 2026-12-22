/**
 * Fiche où la personne écrit (V-13) : un écran la marque sur son cadre, pour qu'une saisie mise à l'abri avant le verrouillage dise à
 * quel élément elle appartient et y ramène. Seulement la nature et l'identifiant : la référence et le titre sont lus à la réouverture.
 */
import type { UnsavedAboutRef } from '../../core/contracts/api/ui';

const KINDS: readonly UnsavedAboutRef['kind'][] = ['item', 'meeting', 'document', 'method'];

/** Marque à poser sur le cadre de la fiche ; `null` : fiche en création, qui n'appartient encore à aucun élément. */
export const typingRecord = (kind: UnsavedAboutRef['kind'], id: string | null): { 'data-typing-record': string } => ({ 'data-typing-record': id === null ? '' : `${kind}:${id}` });

/** Fiche du champ : le cadre marqué le plus proche ; `null` hors d'une fiche. */
export function typingRecordAt(el: Element): UnsavedAboutRef | null {
  const mark = el.closest<HTMLElement>('[data-typing-record]')?.dataset.typingRecord ?? '';
  const cut = mark.indexOf(':');
  const kind = KINDS.find((k) => k === mark.slice(0, cut));
  return kind ? { kind, id: mark.slice(cut + 1) } : null;
}
