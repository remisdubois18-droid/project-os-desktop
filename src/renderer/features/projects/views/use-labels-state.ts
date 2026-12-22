/**
 * État des étiquettes du tableau (D2a, UC-37) : lecture des étiquettes du projet (`label.get`). La lecture seule retire les commandes.
 * Copie partielle : aucun appel.
 */
import { useEffect, useMemo, useState } from 'react';
import type { LabelState } from '../../../../core/contracts/api/labels';
import { labelsOfItem, type LabelRecord } from '../../../../core/domain/labels';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import type { ProjectContext } from '../../types';
import { isCopy } from '../copy-text';

export interface LabelsUiState {
  /** Créer, poser et gérer les étiquettes : projet modifiable, hors copie, étiquettes lues. */
  canEdit: boolean;
  /** Étiquettes et poses lues ; `null` : copie partielle ou pas encore lues. */
  state: LabelState | null;
  /** Vrai pour une copie partielle : ni pastille, ni commande, ni phrase. */
  copy: boolean;
  ready: boolean;
  labelsOf: (itemId: string) => LabelRecord[];
  /** Adopte l'état rendu par un appel (sans attendre la relecture). */
  apply: (state: LabelState) => void;
  reload: () => void;
}

export function useLabelsState(ctx: ProjectContext, readOnly: boolean): LabelsUiState {
  const projectId = ctx.project.id;
  const copy = isCopy(ctx.project);
  const q = useQuery(
    async (): Promise<LabelState | null> => (copy ? null : await call('label.get', { projectId })),
    [projectId, copy],
    (notices) => notices.some((n) => n.entityKind === 'label' && n.projectId === projectId),
  );
  // Un état rendu par un appel est adopté tout de suite ; une relecture plus récente le remplace.
  const [fresh, setFresh] = useState<LabelState | null>(null);
  useEffect(() => setFresh(null), [q.data]);
  const state = fresh ?? q.data ?? null;
  const labelsOf = useMemo(() => (itemId: string) => (state ? labelsOfItem(state.labels, state.assignments, itemId) : []), [state]);
  return { canEdit: !readOnly && !copy && q.data !== undefined, state, copy, ready: copy || q.data !== undefined || q.error !== null, labelsOf, apply: setFresh, reload: q.reload };
}
