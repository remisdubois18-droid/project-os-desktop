/**
 * Port « dernier événement gardé par l'historique » (COORD-FUITES-D268, relance 3, B1 ; CH-187) — contrat d'un service de session,
 * partagé par le module qui le fournit (`access`) et par celui qui le lit (`portfolio`, colonne « Dernière activité »), sans import
 * entre modules.
 *
 * La règle n'a qu'une implémentation : le filtre de `history.list` (`completedHistoryPage`, `src/backend/modules/access/service.ts`).
 * La « Dernière activité » d'un projet, pour un compte, est le premier événement de `history.list({ projectId, limit: 1 })` tel que
 * ce filtre le lui rend — jamais le dernier événement brut du projet.
 *
 * Le service de session est une **case** que le module `access` remplit (`provideHistoryLastKept`) et que le lecteur relit à chaque
 * appel (`historyLastKeptOf`) : l'ordre des deux n'a pas d'effet (un repli inscrit le premier ne masque jamais la règle).
 */
import type { HistoryEvent } from '../contracts/entities';

/** Clé du service de session. */
export const HISTORY_LAST_KEPT_SERVICE = 'access.historyLastKept';

export interface HistoryLastKept {
  /**
   * Par projet, le dernier événement que le filtre de l'historique garde à ce compte actif (réduit comme `history.list` le rend) ;
   * projet absent de la table : aucun événement gardé. `null` : rien n'est filtré (hors mode équipe) — l'appelant lit le dernier
   * événement brut.
   */
  lastOf(accountId: string | null, projectIds: readonly string[]): Map<string, HistoryEvent> | null;
}

interface Slot {
  rule: HistoryLastKept | null;
}

/** Ce que le port lit d'une session d'espace (`WorkspaceSession.service`). */
interface SessionServices {
  service<T>(key: string, factory: () => T): T;
}

const slotOf = (s: SessionServices): Slot => s.service<Slot>(HISTORY_LAST_KEPT_SERVICE, () => ({ rule: null }));

/** Inscription par le module `access` (à la construction de son service, donc avant toute décision en équipe). */
export function provideHistoryLastKept(s: SessionServices, rule: HistoryLastKept): void {
  slotOf(s).rule = rule;
}

/**
 * Règle inscrite, ou `null` : aucun module `access` sur ce poste — le mode équipe n'y existe pas (aucune décision, aucun filtre),
 * il n'y a rien à retirer.
 */
export function historyLastKeptOf(s: SessionServices): HistoryLastKept | null {
  return slotOf(s).rule;
}
