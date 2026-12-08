/**
 * Port « éditions diffusées des points » (MANDAT-AUTONOMIE, tranche l3-5c ; D-288, D-291 Q26 : une édition diffusée « n'entre pas dans
 * l'avancement ni dans les indicateurs ») — contrat d'un service de session, partagé par le module qui le fournit (`reports`) et par
 * ceux qui le lisent (`portfolio` : « Avancement global » et ligne du projet ; `documents` : « éléments terminés » et « ouverts » d'un
 * document généré), sans import entre modules. Même forme que `core/access/history-last-kept.ts`.
 *
 * La lecture n'a qu'une implémentation : celle des annexes des points (`editionDocumentIdsOf`, `src/backend/modules/reports/service.ts`),
 * aussi employée par le service des points à la création d'un point. Le lecteur applique ensuite la règle unique
 * `editionsOutOfProgress` (`edition-progress.ts`) aux seuls éléments que le compte lit : le port ne rend que des identifiants, jamais
 * une information d'élément.
 *
 * Le service de session est une **case** que le module `reports` remplit à l'ouverture de l'espace (`provideReportEditions`) et que le
 * lecteur relit à chaque appel (`reportEditionsOf`) : l'ordre des deux n'a pas d'effet. Case vide : rien n'est retiré (le compte d'avant).
 */

/** Clé du service de session. */
export const REPORT_EDITIONS_SERVICE = 'reports.editions';

export interface ReportEditions {
  /**
   * Documents des éditions diffusées de tous les points du projet, lus dans les annexes ; une annexe illisible n'en donne aucun.
   * Aucune réduction au lecteur : l'appelant ne retient que les éléments qu'il lit (`editionsOutOfProgress`).
   */
  editionIdsOf(projectId: string): string[];
}

interface Slot {
  rule: ReportEditions | null;
}

/** Ce que le port lit d'une session d'espace (`WorkspaceSession.service`). */
interface SessionServices {
  service<T>(key: string, factory: () => T): T;
}

const slotOf = (s: SessionServices): Slot => s.service<Slot>(REPORT_EDITIONS_SERVICE, () => ({ rule: null }));

/** Inscription par le module `reports` (`onSessionOpen`). */
export function provideReportEditions(s: SessionServices, rule: ReportEditions): void {
  slotOf(s).rule = rule;
}

/** Lecture inscrite, ou `null` : aucun module des points sur ce poste — rien n'est retiré. */
export function reportEditionsOf(s: SessionServices): ReportEditions | null {
  return slotOf(s).rule;
}
