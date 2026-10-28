/**
 * Compteurs de la carte du tableau (D2B) : une lecture par projet et par sorte (commentaires, pièces jointes) pour tout le
 * tableau, relue aux notifications de changement des commentaires et des pièces jointes (modèle : `module-columns.tsx`). Le droit de lire les compteurs vise le projet entier : un
 * compte à lecture limitée n'en reçoit aucun (`callIfAllowed` s'abstient, aucun refus inscrit) et la carte n'affiche rien.
 * Copie partielle : aucun appel.
 */
import type { CardFileCounts } from '../../../../core/contracts/api/cardfiles';
import type { CommentCounts } from '../../../../core/contracts/api/comments';
import { useQuery } from '../../../api/hooks';
import { callIfAllowed } from '../../../components/permissions';
import type { ProjectContext } from '../../types';
import { isCopy } from '../copy-text';

export interface CardCount {
  comments: number;
  files: number;
}

const NONE: CardCount = { comments: 0, files: 0 };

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
  return { of: (itemId) => ({ comments: comments?.counts[itemId] ?? NONE.comments, files: files?.counts[itemId] ?? NONE.files }) };
}
