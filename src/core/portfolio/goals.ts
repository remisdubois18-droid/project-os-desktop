/**
 * État d'un objectif et chiffres d'un programme (D-578), calculés à la lecture. Le logiciel compare la mesure à la cible et au temps
 * passé ; il ne juge pas un programme. Un montant inconnu, une autre devise ou un objectif sans mesure est dit, jamais compté pour zéro.
 */
import { bareCurrency, exceeds, sumRoundings, vatSlack } from '../vat';
import type { PortfolioProjectRow } from '../contracts/api/portfolio';
import type { PortfolioProgram } from '../contracts/api/portfolio-demand';
import type { GoalMeasure, PortfolioGoal } from '../contracts/api/portfolio-goals';
import { dayNumber } from '../domain/dates';
import { calendarLate, lateBy, type LateCounter } from '../domain/late-days';
import { plural } from '../domain/text';
import { formatAmount, formatMoney, roundAmount, sumAmounts } from '../finance/format';
import { sameMoney, usualCurrency } from './currency';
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

/** Un oui ou non ne se constate que par 1 ou 0 : une autre valeur a été notée par un collègue pendant que l'objectif était un nombre (D-1170). */
export const isFactValue = (value: number): boolean => value === 0 || value === 1;

/** `count` : comment la personne compte un retard (D-620). */
export function goalStatus(g: Pick<PortfolioGoal, 'kind' | 'start' | 'target' | 'startsOn' | 'dueOn' | 'measures' | 'owner'>, today: string, count: LateCounter = calendarLate): GoalStatus {
  const last = g.measures.filter((m) => m.on <= today && (g.kind === 'number' || isFactValue(m.value))).at(-1) ?? null;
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

/**
 * D-1060 : un objectif qui suit ses projets reçoit pour mesure du jour leur part faite, par la même règle que le programme (éléments terminés
 * sur éléments comptés, projets clôturés compris). Rien à compter : aucune mesure, jamais zéro. Un projet cité absent d'ici se dit (`leftOut`, D-1170). `rows` : tous les projets de la synthèse.
 */
export function withProjectProgress<T extends PortfolioGoal>(goals: readonly T[], rows: readonly PortfolioProjectRow[], today: string): T[] {
  const here = new Set(rows.map((r) => r.projectId));
  return goals.map((g) => {
    if (g.source !== 'projects') return g;
    let [done, counted] = [0, 0];
    for (const r of rows) {
      if (!r.progress.applicable || !g.projectIds.includes(r.projectId)) continue;
      done += r.progress.value.done;
      counted += r.progress.value.counted;
    }
    // « 100 % » veut dire fini : un reste, même petit, se lit encore.
    const value = done === counted ? 100 : Math.min(99, Math.round((done / counted) * 100));
    const leftOut = g.projectIds.filter((id) => !here.has(id)).length;
    return { ...g, ...(leftOut > 0 ? { leftOut } : {}), measures: counted === 0 ? [] : [{ on: today, value, note: '' }] };
  });
}

/** « 2 projets non comptés : absents de cet ordinateur, ou dans la corbeille » ; vide : tous sont comptés. */
export const leftOutText = (n: number | undefined): string => (n ? `${plural(n, 'projet non compté : absent de cet ordinateur, ou dans la corbeille', 'projets non comptés : absents de cet ordinateur, ou dans la corbeille')}` : '');

/** « 12 000 € », « 35 heures par mois ». */
export const gainText = (amount: number, unit: string): string => `${formatAmount(amount)} ${unit}`;

export interface GoalGainStatus {
  planned: number | null;
  /** Somme des gains notés jusqu'à la date de lecture ; `null` : rien de noté. */
  obtained: number | null;
}

/** D-1061 : ce qui est prévu et ce qui est obtenu ; `null` quand l'objectif ne porte ni l'un ni l'autre. */
export function goalGain(g: Pick<PortfolioGoal, 'gainPlanned' | 'gains'>, today: string): GoalGainStatus | null {
  const known = g.gains.filter((x) => x.on <= today);
  if (g.gainPlanned === null && known.length === 0) return null;
  return { planned: g.gainPlanned, obtained: known.length > 0 ? sumAmounts(known.map((x) => x.amount)) : null };
}

/** « 12 000 € sur 40 000 € prévus » ; rien de noté : « 40 000 € prévus, rien de noté ». */
export function gainSentence(gain: GoalGainStatus, unit: string): string {
  if (gain.obtained === null) return `${gainText(gain.planned!, unit)} prévus, rien de noté`;
  return gain.planned === null ? `${gainText(gain.obtained, unit)} obtenus` : `${gainText(gain.obtained, unit)} obtenus sur ${gainText(gain.planned, unit)} prévus`;
}

/** « 62 % », « 4 200 dossiers », « Oui ». */
export function goalValue(g: Pick<PortfolioGoal, 'kind' | 'unit'>, value: number): string {
  if (g.kind === 'fact' && isFactValue(value)) return value === 1 ? 'Oui' : 'Non';
  return g.unit ? `${formatAmount(value)} ${g.unit}` : formatAmount(value);
}

/** Objectifs les plus pressants d'abord, puis par échéance. */
export function sortGoals<T extends PortfolioGoal>(goals: readonly T[], today: string): T[] {
  const rank = new Map(goals.map((g) => [g.id, GOAL_STATES.indexOf(goalStatus(g, today).state)]));
  return [...goals].sort((a, b) => rank.get(a.id)! - rank.get(b.id)! || (a.dueOn ?? '9999').localeCompare(b.dueOn ?? '9999') || a.title.localeCompare(b.title, 'fr', { numeric: true }));
}

export interface ProgramFigures {
  totals: PortfolioGroupTotal;
  /** Devise des trois montants : celle du plus grand nombre de projets dans la monnaie du programme (D-1154), HT ou TTC compris. */
  currency: string;
  /** null : aucun montant saisi. */
  planned: number | null;
  committed: number | null;
  actual: number | null;
  /**
   * Le plus grand du prévu, du commandé et du payé au-delà de l'enveloppe ; null : l'enveloppe suffit ou n'est pas saisie. Jugé aussi sur les
   * projets d'une autre base, comptés à part : `overCurrency` dit laquelle.
   */
  over: number | null;
  overCurrency: string;
  goals: { total: number; reached: number; late: number; behind: number };
  /** D-1061 : gains des objectifs, dans la devise du programme seulement ; `null` : aucun. */
  gain: GoalGainStatus | null;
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
  const near = budgets.flatMap((b) => (b && sameMoney(b.currency, p.currency) ? [b.currency] : []));
  // Un programme qui dit lui-même « HT » ou « TTC » garde sa base, tant qu'un projet la porte.
  const usual = bareCurrency(p.currency) !== p.currency && near.includes(p.currency) ? p.currency : usualCurrency(near, p.currency);
  const totalsIn = (currency: string) => {
    const known = budgets.flatMap((b) => (b && b.currency === currency ? [b] : []));
    const sum = (m: 'planned' | 'committed' | 'actual') => {
      const values = known.flatMap((b) => (b.entered!.includes(m) && b[m] !== null ? [b[m]] : []));
      return values.length > 0 ? sumAmounts(values) : null;
    };
    const amounts = { planned: sum('planned'), committed: sum('committed'), actual: sum('actual') };
    const most = Math.max(...Object.values(amounts).map((v) => v ?? 0));
    // D-1216 : les arrondis du plus grand total seulement ; l'enveloppe du programme, elle, est telle qu'écrite.
    const converted = sumRoundings(known.map((b) => b.converted));
    const slack = vatSlack(Math.max(0, ...(['planned', 'committed', 'actual'] as const).filter((m) => amounts[m] === most).map((m) => converted?.[m] ?? 0)));
    return { currency, projects: known.length, amounts, most, over: p.envelope !== null && exceeds(most, p.envelope, slack) ? sumAmounts([most, -p.envelope]) : null };
  };
  const main = totalsIn(usual);
  const apart = [...new Set(budgets.flatMap((b) => (b && b.currency !== usual ? [b.currency] : [])))].sort((a, b) => a.localeCompare(b, 'fr')).map(totalsIn);
  const nearApart = apart.filter((x) => sameMoney(x.currency, p.currency));
  const over = [main, ...nearApart].filter((x) => x.over !== null).sort((a, b) => b.over! - a.over!)[0];
  // HT et TTC ne s'additionnent pas ; mais si leur somme passe l'enveloppe, on ne peut pas dire qu'elle suffit.
  const doubtful = !over && p.envelope !== null && nearApart.length > 0 && sumAmounts([main, ...nearApart].map((x) => x.most)) > p.envelope;
  const amountsText = (x: typeof main) =>
    ([['prévu', x.amounts.planned], ['commandé', x.amounts.committed], ['payé', x.amounts.actual]] as const).flatMap(([word, v]) => (v === null ? [] : [`${word} ${formatMoney(v)} ${x.currency}`])).join(', ');
  const without = budgets.filter((b) => b === null).length;
  const own = goals.filter((g) => g.programId === p.id && g.archivedAt === null);
  const states = own.map((g) => goalStatus(g, today).state);
  const gains = own.flatMap((g) => goalGain(g, today) ?? []);
  const same = own.filter((g) => g.gainUnit === p.currency).flatMap((g) => goalGain(g, today) ?? []);
  // Obtenu sans avoir été prévu : le total « obtenu sur prévu » mélangerait les deux sans le dire.
  const unplanned = same.filter((x) => x.planned === null && x.obtained !== null).map((x) => x.obtained!);
  const total = (values: (number | null)[]) => (values.some((v) => v !== null) ? sumAmounts(values.map((v) => v ?? 0)) : null);
  const count = (s: GoalState) => states.filter((x) => x === s).length;
  const open = mine.some((r) => r.status === 'active');
  return {
    totals,
    ...main.amounts,
    currency: usual,
    over: over?.over ?? null,
    overCurrency: over?.currency ?? usual,
    goals: { total: states.length, reached: count('reached'), late: count('late'), behind: count('behind') },
    gain: same.length > 0 ? { planned: total(same.map((x) => x.planned)), obtained: total(same.map((x) => x.obtained)) } : null,
    lateDays: p.endsOn && p.endsOn < today && open ? dayNumber(today) - dayNumber(p.endsOn) : 0,
    notes: [
      ...apart.map((x) => `${plural(x.projects, 'projet compté', 'projets comptés')} à part, en ${x.currency} : ${amountsText(x)}.`),
      ...(doubtful ? ['Avec les projets comptés à part, l’enveloppe est peut-être dépassée : suivez tous les projets en HT, ou tous en TTC, pour le savoir.'] : []),
      ...(without && mine.length ? [`${plural(without, 'projet', 'projets')} sans budget saisi.`] : []),
      ...(gains.length > same.length ? [`${plural(gains.length - same.length, 'gain', 'gains')} hors du total : l’unité n’est pas ${p.currency}.`] : []),
      ...(unplanned.length > 0 && unplanned.length < same.length ? [`Dont ${gainText(sumAmounts(unplanned), p.currency)} obtenus sans gain prévu.`] : []),
    ],
  };
}
