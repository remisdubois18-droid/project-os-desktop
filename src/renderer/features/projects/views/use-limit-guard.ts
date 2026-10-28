/**
 * Garde de la limite de cartes (D2a, 7b) : un geste du tableau qui ajouterait une carte à une colonne déjà à sa limite ou
 * au-delà demande d'abord, avant toute écriture. Rien n'est jamais refusé : « Annuler » n'écrit rien, « Placer quand même »
 * fait le geste. Une seule fenêtre à la fois ; quand une fenêtre de commentaire ou de justification est de toute façon
 * nécessaire, la phrase de limite s'y ajoute (`KanbanReason`, `limitNote`) au lieu d'ouvrir une seconde fenêtre.
 */
import { useCallback, useState } from 'react';
import { addWouldExceed, confirmSentence } from '../../../../core/domain/board-limits';

interface GuardedColumn {
  label: string;
  cards: readonly { id: string }[];
  /** Limite de la colonne ; absente : aucune. */
  limit?: number | undefined;
}

/**
 * Phrase de confirmation pour ajouter `item` à `column`, ou `null` : pas de limite, colonne en dessous de sa limite, carte
 * déjà dans la colonne (réordonner ne demande rien). `item.ref` peut désigner une carte pas encore créée (« la carte « X » »).
 */
export function limitSentenceFor(column: GuardedColumn | undefined, item: { id?: string; ref: string }): string | null {
  if (!column || column.limit === undefined) return null;
  const alreadyIn = item.id !== undefined && column.cards.some((c) => c.id === item.id);
  return addWouldExceed(column.cards.length, column.limit, alreadyIn) ? confirmSentence(column.label, column.cards.length, column.limit, item.ref) : null;
}

export interface LimitGuard {
  /** Phrase de la confirmation ouverte ; `null` : aucune. */
  pending: string | null;
  /** Ouvre la confirmation et rend la réponse (`true` : placer quand même). */
  ask: (sentence: string) => Promise<boolean>;
  /** Réponse de la personne à la confirmation ouverte. */
  answer: (ok: boolean) => void;
}

export function useLimitGuard(): LimitGuard {
  const [pending, setPending] = useState<{ sentence: string; resolve: (ok: boolean) => void } | null>(null);
  const ask = useCallback((sentence: string) => new Promise<boolean>((resolve) => setPending({ sentence, resolve })), []);
  const answer = useCallback(
    (ok: boolean) => {
      pending?.resolve(ok);
      setPending(null);
    },
    [pending],
  );
  return { pending: pending?.sentence ?? null, ask, answer };
}
