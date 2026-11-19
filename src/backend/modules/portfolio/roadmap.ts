/**
 * Feuille de route du portefeuille (BAO-17, D-259 ; UC-21) : `portfolio.roadmap`, lecture seule.
 * - Projets, éléments et étapes : `PortfolioService.seenForPlanning` (règle « projet vu » de la synthèse, aucune règle
 *   nouvelle, aucun refus inscrit) ; étapes et fins prévues seulement si la fiche est lue.
 * - Conflits de dépendance et applicabilité des étapes : lus dans `overview(today, includeClosed)` (cache EC-19),
 *   jamais recomptés ; projets écartés par le filtre : ceux de la synthèse.
 * - Calcul : `core/portfolio/roadmap.ts` (pur).
 */
import type { PortfolioRoadmap } from '../../../core/contracts/api/portfolio';
import { computeRoadmapRow, ROADMAP_RULES, roadmapRange } from '../../../core/portfolio/roadmap';
import type { PortfolioService } from './service';

export function portfolioRoadmap(svc: PortfolioService, today: string, includeClosed: boolean): PortfolioRoadmap {
  const overview = svc.overview(today, includeClosed);
  const byId = new Map(overview.rows.map((r) => [r.projectId, r]));
  const rows = svc.seenForPlanning(includeClosed).map(({ project, card, def, items, phases }) => {
    const ov = byId.get(project.id);
    // Étapes « applicables » dans la synthèse (fiche lue, méthode à étapes) : sinon aucune vue d'étapes n'est passée.
    const phasesRead = card && ov?.phase.applicable === true;
    return computeRoadmapRow({ project, def, items, phases: phasesRead ? phases : null, card, dependencyConflicts: ov?.dependencyConflicts ?? 0 }, today);
  });
  return { today, includeClosed, rows, range: roadmapRange(rows, today), excluded: { count: overview.excluded.count }, rules: [...ROADMAP_RULES] };
}
