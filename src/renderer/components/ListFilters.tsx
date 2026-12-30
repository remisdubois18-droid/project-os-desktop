/**
 * Filtres d'une liste (D-1291) : posés tels quels à côté de la recherche ; dans une fenêtre basse ou étroite, sous un bouton « Filtrer », pour que la
 * liste se voie. `active` : combien de filtres sont choisis, écrit sur le bouton, pour qu'un filtre replié ne se fasse pas oublier.
 */
import type { ReactNode } from 'react';
import { SmallWindowGroup } from './SmallWindowGroup';

/** Le mot des filtres, le même que dans les vues d'un projet. */
export const filterWord = (active: number): string => (active > 0 ? `Filtrer (${active})` : 'Filtrer');

export function ListFilters({ active, children }: { active: number; children: ReactNode }) {
  return (
    <SmallWindowGroup low label={filterWord(active)} testId="list-filters">
      {children}
    </SmallWindowGroup>
  );
}
