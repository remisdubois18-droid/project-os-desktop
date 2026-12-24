/** Dépendances signalées en conflit après une mise à la corbeille (UC-21) : la fiche et la liste annoncent le même nombre. */
import { toIsoDate } from '../../../core/domain/dates';
import { conflictsAfterRemoval } from '../../../core/portfolio';
import { call } from '../../api/client';
import { plural } from '../../components/text';

export async function conflictsAfterDeletion(projectId: string, itemIds: readonly string[]): Promise<number> {
  const { edges } = await call('portfolio.dependencies', { today: toIsoDate(new Date()), projectId });
  return conflictsAfterRemoval(edges, new Set(itemIds));
}

/** Phrase ajoutée à la question « Supprimer » d'une fiche ; vide si aucun élément encore ouvert n'attend celui-ci. */
export const removalWarning = async (projectId: string, itemId: string): Promise<string> => {
  const waiting = await conflictsAfterDeletion(projectId, [itemId]).catch(() => 0);
  return waiting > 0 ? `\n\nAttention : ${plural(waiting, 'dépendance sera signalée', 'dépendances seront signalées')} en conflit, car un autre élément attend celui-ci.` : '';
};
