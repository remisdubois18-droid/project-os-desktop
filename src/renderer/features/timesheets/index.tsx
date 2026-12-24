/**
 * Module d'interface « timesheets » — responsable : chantier BAO-4 (temps passés, UC-18). Onglet de projet « Temps » (groupe pilotage,
 * ordre 33, fixé par la coordination : Charge 31, Ressources 32, Temps 33), affiché si le bloc `modules.finance` de la méthode du projet
 * configure la charge : feuille de temps de la semaine et tableau « prévu, réalisé, reste à faire, écart ».
 * Étape 3 (D-274) : panneau « Mes temps de la semaine, tous projets », rendu sur « Mon travail » seulement.
 */
import type { FeatureModule } from '../types';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const TimesheetTab = lazyScreen(() => import('./TimesheetTab'), 'TimesheetTab');
import { WeekAllProjectsPanel } from './WeekAllProjects';
import { TimerBanner } from '../projects/time/TimerBanner';
import './timesheets.css';
import { lazyScreen } from '../../components/lazy-screen';

/**
 * Même signe que l'onglet « Charge » : le bloc `workload` de la méthode. Copie de `features/finance/index.tsx` (l. 13-16), qui ne
 * l'exporte pas : demande D13 de la fiche BAO-4 (CH-12) — l'exporter là-bas, puis l'importer ici et retirer cette copie.
 */
const hasWorkloadBlock = (modules: Record<string, unknown> | undefined): boolean => {
  const block = modules?.finance;
  return typeof block === 'object' && block !== null && (block as { workload?: unknown }).workload !== undefined;
};

export const timesheetsFeature: FeatureModule = {
  id: 'timesheets',
  sections: [],
  projectTabs: [
    {
      key: 'timesheets',
      label: 'Temps',
      order: 33,
      group: 'pilotage',
      isAvailable: (ctx) => hasWorkloadBlock(ctx.method.definition.modules),
      render: (ctx) => <TimesheetTab ctx={ctx} />,
    },
  ],
  // Minuteur en cours (D-562), sur tout écran.
  moduleBanners: [{ key: 'timer', order: 30, render: () => <TimerBanner /> }],
  // Étape 3 (D-274) : feuille de la semaine tous projets, à l'emplacement `workspace` existant ; le composant ne rend rien et n'appelle
  // rien hors de la route « Mon travail » (le même emplacement est rendu par la liste des projets).
  modulePanels: [{ key: 'timesheets-week-all', order: 50, placements: ['workspace'], render: (ctx) => <WeekAllProjectsPanel ctx={ctx} /> }],
};
