/**
 * Port « règle des événements de module » de l'historique (COORD-FUITES-D268 : fuite 5, relance 1 D4 (b), relance 2 D5 ; CH-174,
 * CH-185) — contrat d'un service de session, partagé par le module qui le fournit et par ceux qui le lisent, sans import entre
 * modules (même façon que `RESOURCE_ASSIGNMENTS_SERVICE` ou `PEOPLE_DIRECTORY_SERVICE`).
 *
 * Le module `access` inscrit le port à l'ouverture de l'espace (`session.service`, à la construction d'`AccessService`) ; la règle
 * n'a qu'une implémentation (`moduleEventReader`, `src/backend/modules/access/service.ts`). Le Journal
 * (`src/backend/modules/backup/audit.ts`) le retrouve par la même clé. Sans module `access` : rien à décider (`NO_HISTORY_MODULE_RULE`).
 */

/** Clé du service de session. */
export const HISTORY_MODULE_RULE_SERVICE = 'access.historyModuleRule';

/** Ce que la règle lit d'un événement de l'historique : son projet, son genre d'entité et ses données (réunion rattachée). */
export interface HistoryModuleEvent {
  projectId: string | null;
  entityKind?: unknown;
  data?: unknown;
}

export interface HistoryModuleRule {
  /**
   * Lecteur d'un appel (décisions mémorisées le temps de l'appel) pour ce compte actif ; compte inconnu ou inactif : décision sans
   * compte. Rend, pour un événement : le compte lit-il le module dont il parle ?
   */
  readerFor(accountId: string | null): (event: HistoryModuleEvent) => boolean;
}

/** Sans module `access` (ou hors mode équipe) : la règle ne retire rien. */
export const NO_HISTORY_MODULE_RULE: HistoryModuleRule = { readerFor: () => () => true };
