/**
 * Méthode fournie « par phases » : exemple générique de cycle de vie (Cadrage → Réalisation → Clôture) avec un
 * jalon de validation humaine à la fin de chaque phase. Aucune règle Exempleville ; modifiable par copie dans le Studio.
 * Toute modification doit incrémenter `version` : une version publiée est immuable. Avant de modifier,
 * figer la version courante dans `phases-<version>.ts` (définition autonome, en littéral) et l'ajouter au catalogue.
 *
 * 1.0.0 : phases, livrables, jalons, clôture ; demandes de changement et références (UC-19).
 * 1.1.0 : risques, lignes budgétaires et cycle d'achat, enveloppe du projet, charge des actions (configurations
 *         recommandées des modules Risques et Finance ; échelles, seuils et catégories d'exemple).
 * 1.2.0 : type « Document » (trait `document`, module Documents) avec un cycle documentaire d'exemple.
 *
 * La version courante est composée de la version figée précédente et d'éléments d'exemple ; son empreinte est
 * vérifiée par tests/unit/builtin-frozen.test.ts : toute modification exige une nouvelle version.
 */
import type { MethodDefinition } from '../../contracts/method';
import { withExampleDocuments } from './examples';
import { phasesMethod_1_1_0 } from './phases-1.1.0';

export const phasesMethod: MethodDefinition = withExampleDocuments({
  ...phasesMethod_1_1_0,
  version: '1.2.0',
  description:
    'Projet découpé en phases génériques (Cadrage, Réalisation, Clôture) avec un jalon de validation à la fin de chaque phase : les prérequis sont contrôlés automatiquement, la décision reste humaine. Changements et références, documents, risques, budget et charge (échelles, seuils et statuts d’exemple, modifiables).',
});
