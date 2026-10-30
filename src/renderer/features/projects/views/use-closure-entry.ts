/**
 * Entrées « Clôturer le projet… » et « Rouvrir le projet… » du menu du tableau (TL2, P2) : une seconde porte sur les fenêtres de la
 * fiche du projet, jamais une seconde règle. Les fenêtres, les genres de décision, les phrases d'indisponibilité et l'affichage
 * d'erreur sont ceux de `ClosurePanel.tsx` (rendus par `ClosureEntryDialogs`, dans `KanbanBoardMenu.tsx`). Les contrôles de clôture
 * sont lus **à l'ouverture de l'entrée seulement**, par `callIfAllowed` (aucun refus inscrit au Journal). Rien ici ne change l'étape,
 * l'avancement ou le tableau de bord (D-66, D-69) : la clôture est la décision de projet que la fiche offrait déjà.
 */
import { useState } from 'react';
import type { ApiResult } from '../../../../core/contracts/api';
import { toApiError } from '../../../api/client';
import { callIfAllowed } from '../../../components/permissions';
import { useToast } from '../../../components/toast';
import type { ProjectContext } from '../../types';

export type ClosureOverview = ApiResult<'projects.closureOverview'>;
export type ClosureShown = { kind: 'close'; overview: ClosureOverview | null } | { kind: 'reopen' } | null;

export interface ClosureEntry {
  shown: ClosureShown;
  /** Ouvre la fenêtre de l'entrée choisie. */
  start(key: 'close' | 'reopen'): void;
  /** Ferme la fenêtre (aussi : remise à zéro au changement de tableau). */
  close(): void;
}

export function useClosureEntry(ctx: ProjectContext): ClosureEntry {
  const toast = useToast();
  const [shown, setShown] = useState<ClosureShown>(null);
  return {
    shown,
    close: () => setShown(null),
    start: (key) => {
      if (key === 'reopen') {
        setShown({ kind: 'reopen' });
        return;
      }
      void callIfAllowed('projects.closureOverview', { id: ctx.project.id }, ctx.project.id).then(
        (overview) => setShown({ kind: 'close', overview }),
        (e) => toast.error(toApiError(e).message),
      );
    },
  };
}
