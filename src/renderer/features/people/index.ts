/**
 * Module d'interface « people » — chantier RES-PERS (UC-18, UC-16, UC-20, UC-36). « Liste des personnes » : les personnes proposées
 * dans les champs « personne », leurs autres écritures, les fusions proposées et confirmées ; ouverte en fenêtre depuis la charge du
 * projet et la charge partagée. **Aucune rubrique au menu** : une rubrique nouvelle demande une place dans les modèles de menu
 * (`src/core/ui/templates.ts`, hors des fichiers du chantier — demande écrite dans la fiche). Le bloc des propositions de fusion est inscrit ici dans l'emplacement commun
 * (`MergeProposals`, `components/people-context.tsx`) que la charge du projet et la charge partagée posent au-dessus de leur tableau.
 */
import type { FeatureModule } from '../types';
import { call, toApiError } from '../../api/client';
import { notifyPeopleChanged, registerMergeProposals, registerPersonAdder } from '../../components/people-context';
import { MergeProposalsBlock } from './merge';
import './people.css';

// Le bloc des propositions de fusion rejoint l'emplacement commun que la charge du projet et la charge partagée posent.
registerMergeProposals(MergeProposalsBlock);

// D-319 : « Ajouter une personne… » d'un champ « personne » inscrit la fiche, puis les champs et la charge relisent la liste.
registerPersonAdder(async (name) => {
  try {
    await call('people.add', { name });
  } catch (e) {
    throw new Error(toApiError(e).message);
  }
  notifyPeopleChanged();
});

export const peopleFeature: FeatureModule = { id: 'people' };
