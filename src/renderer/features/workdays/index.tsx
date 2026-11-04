/**
 * Module d'interface « workdays » — chantier CAL-JOURS-DE-TRAVAIL, lot CAL-c (D-136 Q2, D-150). Rubrique « Mes jours de travail » : les jours et
 * absences de la personne, la vue de l'Administrateur (jours de tout le monde). Aucun nombre du produit ne change dans ce lot.
 */
import type { FeatureModule } from '../types';
import { MyWorkDaysPage } from './MyWorkDaysPage';
import { MY_DAYS_SECTION, MY_DAYS_TITLE } from './people-workdays-messages';
import './workdays.css';

export const workdaysFeature: FeatureModule = {
  id: 'workdays',
  sections: [{ key: MY_DAYS_SECTION, label: MY_DAYS_TITLE, order: 24, render: () => <MyWorkDaysPage /> }],
};
