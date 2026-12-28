/**
 * Module d'interface « runsheets » (D-789, D-790 ; UC-16, UC-18) : espace « Déroulés » d'un projet, encart dans la fiche d'une mise en
 * production ou d'un jalon, case du Studio. L'espace est là si la méthode le demande ou si le projet a déjà un déroulé.
 */
import { offersRunsheet, runsheetsAvailable } from '../../../core/runsheets/model';
import type { FeatureModule } from '../types';
import { ItemRunsheets } from './ItemRunsheets';
import { RunsheetsStudioInsert } from './RunsheetsStudioInsert';
const RunsheetsTab = lazyScreen(() => import('./RunsheetsTab'), 'RunsheetsTab');
import { lazyScreen } from '../../components/lazy-screen';

export const runsheetsFeature: FeatureModule = {
  id: 'runsheets',
  projectTabs: [
    {
      key: 'runsheets',
      label: 'Déroulés',
      order: 39,
      group: 'pilotage',
      isAvailable: (ctx) => runsheetsAvailable(ctx.method.definition.modules, ctx.moduleData.runsheets === true),
      render: (ctx) => <RunsheetsTab ctx={ctx} />,
    },
  ],
  itemFieldMarks: [
    {
      key: 'runsheets-item',
      order: 20,
      placement: 'status',
      render: ({ item, type, sheet }) => (sheet && !item.deletedAt && offersRunsheet(sheet.method.definition, type.key) ? <ItemRunsheets key={item.id} item={item} type={type} sheet={sheet} /> : null),
    },
  ],
  studioInserts: [{ key: 'runsheets-block', target: 'types', order: 46, render: (ctx) => <RunsheetsStudioInsert {...ctx} /> }],
};
