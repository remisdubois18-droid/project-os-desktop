/**
 * Module d'interface « people » — chantier RES-PERS (UC-18, UC-16, UC-20, UC-36). « Liste des personnes » : les personnes proposées
 * dans les champs « personne », leurs autres écritures, les fusions proposées et confirmées, et la capacité de chaque personne (D-328) ;
 * rubrique « Personnes » du menu (D-328), et fenêtre ouverte depuis la charge du projet et la charge partagée. Le bloc des propositions de fusion est inscrit ici dans l'emplacement commun
 * (`MergeProposals`, `components/people-context.tsx`) que la charge du projet et la charge partagée posent au-dessus de leur tableau.
 */
import type { FeatureModule } from '../types';
import { call, toApiError } from '../../api/client';
import { notifyPeopleChanged, registerMergeProposals, registerPersonAdder } from '../../components/people-context';
import { MergeProposalsBlock } from './merge';
import { PeoplePage } from './PeopleList';
import { PEOPLE_SECTION_LABEL } from './people-messages';
import './people.css';

// Le bloc des propositions de fusion rejoint l'emplacement commun que la charge du projet et la charge partagée posent.
registerMergeProposals(MergeProposalsBlock);

// D-319 : « Ajouter une personne… » d'un champ « personne » inscrit la fiche, puis les champs et la charge relisent la liste.
registerPersonAdder(async (name, profile) => {
  try {
    await call(profile ? 'people.ensureProfile' : 'people.add', { name });
  } catch (e) {
    throw new Error(toApiError(e).message);
  }
  notifyPeopleChanged();
});

/** D-328 : rubrique « Personnes » (liste, fusions, capacité de chaque personne), hors des seuls écrans de charge. */
export const peopleFeature: FeatureModule = {
  id: 'people',
  sections: [{ key: 'people', label: PEOPLE_SECTION_LABEL, order: 5.6, render: () => <PeoplePage /> }],
};
