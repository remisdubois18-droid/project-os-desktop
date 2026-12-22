/**
 * Port « éditions diffusées des points » (D-291) : rempli par `reports` à l’ouverture de l’espace, lu par `portfolio` et `documents`
 * sans import entre modules. L’appelant applique la règle unique `editionsOutOfProgress`.
 * Case vide : rien n’est retiré de l’avancement.
 */

/** Clé du service de session. */
export const REPORT_EDITIONS_SERVICE = 'reports.editions';

export interface ReportEditions {
  /** Documents des éditions diffusées de tous les points du projet ; une annexe illisible n’en donne aucun. */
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
