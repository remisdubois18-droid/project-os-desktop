/**
 * Module d'interface « analyses » — responsable : chantier BAO-22 (D-259 ; rattaché à UC-17, UC-18, UC-19, aucun UC clos).
 * Onglet de projet « Analyses » (groupe « Pilotage », ordre 38), selon la méthode (relance D-264, étape R-1 ; réponse du
 * propriétaire « Selon la méthode ») : présent si la méthode porte le bloc `modules.analyses` (case du Studio), si c'est une
 * méthode complète de la bibliothèque (`pret.*`), ou si le projet a déjà des analyses (`analysesTabAvailable`).
 */
import { analysesTabAvailable } from '../../../core/analyses/config';
import type { FeatureModule } from '../types';
import { AnalysesStudioInsert } from './AnalysesStudioInsert';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const AnalysesTab = lazyScreen(() => import('./AnalysesTab'), 'AnalysesTab');
const AnalysisEditor = lazyScreen(() => import('./editors'), 'AnalysisEditor');
import './analyses.css';
import { lazyScreen } from '../../components/lazy-screen';

export const analysesFeature: FeatureModule = {
  id: 'analyses',
  sections: [],
  projectTabs: [
    {
      key: 'analyses',
      label: 'Analyses',
      order: 38,
      group: 'pilotage',
      isAvailable: (ctx) =>
        analysesTabAvailable({ methodKey: ctx.method.key, modules: ctx.method.definition.modules, hasData: ctx.moduleData.analyses === true }),
      render: (ctx) => <AnalysesTab ctx={ctx} />,
    },
  ],
  renderAnalysis: (ctx, record, canWrite) => <AnalysisEditor key={record.id} ctx={ctx} record={record} canWrite={canWrite} />,
  studioInserts: [{ key: 'analyses-block', target: 'types', order: 45, render: (ctx) => <AnalysesStudioInsert {...ctx} /> }],
};
