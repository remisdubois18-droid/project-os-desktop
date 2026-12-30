/** D-814 — repères en haut d'une longue fiche : ce qui est plus bas (pièces jointes, commentaires, historique) se trouve sans faire défiler. */
import type { RefObject } from 'react';
import { unfoldAround } from '../../components/SectionFold';

const PARTS = [
  ['[data-testid="files-block"]', 'Pièces jointes'],
  ['[data-testid="comments-block"]', 'Commentaires'],
  ['[data-sheet-part="history"]', 'Historique'],
] as const;

/** Descend à une partie et y pose le curseur, pour que la lecture et le clavier reprennent là. */
export function jumpTo(root: ParentNode | null, target: string): void {
  const part = root?.querySelector<HTMLElement>(target);
  if (!part) return;
  unfoldAround(part);
  // Une partie vide est repliée sur son titre (D-1186) : y aller la déplie.
  const own = part.querySelector<HTMLDetailsElement>(':scope > details.section-fold');
  if (own) own.open = true;
  if (!part.hasAttribute('tabindex')) part.tabIndex = -1;
  part.scrollIntoView({ block: 'start' });
  part.focus({ preventScroll: true });
}

/** `files` : la fiche a ses pièces jointes (une réunion et un document les portent ailleurs). */
export function SheetJumps({ sheet, files }: { sheet: RefObject<HTMLElement | null>; files: boolean }) {
  return (
    <nav className="sheet-jumps" aria-label="Aller plus bas dans la fiche">
      <span className="small muted">Aller à :</span>
      {PARTS.filter(([, label]) => files || label !== 'Pièces jointes').map(([target, label]) => (
        <button key={target} type="button" className="link-button" onClick={() => jumpTo(sheet.current, target)}>
          {label}
        </button>
      ))}
    </nav>
  );
}

/** « Annuler » seul se lit comme « annuler ma saisie » : le bouton dit alors le statut où il mène. */
export const statusButtonLabel = (label: string, state: string | undefined): string => (label.trim().toLowerCase() === 'annuler' && state ? `Passer à « ${state} »` : label);
