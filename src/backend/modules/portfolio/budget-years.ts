/** Budget de tous les projets par année (D-1535) : les projets et les éléments de la synthèse, gardés tant que la base n'a pas changé. Lecture seule. */
import type { PortfolioBudgetYears } from '../../../core/contracts/api/portfolio-budget';
import { projectBudgetYears } from '../../../core/portfolio/budget-years';
import type { PortfolioService } from './service';

export function portfolioBudgetYears(svc: PortfolioService, today: string, includeClosed: boolean): PortfolioBudgetYears {
  return svc.remember(`budget-years|${today}|${includeClosed}`, () => {
    const { rows, unreadable } = svc.overview(today, includeClosed);
    const program = new Map(rows.map((r) => [r.projectId, r.program]));
    return {
      projects: svc.seenForPlanning(includeClosed).map(({ project, def, items }) => ({
        projectId: project.id,
        code: project.code,
        name: project.name,
        program: program.get(project.id) ?? null,
        ...projectBudgetYears(def, items, project.fields, today),
      })),
      ...(unreadable ? { unreadable } : {}),
    };
  });
}
