/**
 * État d'un objectif et chiffres d'un programme (D-578), calculés à la lecture. Le logiciel compare la mesure à la cible et au temps
 * passé ; il ne juge pas un programme. Un montant inconnu, une autre devise ou un objectif sans mesure est dit, jamais compté pour zéro.
 */
import { bareCurrency } from '../vat';
import type { PortfolioProjectRow } from '../contracts/api/portfolio';
import type { PortfolioProgram } from '../contracts/api/portfolio-demand';
import type { GoalMeasure, PortfolioGoal } from '../contracts/api/portfolio-goals';
import { dayNumber } from '../domain/dates';
import { calendarLate, lateBy, type LateCounter } from '../domain/late-days';
import { plural } from '../domain/text';
import { formatAmount, roundAmount, sumAmounts } from '../finance/format';
import { groupTotals, type PortfolioGroupTotal } from './programs';

/** Du plus pressant au plus calme : l'ordre des listes. */
export const GOAL_STATES = ['late', 'behind', 'unmeasured', 'ontrack', 'reached'] as const;
export type GoalState = (typeof GOAL_STATES)[number];

/** Retard toléré sur la ligne droite entre le début et l'échéance, avant de dire « à surveiller ». */
const BEHIND_MARGIN = 0.1;

export interface GoalStatus {
  state: GoalState;
  label: string;
  /** Dernière mesure à la date de lecture. */
  last: GoalMeasure | null;
  /** Part du chemin faite (0 à 1), du départ à la cible ; null sans mesure. */
  progress: number | null;
  /** En jours du calendrier, pour trier et compter ; `label` dit le retard comme la personne le compte. */
  lateDays: number;
}

/** `count` : comment la personne compte un retard (D-620). */
export function goalStatus(g: Pick<PortfolioGoal, 'kind' | 'start' | 'target' | 'startsOn' | 'dueOn' | 'measures' | 'owner'>, today: string, count: LateCounter = calendarLate): GoalStatus {
  const last = g.measures.filter((m) => m.on <= today).at(-1) ?? null;
  const [start, target] = g.kind === 'fact' ? [0, 1] : [g.start, g.target];
  // Atteint se juge sur les valeurs telles qu'elles s'écrivent : « 100 % sur 100 % » est atteint.
  const progress = last === null ? null : roundAmount(last.value) === roundAmount(target) ? 1 : Math.min(1, Math.max(0, (last.value - start) / (target - start)));
  const lateDays = g.dueOn && g.dueOn < today ? dayNumber(today) - dayNumber(g.dueOn) : 0;
  const done = (state: GoalState, label: string): GoalStatus => ({ state, label, last, progress, lateDays: state === 'late' ? lateDays : 0 });
  if (progress === 1) return done('reached', 'Atteint');
  if (lateDays > 0) return done('late', lateBy('En retard', count(g.dueOn!, today, g.owner)));
  if (progress === null) return done('unmeasured', 'Pas encore mesuré');
  if (g.kind === 'number' && g.startsOn && g.dueOn && g.startsOn < g.dueOn && today > g.startsOn) {
    const elapsed = (dayNumber(today) - dayNumber(g.startsOn)) / (dayNumber(g.dueOn) - dayNumber(g.startsOn));
    return progress < elapsed - BEHIND_MARGIN ? done('behind', 'À surveiller') : done('ontrack', 'Dans les temps');
  }
  // Rien à quoi comparer (oui ou non, pas de début ou d'échéance) : on ne dit pas « dans les temps ».
  return done('ontrack', 'En cours');
}

/** « 62 % », « 4 200 dossiers », « Oui ». */
export function goalValue(g: Pick<PortfolioGoal, 'kind' | 'unit'>, value: number): string {
  if (g.kind === 'fact') return value >= 1 ? 'Oui' : 'Non';
  return g.unit ? `${formatAmount(value)} ${g.unit}` : formatAmount(value);
}

