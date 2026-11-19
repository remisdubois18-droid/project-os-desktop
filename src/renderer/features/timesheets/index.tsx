/**
 * Module d'interface « timesheets » — responsable : chantier BAO-4 (temps passés, UC-18). Onglet de projet « Temps » (groupe pilotage,
 * ordre 33, fixé par la coordination : Charge 31, Ressources 32, Temps 33), affiché si le bloc `modules.finance` de la méthode du projet
 * configure la charge : feuille de temps de la semaine et tableau « prévu, réalisé, reste à faire, écart ».
 */
import type { FeatureModule } from '../types';
import { TimesheetTab } from './TimesheetTab';
import './timesheets.css';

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
};
