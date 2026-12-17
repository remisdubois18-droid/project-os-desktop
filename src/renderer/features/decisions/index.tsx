/**
 * Module d'interface « decisions » — responsable : chantier REGISTRE-DECISIONS (audit du 2026-12-11, FUN-07, US-032 ; D-317).
 * Onglet de projet « Registre des décisions » (groupe « pilotage ») et rubrique d'espace du même nom. L'onglet existe si la méthode
 * peut produire une décision : un type de trait `decision`, des étapes (jalons) ou un type de trait `document` (visas).
 */
import type { MethodDefinition } from '../../../core/contracts/method';
import { decisionTypes } from '../../../core/decisions';
import { typesWithTrait } from '../../../core/domain/method-model';
import type { FeatureModule } from '../types';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const DecisionsPage = lazyScreen(() => import('./DecisionsPage'), 'DecisionsPage');
const DecisionsTab = lazyScreen(() => import('./DecisionsTab'), 'DecisionsTab');
import './decisions.css';
import { lazyScreen } from '../../components/lazy-screen';

/** Clé de l'onglet du registre (onglet de module : `tab:decisions` dans la barre du projet). */
export const DECISIONS_TAB_KEY = 'decisions';

export function decisionsAvailable(def: MethodDefinition): boolean {
  return decisionTypes(def).length > 0 || def.phases.length > 0 || typesWithTrait(def, 'document').length > 0;
}

export const decisionsFeature: FeatureModule = {
  id: 'decisions',
  sections: [{ key: 'decisions', label: 'Registre des décisions', order: 5.5, render: () => <DecisionsPage /> }],
  projectTabs: [
    {
      key: DECISIONS_TAB_KEY,
      label: 'Registre des décisions',
      order: 23,
      group: 'pilotage',
      isAvailable: (ctx) => decisionsAvailable(ctx.method.definition),
      // S2 (audit de simplicité) : la page porte son propre bouton de création ; pas de second bouton bleu dans l'en-tête du projet.
      render: (ctx) => <DecisionsTab ctx={ctx} />,
    },
  ],
};
