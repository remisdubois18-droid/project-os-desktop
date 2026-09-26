/**
 * Méthode fournie « simple » : actions, décisions et réunions, sans phase imposée.
 * Exemple générique de produit (aucune règle Exempleville). Modifiable par copie dans le Studio.
 * Toute modification doit incrémenter `version` : une version publiée est immuable. Avant de modifier,
 * figer la version courante dans `simple-<version>.ts` (définition autonome, en littéral) et l'ajouter au catalogue.
 *
 * 1.1.0 : l'état « Bloquée » des actions signale un blocage (remonté par le cockpit).
 * 1.2.0 : durée calculée des actions ; contrôle « échéance ≥ début » ; alerte « action en cours sans responsable ».
 * 1.3.0 : la vue liste des réunions devient « Registre des réunions » (l'onglet « Réunions » est celui du module).
 * 1.4.0 : risques, lignes budgétaires et cycle d'achat, enveloppe du projet, charge des actions (configurations
 *         recommandées des modules Risques et Finance ; échelles, seuils et catégories d'exemple).
 * 1.5.0 : type « Document » (trait `document`, module Documents) avec un cycle documentaire d'exemple.
 *
 * La version courante est composée de la version figée précédente et d'éléments d'exemple ; son empreinte est
 * vérifiée par tests/unit/builtin-frozen.test.ts : toute modification exige une nouvelle version.
 */
import type { MethodDefinition } from '../../contracts/method';
import { withExampleDocuments } from './examples';
import { simpleMethod_1_4_0 } from './simple-1.4.0';

export const simpleMethod: MethodDefinition = withExampleDocuments({
  ...simpleMethod_1_4_0,
  version: '1.5.0',
  description:
    'Pour démarrer vite : actions suivies en liste, Kanban, planning et calendrier ; décisions ; réunions ; documents ; risques, budget et charge (échelles, seuils et statuts d’exemple, modifiables). Aucune phase imposée.',
});
