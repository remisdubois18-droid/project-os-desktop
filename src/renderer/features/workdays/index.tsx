/**
 * Module d'interface « workdays » — chantier CAL-JOURS-DE-TRAVAIL, lot CAL-c (D-136 Q2, D-150) puis CAL-d (D-158). Rubrique « Mes jours de travail » : les jours et
 * absences de la personne, la vue de l'Administrateur (jours de tout le monde), puis les jours de l'équipe (les règles d'échéance du tableau les comptent).
 */
import type { FeatureModule } from '../types';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const MyWorkDaysPage = lazyScreen(() => import('./MyWorkDaysPage'), 'MyWorkDaysPage');
const WorkDaysPage = lazyScreen(() => import('./WorkDaysPage'), 'WorkDaysPage');
import { MY_DAYS_SECTION, MY_DAYS_TITLE } from './people-workdays-messages';
import './workdays.css';
import './workdays-parties.css';
import { lazyScreen } from '../../components/lazy-screen';

export const workdaysFeature: FeatureModule = {
  id: 'workdays',
  sections: [
    {
      key: MY_DAYS_SECTION,
      label: MY_DAYS_TITLE,
      order: 24,
      // Une seule rubrique : les jours de la personne, puis ceux de l'équipe (CAL-d, aucune rubrique neuve au menu).
      // Audit du 18/12/2026 (PAR-T13) : un seul cadre de page pour les deux parties, qui ont donc la même marge.
      render: () => (
        <div className="page workdays-screen">
          <MyWorkDaysPage />
          <WorkDaysPage />
        </div>
      ),
    },
  ],
};
