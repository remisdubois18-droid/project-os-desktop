/**
 * Module d'interface « agile » — responsable : chantier BAO-19 (UC-16, UC-11, UC-07 en partie).
 * Emplacement « Suivi agile » du brouillon de méthode (Studio, onglet « Types d'objets ») : la méthode déclare son bloc
 * `modules.agile`. Aucun nom de type n'est connu ici : tout vient du bloc de la méthode.
 */
import type { FeatureModule } from '../types';
import { AgileStudioInsert } from './AgileStudioInsert';

export const agileFeature: FeatureModule = {
  id: 'agile',
  studioInserts: [{ key: 'agile', target: 'types', order: 40, render: (ctx) => <AgileStudioInsert {...ctx} /> }],
};
