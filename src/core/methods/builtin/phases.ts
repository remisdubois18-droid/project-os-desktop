/**
 * Méthode fournie « par phases » : exemple générique de cycle de vie (Cadrage → Réalisation → Clôture) avec un
 * jalon de validation humaine à la fin de chaque phase. Aucune règle Exempleville ; modifiable par copie dans le Studio.
 * Toute modification doit incrémenter `version` : une version publiée est immuable. Avant de modifier,
 * figer la version courante dans `phases-<version>.ts` et l'ajouter au catalogue.
 *
 * 1.0.0 : phases, livrables, jalons, clôture ; demandes de changement et références (UC-19).
 * 1.1.0 : risques, lignes budgétaires et cycle d'achat, enveloppe du projet, charge des actions : configuration
 *         recommandée des modules Risques et Finance. Échelles, seuils, catégories et cycle d'achat sont des
 *         EXEMPLES génériques à adapter (validation métier par un humain).
 *
 * La version courante est composée de la version figée précédente et des configurations recommandées des modules ;
 * son empreinte est vérifiée par tests/unit/builtin-frozen.test.ts : toute modification (y compris des
 * configurations recommandées) exige une nouvelle version.
 */
import type { MethodDefinition } from '../../contracts/method';
import { withRecommendedFinance } from '../../finance/recommended';
import { withRecommendedRisks } from '../../risks/recommended';
import { phasesMethod_1_0_0 } from './phases-1.0.0';

export const phasesMethod: MethodDefinition = withRecommendedRisks(
  withRecommendedFinance({
    ...phasesMethod_1_0_0,
    version: '1.1.0',
    description:
      'Projet découpé en phases génériques (Cadrage, Réalisation, Clôture) avec un jalon de validation à la fin de chaque phase : les prérequis sont contrôlés automatiquement, la décision reste humaine. Changements et références, risques, budget et charge (échelles et seuils d’exemple, modifiables).',
  }),
);
