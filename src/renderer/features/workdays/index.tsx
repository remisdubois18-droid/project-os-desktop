/**
 * Module d'interface « workdays » — chantier CAL-JOURS-DE-TRAVAIL, lot CAL-c (D-136 Q2, D-150) puis CAL-d (D-158). Rubrique « Mes jours de travail » : les jours et
 * absences de chaque personne, puis les jours de l'équipe (les règles d'échéance du tableau les comptent), puis la façon de compter un retard (D-620).
 */
import type { FeatureModule } from '../types';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const MyWorkDaysPage = lazyScreen(() => import('./MyWorkDaysPage'), 'MyWorkDaysPage');
const WorkDaysPage = lazyScreen(() => import('./WorkDaysPage'), 'WorkDaysPage');
const ProjectDays = lazyScreen(() => import('./ProjectDays'), 'ProjectDays');
const LateDaysChoice = lazyScreen(() => import('./LateDaysChoice'), 'LateDaysChoice');
import { MY_DAYS_SECTION, MY_DAYS_TITLE } from './people-workdays-messages';
import './workdays.css';
import { lazyScreen } from '../../components/lazy-screen';

export const workdaysFeature: FeatureModule = {
  id: 'workdays',
  projectDays: (props) => <ProjectDays {...props} />,
  sections: [
    {
      key: MY_DAYS_SECTION,
      label: MY_DAYS_TITLE,
      order: 24,
      // Une seule rubrique : les jours de la personne, ceux de l'équipe, puis la façon de compter un retard (CAL-d, aucune rubrique neuve au menu).
      render: () => (
        <>
          <MyWorkDaysPage />
          <WorkDaysPage />
          <LateDaysChoice />
        </>
      ),
    },
  ],
};
