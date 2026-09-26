/**
 * Méthode fournie « simple » : actions, décisions et réunions, sans phase imposée.
 * Exemple générique de produit (aucune règle Exempleville). Modifiable par copie dans le Studio.
 * Toute modification doit incrémenter `version` : une version publiée est immuable. Avant de modifier,
 * figer la version courante dans `simple-<version>.ts` et l'ajouter au catalogue.
 *
 * 1.1.0 : l'état « Bloquée » des actions signale un blocage (remonté par le cockpit).
 * 1.2.0 : durée calculée des actions ; contrôle « échéance ≥ début » ; alerte « action en cours sans responsable ».
 * 1.3.0 : la vue liste des réunions devient « Registre des réunions » (l'onglet « Réunions » est celui du module).
 * 1.4.0 : risques (cotation probabilité × impact, matrice), lignes budgétaires et cycle d'achat, enveloppe du projet,
 *         charge des actions : configuration recommandée des modules Risques et Finance. Échelles, seuils, catégories
 *         et cycle d'achat sont des EXEMPLES génériques à adapter (validation métier par un humain).
 *
 * La version courante est composée de la version figée précédente et des configurations recommandées des modules ;
 * son empreinte est vérifiée par tests/unit/builtin-frozen.test.ts : toute modification (y compris des
 * configurations recommandées) exige une nouvelle version.
 */
import type { MethodDefinition } from '../../contracts/method';
import { withRecommendedFinance } from '../../finance/recommended';
import { withRecommendedRisks } from '../../risks/recommended';
import { simpleMethod_1_3_0 } from './simple-1.3.0';

export const simpleMethod: MethodDefinition = withRecommendedRisks(
  withRecommendedFinance({
    ...simpleMethod_1_3_0,
    version: '1.4.0',
    description:
      'Pour démarrer vite : actions suivies en liste, Kanban, planning et calendrier ; décisions ; réunions ; risques, budget et charge (échelles et seuils d’exemple, modifiables). Aucune phase imposée.',
  }),
);
