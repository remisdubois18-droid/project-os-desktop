/**
 * Fenêtre « Rechercher ou demander » avec la liste des personnes (D-600) : ses critères proposent les responsables. La liste entoure
 * cette fenêtre seulement ; les rubriques (dont le Studio) restent sans elle (D-PIL-13).
 */
import type { ComponentProps } from 'react';
import { PeopleContext } from '../components/people-context';
import { PeopleListProvider } from '../features/people/PeopleListProvider';
import { SearchDialog } from '../features/search/SearchDialog';

export function SearchWindow({ people, ...dialog }: { people: ComponentProps<typeof PeopleContext.Provider>['value'] } & ComponentProps<typeof SearchDialog>) {
  return (
    <PeopleContext.Provider value={people}>
      <PeopleListProvider>
        <SearchDialog {...dialog} />
      </PeopleListProvider>
    </PeopleContext.Provider>
  );
}
