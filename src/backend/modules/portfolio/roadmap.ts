/**
 * Feuille de route du portefeuille (BAO-17, D-259 ; UC-21) : `portfolio.roadmap`, lecture seule.
 * - Projets, éléments et étapes : `PortfolioService.seenForPlanning` (règle « projet vu » de la synthèse, aucune règle
 *   nouvelle, aucun refus inscrit) ; étapes et fins prévues seulement si elles sont applicables.
 * - Conflits de dépendance et applicabilité des étapes : lus dans `overview(today, includeClosed)` (cache EC-19),
 *   jamais recomptés ; projets écartés par le filtre : ceux de la synthèse.
 * - Calcul : `core/portfolio/roadmap.ts` (pur).
 */
import type { PortfolioRoadmap } from '../../../core/contracts/api/portfolio';
import { computeRoadmapRow, ROADMAP_RULES, roadmapRange } from '../../../core/portfolio/roadmap';
import type { WorkspaceSession } from '../../workspace/session';
import { listFreezes } from './releases';
import type { PortfolioService } from './service';

export function portfolioRoadmap(s: WorkspaceSession, svc: PortfolioService, today: string, includeClosed: boolean): PortfolioRoadmap {
  const overview = svc.overview(today, includeClosed);
  const byId = new Map(overview.rows.map((r) => [r.projectId, r]));
  const rows = svc.seenForPlanning(includeClosed).map(({ project, def, items, phases }) => {
    const ov = byId.get(project.id);
    // Étapes « applicables » dans la synthèse (méthode à étapes) : sinon aucune vue d'étapes n'est passée.
    const phasesRead = ov?.phase.applicable === true;
    return computeRoadmapRow({ project, def, items, phases: phasesRead ? phases : null, dependencyConflicts: ov?.dependencyConflicts ?? 0 }, today);
  });
  const range = roadmapRange(rows, today);
  // L'échelle reste celle des projets : une période hors de l'échelle ne l'allonge pas.
  const freezes = listFreezes(s)
    .filter((f) => f.startsOn <= range.end && f.endsOn >= range.start)
    .map(({ id, title, startsOn, endsOn, projectIds }) => ({ id, title, startsOn, endsOn, projectIds }));
  return { today, includeClosed, rows, range, excluded: { count: overview.excluded.count }, rules: [...ROADMAP_RULES], ...(freezes.length > 0 ? { freezes } : {}) };
}
