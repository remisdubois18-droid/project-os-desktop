/** Fiches que l'application ne sait pas lire (D-532) : comment les nommer et les compter dans une phrase. */
import type { UnreadableCount, UnreadableItem } from '../contracts/entities';

const NAMED_MAX = 5;

/** « A-1 « Titre » et A-2 « Autre » (dans la corbeille) » ; au-delà de cinq, le nombre des autres. */
export function unreadableNames(items: readonly Pick<UnreadableItem, 'ref' | 'title' | 'deleted'>[]): string {
  const names = items.slice(0, NAMED_MAX).map((i) => `${i.ref} « ${i.title} »${i.deleted ? ' (dans la corbeille)' : ''}`);
  const more = items.length - names.length;
  if (more > 0) names.push(`${more} ${more > 1 ? 'autres' : 'autre'}`);
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} et ${names.at(-1)}`;
}

/** « 2 fiches du projet « X » ne se lisent pas : elles ne sont pas comptées. » */
export const uncountedSentence = ({ projectName, count }: Pick<UnreadableCount, 'projectName' | 'count'>): string =>
  count > 1 ? `${count} fiches du projet « ${projectName} » ne se lisent pas : elles ne sont pas comptées.` : `${count} fiche du projet « ${projectName} » ne se lit pas : elle n’est pas comptée.`;
