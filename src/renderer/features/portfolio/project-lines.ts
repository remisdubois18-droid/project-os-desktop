/** Lignes de projets du portefeuille : ce que compare chaque titre (D-1540) et ce que propose le clic droit (D-1541). « Sans objet » reste à la fin. */
import type { Indicator, PortfolioProjectRow } from '../../../core/contracts/api/portfolio';
import type { SortColumn, SortColumns, SortValue } from '../../../core/domain/table-sort';
import type { MenuEntry } from '../../components/Menu';
import type { PortfolioWeatherData } from './PortfolioWeather';

type Column = SortColumn<PortfolioProjectRow>;
const of = <T>(ind: Indicator<T>, value: (v: T) => SortValue): SortValue => (ind.applicable ? value(ind.value) : null);
const count = (ind: Indicator<unknown[]>): number => (ind.applicable ? ind.value.length : 0);

const project: Column = { value: (r) => r.name };
const progress: Column = { value: (r) => of(r.progress, (p) => p.ratio), first: -1 };
const overdue: Column = { value: (r) => of(r.overdue, (l) => l.length), first: -1 };
const milestone: Column = { value: (r) => of(r.nextMilestone, (m) => m?.date) };

/** « Blocages » : les éléments bloqués, puis les autres signaux écrits dans la même case. */
export const SYNTHESIS_SORTS: SortColumns<PortfolioProjectRow> = {
  project,
  progress,
  blocked: { value: (r) => [count(r.blocked), count(r.pendingDecisions), r.dependencyConflicts], first: -1 },
  overdue,
  milestone,
};

const WEATHERS: readonly string[] = ['bad', 'watch', 'good'];

export function detailSorts(weather: PortfolioWeatherData | undefined): SortColumns<PortfolioProjectRow> {
  const levels = new Map(weather?.weather.map((w) => [w.projectId, WEATHERS.indexOf(w.weather)]));
  return {
    project,
    weather: { value: (r) => levels.get(r.projectId) },
    method: { value: (r) => r.methodName },
    phase: { value: (r) => of(r.phase, (p) => [p.position ?? p.count + 1, p.label]) },
    milestone,
    progress,
    overdue,
    blocked: { value: (r) => of(r.blocked, (l) => l.length), first: -1 },
    decisions: { value: (r) => of(r.pendingDecisions, (l) => l.length), first: -1 },
    // Chaque méthode a ses niveaux : le plus haut de l'échelle d'abord, puis le nombre de risques à ce niveau, puis les risques ouverts.
    risks: { value: (r) => of(r.risks, (v) => [v.highest ? (v.highest.isTopOfScale ? 2 : 1) : 0, v.highest?.count ?? 0, v.open]), first: -1 },
    budget: { value: (r) => of(r.budget, (b) => (b.planned === null ? null : [b.currency, b.planned])), first: -1 },
    conflicts: { value: (r) => (r.status === 'active' || r.dependencyConflicts > 0 ? r.dependencyConflicts : null), first: -1 },
    activity: { value: (r) => r.lastActivity?.at, first: -1 },
  };
}

/** Le projet, puis ses rubriques ; celle qui est sans objet pour sa méthode n'est pas proposée. */
export function projectEntries(row: PortfolioProjectRow, open: (projectId: string, tab: string) => void): MenuEntry[] {
  const go = (key: string, label: string, tab: string, shown = true): MenuEntry[] => (shown ? [{ key, label, onSelect: () => open(row.projectId, tab) }] : []);
  return [
    ...go('open', 'Ouvrir le projet', 'cockpit'),
    ...go('overdue', 'Voir ce qui est en retard', row.tabs.overdue, count(row.overdue) > 0),
    ...go('risks', 'Voir ses risques', row.tabs.risks, row.risks.applicable),
    ...go('budget', 'Voir son budget', row.tabs.budget, row.budget.applicable),
    ...go('dependencies', 'Voir ses dépendances', row.tabs.dependencies),
  ];
}
