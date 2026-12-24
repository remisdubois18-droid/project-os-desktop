/**
 * Service du module « planning » (CAL-h, D-175) : les jours non travaillés des responsables des éléments d'un Planning. Le serveur lit lui-même les éléments du projet, la
 * méthode et les calendriers (`readCalendars`, lecteur unique des jours de travail, D-142) ; **le calcul est le noyau** (`planningDays`) ; l'écran n'envoie aucun calendrier.
 * Lire n'écrit rien. Le serveur ne calcule aucun « aujourd'hui » : la fenêtre vient de l'écran (jours locaux).
 * Reprise H1 (ORCH) : les calendriers sont lus pour ce projet ; un projet emprunté compte avec les jours portés par le prêt, une copie illisible est refusée
 * (`carried_unreadable`), jamais remplacée par les jours de l'emprunteur.
 */
import type { PlanningDays } from '../../../core/contracts/api/planning';
import { PosError } from '../../../core/contracts/errors';
import { shownSpans } from '../../../core/domain/wbs-rollup';
import { planningDays } from '../../../core/domain/workday-spans';
import type { WorkspaceSession } from '../../workspace/session';
import { readCalendars } from '../workcal/read';

export class PlanningService {
  constructor(private readonly s: WorkspaceSession) {}

  workdays(p: { projectId: string; viewKey: string; from: string; to: string }): PlanningDays {
    const project = this.s.projects.get(p.projectId);
    const def = this.s.projects.methodOf(project);
    const view = def.views.find((v) => v.key === p.viewKey);
    if (!view || view.kind !== 'timeline') throw new PosError('VALIDATION', 'Cette vue n’est pas un planning : les jours non travaillés ne se lisent que pour un planning.');
    const items = this.s.items.listReadable({ projectId: p.projectId });
    return { projectId: p.projectId, ...planningDays({ calendars: readCalendars(this.s.db, { projectId: p.projectId }), def, items, typeKeys: view.typeKeys, spanOf: shownSpans(def, items, view.typeKeys).of, from: p.from, to: p.to }) };
  }
}
