/**
 * Port « règle des événements de module » de l'historique (COORD-FUITES-D268 : fuite 5, relance 1 D4 (b), relance 2 D5 ; CH-174,
 * CH-185) — contrat d'un service de session, partagé par le module qui le fournit et par ceux qui le lisent, sans import entre
 * modules (même façon que `RESOURCE_ASSIGNMENTS_SERVICE` ou `PEOPLE_DIRECTORY_SERVICE`).
 *
 * Le module `access` inscrit la règle à l'ouverture de l'espace (`provideHistoryModuleRule`, à la construction d'`AccessService`,
 * que son `onSessionOpen` crée) ; la règle n'a qu'une implémentation (`moduleEventReader`, `src/backend/modules/access/service.ts`).
 * Le Journal (`src/backend/modules/backup/audit.ts`) la relit par `historyModuleRuleOf`. Sans règle inscrite : repli fermé.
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

/**
 * Repli **fermé** (relance 3 de COORD-FUITES-D268, m3) : sans règle inscrite, aucun événement soumis à la règle n'est rendu. Le
 * Journal ne la demande que pour un compte qui n'administre pas un espace d'équipe (`AccountJournal`) : une décision d'accès est
 * alors installée, donc le module `access` est là et sa règle inscrite — le repli ne sert que si elle manque par accident, et il
 * ne révèle rien.
 */
export const CLOSED_HISTORY_MODULE_RULE: HistoryModuleRule = { readerFor: () => () => false };

/** Case du service de session : remplie par `access`, relue à chaque appel par le lecteur. */
interface Slot {
  rule: HistoryModuleRule | null;
}

/** Ce que le port lit d'une session d'espace (`WorkspaceSession.service`). */
interface SessionServices {
  service<T>(key: string, factory: () => T): T;
}

const slotOf = (s: SessionServices): Slot => s.service<Slot>(HISTORY_MODULE_RULE_SERVICE, () => ({ rule: null }));

/**
 * Inscription de la règle par le module `access`. Le service de session est une **case** : `WorkspaceSession.service` garde la
 * première fabrique appelée, donc un lecteur passé avant l'inscription y aurait laissé son repli pour toute la session ; avec la
 * case, l'ordre n'a pas d'effet (m3).
 */
export function provideHistoryModuleRule(s: SessionServices, rule: HistoryModuleRule): void {
  slotOf(s).rule = rule;
}

/** Règle inscrite, sinon le repli fermé. */
export function historyModuleRuleOf(s: SessionServices): HistoryModuleRule {
  return slotOf(s).rule ?? CLOSED_HISTORY_MODULE_RULE;
}
