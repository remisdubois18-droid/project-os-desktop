/**
 * Droits de la conversion d'une case en carte (T7b), lus **sans trace** avant d'afficher le bouton (`permissionFor`) : un droit « selon
 * l'élément » (partiel) n'est jamais pris pour acquis. Le bouton n'est montré qu'à qui peut tout faire ; sinon la phrase dit ce qui manque.
 */
import { useQuery } from '../../../api/hooks';
import { permissionFor } from '../../../components/permissions';
import type { ConvertRights } from './case-convert-run';

export interface ConvertRightsState {
  ready: boolean;
  rights: ConvertRights;
}

const NONE: ConvertRightsState = { ready: false, rights: { create: false, placeCard: false, reorder: false, markConverted: false } };

export function useConvertRights(projectId: string, skip: boolean): ConvertRightsState {
  const q = useQuery(
    async (): Promise<ConvertRightsState> => {
      if (skip) return { ...NONE, ready: true };
      const methods = ['items.create', 'board.placeCard', 'items.reorder', 'checklist.markConverted'] as const;
      const [create, placeCard, reorder, markConverted] = await Promise.all(methods.map((m) => permissionFor(m, projectId)));
      const yes = (p: string | undefined): boolean => p === 'yes';
      return { ready: true, rights: { create: yes(create), placeCard: yes(placeCard), reorder: yes(reorder), markConverted: yes(markConverted) } };
    },
    [projectId, skip],
    (notices) => notices.some((n) => n.entityKind.startsWith('access')),
  );
  return q.data ?? NONE;
}
