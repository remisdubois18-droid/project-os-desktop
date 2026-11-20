/**
 * Bloc `modules.analyses` d'une méthode et règle d'affichage de l'onglet « Analyses » — responsable : chantier BAO-22 (relance
 * D-264, étape R-1). Noyau pur.
 *
 * Réponse du propriétaire (D-264, question 2) : « Selon la méthode (Recommandé) » — « Activé dans le Studio ; absent par défaut
 * des méthodes simples, présent dans les méthodes complètes. » Règle tranchée par la coordination (option A) : l'onglet est
 * présent si (a) la méthode porte le bloc `modules.analyses` (case du Studio) ; ou (b) c'est une méthode complète de la
 * bibliothèque (clé `pret.*`), sans version nouvelle des méthodes figées ; ou (c) le projet a déjà des analyses (écart EC-21 :
 * aucune donnée n'est cachée). Le bloc ne porte aucun réglage : sa forme est `{}`, toute clé est refusée.
 */
import type { Issue } from '../contracts/errors';
import type { MethodDefinition } from '../contracts/method';
import { setModuleBlock } from '../studio/module-blocks';

export const ANALYSES_MODULE_ID = 'analyses';

/**
 * Préfixe réservé aux méthodes prêtes à l'emploi (`METHOD_LIBRARY_PREFIX`, `core/methods/library`) : recopié ici pour ne pas
 * charger la bibliothèque dans l'interface (même choix que `core/documents/field-controls.ts`) ; son égalité est gardée par
 * `tests/unit/bao22-onglet-config.test.ts`.
 */
const LIBRARY_KEY_PREFIX = 'pret.';

/** Contrôle du bloc `modules.analyses` (crochet `validateMethodBlock` du module) : `{}` seulement. */
export function validateAnalysesBlock(block: unknown): Issue[] {
  if (typeof block !== 'object' || block === null || Array.isArray(block)) {
    return [{ path: 'modules.analyses', message: 'Le bloc « modules.analyses » doit être un objet vide ({}).' }];
  }
  return Object.keys(block).map((k) => ({
    path: `modules.analyses.${k}`,
    message: `Le bloc « modules.analyses » ne porte aucun réglage : la clé « ${k} » n’est pas permise.`,
  }));
}

/** Case du Studio : cochée, le brouillon reçoit `modules.analyses: {}` ; décochée, le bloc est retiré. Les autres blocs restent. */
export function withAnalysesTab(def: MethodDefinition, on: boolean): MethodDefinition {
  return setModuleBlock(def, ANALYSES_MODULE_ID, on ? {} : undefined);
}

/** Onglet « Analyses » présent pour ce projet (règles 1 a, 1 b et 1 c ci-dessus). */
export function analysesTabAvailable(input: { methodKey: string; modules: Record<string, unknown> | undefined; hasData: boolean }): boolean {
  if (input.modules?.[ANALYSES_MODULE_ID] !== undefined) return true;
  if (input.methodKey.startsWith(LIBRARY_KEY_PREFIX)) return true;
  return input.hasData;
}
