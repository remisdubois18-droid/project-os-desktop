/**
 * Méthode fournie « par phases » : exemple générique de cycle de vie (Cadrage → Réalisation → Clôture) avec un
 * jalon de validation humaine à la fin de chaque phase. Aucune règle Exempleville ; modifiable par copie dans le Studio.
 * Toute modification doit incrémenter `version` : une version publiée est immuable. Avant de modifier,
 * figer la version courante dans `phases-<version>.ts` (définition autonome, en littéral) et l'ajouter au catalogue.
 *
 * 1.0.0 : phases, livrables, jalons, clôture ; demandes de changement et références (UC-19).
 *
 * Versions 1.1.0 et 1.2.0 : proposées (risques, budget, charge et type « Document » d'exemple) puis RETIRÉES AVANT
 * TOUTE DIFFUSION, en attente d'une décision humaine (registre de décisions). Numéros réservés : la prochaine version
 * sera au moins 1.3.0 (contrôlé par tests/unit/builtin-frozen.test.ts).
 *
 * Version courante : 1.0.0 (définition autonome dans `phases-1.0.0.ts`).
 */
import { phasesMethod_1_0_0 } from './phases-1.0.0';

export const phasesMethod = phasesMethod_1_0_0;