/** Objectifs les plus pressants d'abord, puis par échéance. */
export function sortGoals<T extends PortfolioGoal>(goals: readonly T[], today: string): T[] {
  const rank = new Map(goals.map((g) => [g.id, GOAL_STATES.indexOf(goalStatus(g, today).state)]));
  return [...goals].sort((a, b) => rank.get(a.id)! - rank.get(b.id)! || (a.dueOn ?? '9999').localeCompare(b.dueOn ?? '9999') || a.title.localeCompare(b.title, 'fr', { numeric: true }));
}

export interface ProgramFigures {
  totals: PortfolioGroupTotal;
  /** Montants des projets dans la devise du programme ; null : aucun montant saisi. */
  planned: number | null;
  committed: number | null;
  actual: number | null;
  /** Le plus grand du prévu, du commandé et du payé au-delà de l'enveloppe ; null : l'enveloppe suffit ou n'est pas saisie. */
  over: number | null;
  goals: { total: number; reached: number; late: number; behind: number };
  /** Le programme devait être fini et des éléments restent ouverts. */
  lateDays: number;
  /** Ce que les montants laissent de côté, en phrases. */
  notes: string[];
}

const NOTHING: PortfolioGroupTotal = { key: '', label: '', projectIds: [], done: 0, counted: 0, ratio: null, overdue: 0, blocked: 0, pendingDecisions: 0, dependencyConflicts: 0 };

/** `rows` : tous les projets de la synthèse, clôturés compris (leur budget reste dépensé). */
export function programFigures(p: PortfolioProgram, rows: readonly PortfolioProjectRow[], goals: readonly PortfolioGoal[], today: string): ProgramFigures {
  const mine = rows.filter((r) => r.program?.id === p.id);
  const totals = groupTotals(mine, 'program')[0] ?? { ...NOTHING, key: p.id, label: p.name };
  const budgets = mine.map((r) => (r.budget.applicable && r.budget.value.entered?.length ? r.budget.value : null));
  // TVA (D-1154) : jamais du HT et du TTC dans la même somme. La base la plus répandue compte, les autres projets sont dits à part.
  const near = budgets.flatMap((b) => (b && bareCurrency(b.currency) === bareCurrency(p.currency) ? [b.currency] : []));
  const usual = near.includes(p.currency) ? p.currency : ([...new Set(near)].sort((a, b) => near.filter((x) => x === b).length - near.filter((x) => x === a).length || a.localeCompare(b, 'fr'))[0] ?? p.currency);
  const known = budgets.flatMap((b) => (b && b.currency === usual ? [b] : []));
  const sum = (m: 'planned' | 'committed' | 'actual') => {
    const values = known.flatMap((b) => (b.entered!.includes(m) && b[m] !== null ? [b[m]] : []));
    return values.length > 0 ? sumAmounts(values) : null;
  };
  const amounts = { planned: sum('planned'), committed: sum('committed'), actual: sum('actual') };
  const most = Math.max(...Object.values(amounts).map((v) => v ?? 0));
  const foreign = budgets.filter((b) => b && b.currency !== usual).length;
  const without = budgets.filter((b) => b === null).length;
  const states = goals.filter((g) => g.programId === p.id && g.archivedAt === null).map((g) => goalStatus(g, today).state);
  const count = (s: GoalState) => states.filter((x) => x === s).length;
  const open = mine.some((r) => r.status === 'active');
  return {
    totals,
    ...amounts,
    over: p.envelope !== null && most > p.envelope ? sumAmounts([most, -p.envelope]) : null,
    goals: { total: states.length, reached: count('reached'), late: count('late'), behind: count('behind') },
    lateDays: p.endsOn && p.endsOn < today && open ? dayNumber(today) - dayNumber(p.endsOn) : 0,
    notes: [
      ...(usual !== p.currency ? [`Montants des projets en ${usual}.`] : []),
      ...(foreign ? [`${plural(foreign, 'projet', 'projets')} hors des montants : la devise n’est pas ${usual}.`] : []),
      ...(without && mine.length ? [`${plural(without, 'projet', 'projets')} sans budget saisi.`] : []),
    ],
  };
}
