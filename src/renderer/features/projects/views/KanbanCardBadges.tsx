/**
 * Repères de la carte du tableau : « Cases 2/5 » (T7a), « 3 commentaires » et « 2 pièces jointes » (D2B), en mots (la Charte n'admet aucune icône sur chaque carte).
 * Rien quand le compte est zéro. Le texte est complet ; le nom de la carte est ajouté pour les technologies d'assistance.
 * Le compteur n'est pas un bouton : le clic sur la carte ouvre la fiche comme avant.
 */
import { RICH_BADGE } from '../rich-text-text';
import { cardCommentsBadge, cardFilesBadge } from '../card-notes-text';
import { cardCasesBadge, cardLateBadge } from '../checklist-text';
import '../card-notes.css';
import type { CardCount } from './use-card-counts';

export function KanbanCardBadges({ itemRef, counts, hasDescription = false, hideLate = false }: { itemRef: string; counts: CardCount | undefined; hasDescription?: boolean; hideLate?: boolean }) {
  const comments = counts?.comments ?? 0;
  const files = counts?.files ?? 0;
  const cases = counts?.cases ? cardCasesBadge(counts.cases) : null;
  // « 1 case en retard » : pas sur une carte « Terminé » (la carte le sait déjà : aucun appel de plus).
  const late = hideLate ? null : cardLateBadge(counts?.late ?? 0);
  if (comments <= 0 && files <= 0 && !hasDescription && cases === null && late === null) return null;
  return (
    <>
      {hasDescription && (
        <span className="kanban-card-count" data-count="description">
          {RICH_BADGE}
          <span className="sr-only"> sur {itemRef}</span>
        </span>
      )}
      {cases !== null && (
        <span className="kanban-card-count" data-count="cases">
          {cases}
          <span className="sr-only"> sur {itemRef}</span>
        </span>
      )}
      {late !== null && (
        <span className="kanban-card-count" data-count="late">
          {late}
          <span className="sr-only"> sur {itemRef}</span>
        </span>
      )}
      {comments > 0 && counts && (
        <span className="kanban-card-count" data-count="comments">
          {cardCommentsBadge(comments)}
          <span className="sr-only"> sur {itemRef}</span>
        </span>
      )}
      {files > 0 && counts && (
        <span className="kanban-card-count" data-count="files">
          {cardFilesBadge(files)}
          <span className="sr-only"> sur {itemRef}</span>
        </span>
      )}
    </>
  );
}
