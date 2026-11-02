/**
 * Compteurs de la carte du tableau (D2B) : une lecture par projet et par sorte (commentaires, pièces jointes) pour tout le
 * tableau, relue aux notifications de changement des commentaires et des pièces jointes (modèle : `module-columns.tsx`). T7a : une troisième
 * lecture, `checklist.counts` (progression des cases « Cases 2/5 »), sur le même modèle. Le droit de lire les compteurs vise le projet entier : un
 * compte à lecture limitée n'en reçoit aucun (`callIfAllowed` s'abstient, aucun refus inscrit) et la carte n'affiche rien.
 * Copie partielle : aucun appel.
 */
import type { CardFileCounts } from '../../../../core/contracts/api/cardfiles';
import type { ChecklistCounts } from '../../../../core/contracts/api/checklists';
import type { CommentCounts } from '../../../../core/contracts/api/comments';
import { lateCount } from '../../../../core/domain/checklist-cases';
import { toIsoDate } from '../../../../core/domain/dates';
import { useQuery } from '../../../api/hooks';
import { callIfAllowed } from '../../../components/permissions';
import type { ProjectContext } from '../../types';
import { isCopy } from '../copy-text';

export interface CardCount {
  comments: number;
  files: number;
  /** Progression des cases cochées (toutes les listes de la carte) ; `null` quand la carte n'a pas de case ou que rien n'est lu. */
  cases?: { done: number; total: number } | null | undefined;
  /** Nombre de cases non cochées dont l'échéance est passée (T7b) : calculé ici avec la date du jour du poste, jamais par le serveur. */
  late?: number | undefined;
}

const NONE: CardCount = { comments: 0, files: 0, cases: null };

export interface CardCounts {
  /** Compteurs d'une carte ; zéro partout tant que rien n'est lu. */
  of: (itemId: string) => CardCount;
}

export function useCardCounts(ctx: ProjectContext): CardCounts {
  const projectId = ctx.project.id;
  const copy = isCopy(ctx.project);
  const comments = useQuery<CommentCounts | null>(
    () => (copy ? Promise.resolve(null) : callIfAllowed('comment.counts', { projectId }, projectId)),
    [projectId, copy],
    (n) => n.some((x) => (x.entityKind === 'comment' && x.projectId === projectId) || x.entityKind.startsWith('access')),
  ).data;
  const files = useQuery<CardFileCounts | null>(
    () => (copy ? Promise.resolve(null) : callIfAllowed('cardfile.counts', { projectId }, projectId)),
    [projectId, copy],
    (n) => n.some((x) => (x.entityKind === 'card_file' && x.projectId === projectId) || x.entityKind.startsWith('access')),
  ).data;
  const today = toIsoDate(new Date());
  const cases = useQuery<ChecklistCounts | null>(
    () => (copy ? Promise.resolve(null) : callIfAllowed('checklist.counts', { projectId }, projectId)),
    [projectId, copy],
    (n) => n.some((x) => (x.entityKind === 'checklist' && x.projectId === projectId) || x.entityKind.startsWith('access')),
  ).data;
  return {
    of: (itemId) => {
      const c = cases?.counts[itemId];
      return {
        comments: comments?.counts[itemId] ?? NONE.comments,
        files: files?.counts[itemId] ?? NONE.files,
        cases: c && c.total > 0 ? { done: c.done, total: c.total } : null,
        late: c ? lateCount(c.dues, today) : 0,
      };
    },
  };
}
