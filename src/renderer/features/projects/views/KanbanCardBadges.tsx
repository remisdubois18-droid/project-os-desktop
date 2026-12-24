/**
 * Repères de la carte du tableau : « Cases 2/5 » (T7a), « 3 commentaires » et « 2 pièces jointes » (D2B) : une icône et un chiffre pour l'œil
 * (Frise, D-514), les mots entiers pour un lecteur d'écran.
 * Rien quand le compte est zéro. Le texte est complet ; le nom de la carte est ajouté pour les technologies d'assistance.
 * Seul le compteur des cases est un bouton, quand la carte peut les ouvrir ; ailleurs, le clic sur la carte ouvre la fiche.
 */
import { RICH_BADGE } from '../rich-text-text';
import { cardCommentsBadge, cardFilesBadge } from '../card-notes-text';
import { cardCasesBadge, cardLateBadge } from '../checklist-text';
import { Sign } from '../../../components/icons';
import '../card-notes.css';
import type { CardCount } from './use-card-counts';

export interface KanbanCardBadgesProps {
  itemRef: string;
  counts: CardCount | undefined;
  hasDescription?: boolean;
  hideLate?: boolean;
  /** Ce que l'affichage du tableau montre (D-551) : les cases ; la description, les commentaires et les pièces jointes. */
  checklist?: boolean;
  others?: boolean;
  /** Ouvre les cases sur la carte (D-554) ; absent : le compteur reste un simple repère. */
  cases?: { open: boolean; controls: string; onToggle: () => void } | undefined;
}

export function KanbanCardBadges({ itemRef, counts, hasDescription = false, hideLate = false, checklist = true, others = true, cases: open }: KanbanCardBadgesProps) {
  const comments = others ? (counts?.comments ?? 0) : 0;
  const files = others ? (counts?.files ?? 0) : 0;
  const described = hasDescription && others;
  const cases = checklist && counts?.cases ? cardCasesBadge(counts.cases) : null;
  // « 1 case en retard » : pas sur une carte « Terminé » (la carte le sait déjà : aucun appel de plus).
  const late = hideLate || !checklist ? null : cardLateBadge(counts?.late ?? 0);
  if (comments <= 0 && files <= 0 && !described && cases === null && late === null) return null;
  return (
    <>
      {described && (
        <span className="kanban-card-count is-short" data-count="description">
          <Sign kind="description" />
          <span className="sr-only">
            {RICH_BADGE} sur {itemRef}
          </span>
        </span>
      )}
      {cases !== null &&
        (open ? (
          <button type="button" className="kanban-card-count is-short" data-count="cases" data-short={`${counts?.cases?.done}/${counts?.cases?.total}`} aria-expanded={open.open} {...(open.open ? { 'aria-controls': open.controls } : {})} title={open.open ? 'Refermer les cases' : 'Ouvrir les cases'} onClick={open.onToggle}>
            <Sign kind="cases" />
            <span className="sr-only">
              {cases} sur {itemRef}
            </span>
          </button>
        ) : (
          <span className="kanban-card-count is-short" data-count="cases" data-short={`${counts?.cases?.done}/${counts?.cases?.total}`}>
            <Sign kind="cases" />
            <span className="sr-only">
              {cases} sur {itemRef}
            </span>
          </span>
        ))}
      {late !== null && (
        <span className="kanban-card-count" data-count="late">
          {late}
          <span className="sr-only"> sur {itemRef}</span>
        </span>
      )}
      {comments > 0 && counts && (
        <span className="kanban-card-count is-short" data-count="comments" data-short={comments}>
          <Sign kind="comments" />
          <span className="sr-only">
            {cardCommentsBadge(comments)} sur {itemRef}
          </span>
        </span>
      )}
      {files > 0 && counts && (
        <span className="kanban-card-count is-short" data-count="files" data-short={files}>
          <Sign kind="files" />
          <span className="sr-only">
            {cardFilesBadge(files)} sur {itemRef}
          </span>
        </span>
      )}
    </>
  );
}
