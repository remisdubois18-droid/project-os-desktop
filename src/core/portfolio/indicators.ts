/**
 * Indicateurs du portefeuille (UC-21), calculés à la lecture à partir des projets sources. Chaque projet reste
 * piloté par sa méthode : les indicateurs s'appuient sur les traits, rôles, catégories d'état et blocs de module
 * de la méthode du projet ; un indicateur sans objet pour une méthode est « non applicable », jamais 0.
 * Règles reprises des modules existants (aucune règle nouvelle) : avancement, retards, blocages et décisions du
 * tableau de bord (`computeCockpit`), niveaux du module Risques, totaux du module Finance.
 * Fonctions pures : la date du jour est un paramètre.
 *
 * EC-19 : la ligne d'un projet est calculée en une seule passe sur les objets vivants, avec des accès par clé
 * préparés une fois par définition (types, états de workflow, échelles de risque, configs budgétaires). Le résultat
 * est identique à la composition computeCockpit + computeRiskRegister + computeBudget (l'équivalence est épinglée
 * par le banc `portfolio-bench.test.ts` : la composition directe reste la référence).
 */
import { convertedIds, exceeds, slackBetween, sumRoundings, trackedCurrency, trackedEnvelope, trackedItems, vatOf } from '../vat';
import type { FieldValues, HistoryEvent, Item, Project } from '../contracts/entities';
import type { MethodDefinition, ObjectTypeDef, RoleKey, WorkflowStateDef } from '../contracts/method';
import type {
  Indicator,
  PortfolioActivity,
  PortfolioBudget,
  PortfolioItemRef,
  PortfolioMilestone,
  PortfolioPhase,
  PortfolioProgress,
  PortfolioProjectRow,
  PortfolioRisks,
  PortfolioTotal,
} from '../contracts/api/portfolio';
import type { BudgetMeasure, BudgetTransfers, BudgetTypeConfig, FinanceConfigState, VatRoundings } from '../contracts/api/finance';
import type { RiskLevelRef, RisksConfigState, RiskTypeConfig } from '../contracts/api/risks';
import { progressTypeFilter } from '../domain/cockpit';
import { isIsoDate } from '../domain/dates';
import { plural } from '../domain/text';
import { isFreeCard, dueOr, hasDueRule } from '../domain/work-due';
import { formatMoney, linePaidOverrun, paidOverrunAlertKind, paidOverrunMessage, resolveFinanceConfig, roundAmount } from '../finance';
import { convertedMoves, countedAmounts, lineRoundings } from '../finance/budget';
import { procurementBudgetFeed, toBudgetExtra } from '../procurement/budget-feed';
import { resolveProcurementConfig } from '../procurement/config';
import { computeTransfers, exceedsPlanned, invalidTransferText, lineOverruns, negativePlannedText, plannedOf, totalsSlack } from '../finance/budget-transfers';
import { isOpportunity, levelOf, resolveRisksConfig } from '../risks';

/**
 * Vue des phases suffisante aux indicateurs (EC-19) : seuls les champs lus par `phaseIndicator` et
 * `milestoneIndicator`. Le `PhaseOverview` complet du noyau est accepté tel quel (sur-ensemble structurel).
 */
export interface PortfolioPhasesView {
  phases: readonly { key: string; label: string; plannedEnd: string | null }[];
  current: string | null;
  milestoneLabel: string | null;
}

export interface ProjectInput {
  project: Project;
  methodName: string;
  def: MethodDefinition;
  /** Objets non supprimés du projet. */
  items: Item[];
  /** Vue des phases (méthodes à phases) ; null sans phase. */
  phases: PortfolioPhasesView | null;
  /** Dernier événement d'historique du projet. */
  lastEvent: HistoryEvent | null;
  /** Libellé lisible du dernier événement (calculé par l'appelant, qui connaît les objets). */
  lastEventSummary?: string | undefined;
  /** Dépendances de ce projet en conflit (voir `dependencies.ts`). */
  dependencyConflicts: number;
  /** Programme et direction du projet (audit FUN-03), lus par l'appelant ; absent : non classé. */
  classification?: { program: { id: string; name: string } | null; direction: string | null } | undefined;
  /**
   * MANDAT-AUTONOMIE, tranche l3-5c (D-291 Q26) : éléments retirés de l'avancement seul — les éditions diffusées des points qui ne
   * portent aucun document attendu par la méthode, calculées par l'appelant sur les seuls éléments `items` (règle unique
   * `editionsOutOfProgress`, `core/reports/edition-progress.ts`). Absent ou vide : la ligne d'avant. Les autres indicateurs (retards,
   * blocages, décisions…) lisent tous les éléments, comme le tableau de bord (`computeCockpit(…, excluded)`).
   */
  progressExcluded?: ReadonlySet<string> | undefined;
}

const na = <T>(reason: string): Indicator<T> => ({ applicable: false, reason });
const ok = <T>(value: T): Indicator<T> => ({ applicable: true, value });

/** Ordre des références : même règle que `localeCompare(…, 'fr', { numeric: true })` des modules d'origine. */
const REF_ORDER = new Intl.Collator('fr', { numeric: true });

const byDateThenRef = (a: PortfolioItemRef, b: PortfolioItemRef): number => {
  if (a.date !== b.date) return (a.date ?? '9999') < (b.date ?? '9999') ? -1 : 1;
  return REF_ORDER.compare(a.ref, b.ref);
};

/* ----------------------------------------------------- préparation par méthode (EC-19) */

/** Type de la méthode et les états de son workflow par clé (accès direct, sans balayage). */
interface TypeSlot {
  type: ObjectTypeDef;
  states: ReadonlyMap<string, WorkflowStateDef>;
  /** Type « travail » pour l'avancement (`progressTypeFilter`, D-422) : actions, livrables, jalons et documents quand la méthode en déclare ; sinon workflow déclaré, hors risques et lignes budgétaires. */
  work: boolean;
}

/** Ce que la méthode d'un projet suit : des échéances, des statuts « bloqué ». Un projet clos les suit toujours, même s'il n'alerte plus. */
export const methodFollows = (def: MethodDefinition): { late: boolean; blocked: boolean } => ({ late: prepare(def).hasDue, blocked: prepare(def).hasBlocked });

/** Échelles d'une config de risque, clé d'option → rang (1..n), comme `scale`/`optionOf` du registre. */
interface RiskSlot {
  cfg: RiskTypeConfig;
  probabilities: ReadonlyMap<string, number>;
  impacts: ReadonlyMap<string, number>;
}

interface Prepared {
  types: Map<string, TypeSlot>;
  workTypes: ObjectTypeDef[];
  noMilestoneType: boolean;
  hasDue: boolean;
  /** Des cartes sans statuts portent une échéance : elle ne compte pas ici (D-69), et l'écran le dit. */
  hasCards: boolean;
  hasBlocked: boolean;
  hasDecision: boolean;
  risks: RisksConfigState;
  /** Config du registre par type existant (les types inconnus sont ignorés, comme le registre). */
  riskSlots: Map<string, RiskSlot>;
  finance: FinanceConfigState;
  /** Configs budgétaires dont le type existe (tableau, pour les drapeaux de mesure). */
  budgetCfgs: BudgetTypeConfig[];
  /** Config budgétaire par type (dernière gagnante, comme `cfgOf` de `computeBudget`). */
  budgetCfgByType: Map<string, BudgetTypeConfig>;
  budgetHas: Record<BudgetMeasure, boolean>;
  /** Libellé du champ enveloppe quand il est configuré. */
  envelopeLabel: string | null;
}

/**
 * Préparation mémoïsée par objet définition (les définitions publiées lues en base sont partagées et immuables :
 * un calcul pur d'une donnée figée ne peut pas vieillir — une autre instance donnerait sa propre entrée).
 */
const PREPARED = new WeakMap<MethodDefinition, Prepared>();

function prepare(def: MethodDefinition): Prepared {
  const hit = PREPARED.get(def);
  if (hit) return hit;

  const workflows = new Map<string, (typeof def.workflows)[number]>();
  for (const w of def.workflows) if (!workflows.has(w.key)) workflows.set(w.key, w);
  const types = new Map<string, TypeSlot>();
  const workTypes: ObjectTypeDef[] = [];
  let noMilestoneType = true;
  let hasDue = false;
  let hasCards = false;
  let hasDecision = false;
  const countsInProgress = progressTypeFilter(def); // règle unique du tableau de bord (D-295 : le type réserve n'y compte pas)
  for (const t of def.objectTypes) {
    const workflow = t.workflow ? workflows.get(t.workflow) : undefined;
    const work = countsInProgress(t);
    // Premier gagnant, comme `findType`/`findState` (une clé dupliquée garderait sa première déclaration).
    const states = new Map<string, WorkflowStateDef>();
    for (const s of workflow?.states ?? []) if (!states.has(s.key)) states.set(s.key, s);
    if (!types.has(t.key)) types.set(t.key, { type: t, states, work });
    if (work) workTypes.push(t);
    if (t.traits.includes('milestone')) noMilestoneType = false;
    if (t.workflow && hasDueRule(def, t)) hasDue = true;
    if (t.roles?.date && isFreeCard(def, t.key)) hasCards = true;
    if (t.traits.includes('decision')) hasDecision = true;
  }
  const hasBlocked = def.workflows.some((w) => w.states.some((s) => s.blocked));

  const risks = resolveRisksConfig(def);
  const riskSlots = new Map<string, RiskSlot>();
  if (risks.config) {
    for (const cfg of risks.config.types) {
      const type = types.get(cfg.typeKey)?.type;
      if (!type) continue;
      const options = (key: string | undefined): ReadonlyMap<string, number> => {
        const m = new Map<string, number>();
        // Premier gagnant, comme `optionOf` (première option de la clé dans l'échelle).
        (type.fields.find((f) => f.key === key)?.options ?? []).forEach((o, i) => {
          if (!m.has(o.key)) m.set(o.key, i + 1);
        });
        return m;
      };
      riskSlots.set(cfg.typeKey, { cfg, probabilities: options(cfg.probabilityField), impacts: options(cfg.impactField) });
    }
  }

  const finance = resolveFinanceConfig(def);
  const budget = finance.config?.budget;
  const budgetCfgs = (budget?.types ?? []).filter((c) => types.has(c.typeKey));
  const budgetCfgByType = new Map(budgetCfgs.map((c) => [c.typeKey, c]));
  const budgetHas: Record<BudgetMeasure, boolean> = {
    planned: budgetCfgs.some((c) => c.plannedField),
    committed: budgetCfgs.some((c) => c.committedField),
    actual: budgetCfgs.some((c) => c.actualField),
  };
  const envelopeField = budget?.envelopeField;
  const envelopeLabel = envelopeField ? (def.projectFields.find((x) => x.key === envelopeField)?.label ?? envelopeField) : null;

  const prepared: Prepared = {
    types,
    workTypes,
    noMilestoneType,
    hasDue,
    hasCards,
    hasBlocked,
    hasDecision,
    risks,
    riskSlots,
    finance,
    budgetCfgs,
    budgetCfgByType,
    budgetHas,
    envelopeLabel,
  };
  PREPARED.set(def, prepared);
  return prepared;
}

/** Date (AAAA-MM-JJ) du premier rôle renseigné — même règle que `roleDate` (rôles dans l'ordre, `isIsoDate`). */
function roleDateOf(slot: TypeSlot | undefined, fields: FieldValues, ...roles: RoleKey[]): string | null {
  for (const r of roles) {
    const key = slot?.type.roles?.[r];
    if (!key) continue;
    const v = fields[key];
    if (isIsoDate(v)) return v;
  }
  return null;
}

/** Nombre fini du champ, comme `num` de `computeBudget`. */
const numOf = (values: FieldValues, key: string | undefined): number | null => {
  if (!key) return null;
  const v = values[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
};

/* ----------------------------------------------------------- indicateurs */

function phaseIndicator(def: MethodDefinition, phases: PortfolioPhasesView | null): Indicator<PortfolioPhase> {
  if (def.phases.length === 0 || !phases) return na('Sans objet : la méthode n’a pas d’étapes.');
  const index = phases.phases.findIndex((p) => p.key === phases.current);
  if (index < 0) return ok({ key: null, label: 'Toutes les étapes sont passées', position: null, count: phases.phases.length });
  return ok({ key: phases.current, label: phases.phases[index]!.label, position: index + 1, count: phases.phases.length });
}

function milestoneIndicator(
  def: MethodDefinition,
  project: Project,
  phases: PortfolioPhasesView | null,
  next: PortfolioItemRef | null,
  /** Jalon ouvert dont la date est passée, le plus ancien (`Cockpit.lateMilestones`). */
  oldestLate: PortfolioItemRef | null,
  noMilestoneType: boolean,
  today: string,
): Indicator<PortfolioMilestone | null> {
  // Comme au tableau de bord : un jalon dépassé passe devant un jalon à venir ; plus rien n'alerte dans un projet clôturé.
  const passed = project.status === 'active' ? oldestLate : null;
  if (phases && phases.current && phases.milestoneLabel) {
    // Date prévue du jalon planifiée pour le projet (demande F-3), sinon aucune ; dépassée : règle du tableau de bord.
    const date = phases.phases.find((p) => p.key === phases.current)?.plannedEnd ?? null;
    const late = !!date && date < today && project.status === 'active';
    if (late || !passed) return ok({ label: phases.milestoneLabel, date, late, item: null, source: 'phase' });
  }
  if (passed) return ok({ label: passed.title, date: passed.date, late: true, item: passed, source: 'item' });
  if (!noMilestoneType) return ok(next ? { label: next.title, date: next.date, late: false, item: next, source: 'item' } : null);
  if (def.phases.length > 0) return ok(null);
  return na('Sans objet : la méthode n’a pas de jalons.');
}

function progressIndicator(prepared: Prepared, buckets: Map<string, { total: number; done: number; cancelled: number }>, _def: MethodDefinition): Indicator<PortfolioProgress> {
  const workTypes = prepared.workTypes;
  if (workTypes.length === 0) return na('Sans objet : la méthode n’a pas d’éléments qui comptent dans l’avancement.');
  const byType = workTypes
    .map((t) => {
      const b = buckets.get(t.key) ?? { total: 0, done: 0, cancelled: 0 };
      return { typeKey: t.key, label: t.pluralLabel, done: b.done, counted: b.total - b.cancelled, total: b.total };
    })
    .filter((t) => t.total > 0)
    .map(({ typeKey, label, done, counted }) => ({ typeKey, label, done, counted }));
  const done = byType.reduce((a, t) => a + t.done, 0);
  const counted = byType.reduce((a, t) => a + t.counted, 0);
  return ok({ done, counted, ratio: counted > 0 ? done / counted : null, byType });
}

interface RiskRowLite {
  id: string;
  ref: string;
  title: string;
  score: number | null;
  level: RiskLevelRef | null;
}

function risksIndicator(prepared: Prepared, rows: Map<string, RiskRowLite[]>): Indicator<PortfolioRisks> {
  const state = prepared.risks;
  if (!state.config) {
    return na(state.issues.length ? 'La configuration des risques de la méthode est invalide.' : 'Sans objet : la méthode n’a pas de registre des risques.');
  }
  const levels = [...state.config.levels].sort((a, b) => a.min - b.min);
  const rank = (key: string) => levels.findIndex((l) => l.key === key);
  let open = 0;
  let unrated = 0;
  let best: { key: string; label: string; color: string | null; rank: number; items: PortfolioItemRef[] } | null = null;
  // Même parcours que le registre calculé type à type : lignes « ouvertes » triées par criticité puis référence.
  for (const cfg of state.config.types) {
    const list = rows.get(cfg.typeKey);
    if (!list) continue;
    list.sort((a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity) || REF_ORDER.compare(a.ref, b.ref));
    for (const row of list) {
      open++;
      if (!row.level) {
        unrated++;
        continue;
      }
      const r = rank(row.level.key);
      const ref: PortfolioItemRef = { id: row.id, ref: row.ref, title: row.title, date: null };
      if (!best || r > best.rank) best = { ...row.level, rank: r, items: [ref] };
      else if (r === best.rank) best.items.push(ref);
    }
  }
  return ok({
    open,
    unrated,
    highest: best ? { key: best.key, label: best.label, color: best.color, count: best.items.length, isTopOfScale: best.rank === levels.length - 1 } : null,
    items: best?.items ?? [],
  });
}

interface BudgetLineLite {
  ref: string;
  title: string;
  typeKey: string;
  planned: number | null;
  /** D-571 : prévu de départ, avant les virements. */
  initial: number | null;
  committed: number | null;
  actual: number | null;
  overruns: BudgetMeasure[];
  /** D-1216 : comme `BudgetLine.converted`. */
  converted?: VatRoundings | undefined;
  /**
   * BAO-8, étape 4 et relance 1 (CH-180, CH-212) : alerte du dépassement du payé au-delà du commandé — sorte (`kind`),
   * dépassement calculé et cause obligatoire, tirés de la même aide que `computeBudget`. Jamais la cause, ni la marque, ni la somme gardée.
   */
  paidOverrun: { kind: 'paid_overrun' | 'paid_overrun_optional'; computed: number; required: boolean } | null;
}

const MEASURE_FR: Record<BudgetMeasure, string> = { planned: 'prévu', committed: 'commandé', actual: 'payé' };

/** Totaux et alertes de `computeBudget` réduits à ce que la ligne consomme (mêmes règles, même ordre d'alertes). */
function budgetIndicator(prepared: Prepared, lines: BudgetLineLite[], transfers: BudgetTransfers | null, project: Project): Indicator<PortfolioBudget> {
  const state = prepared.finance;
  if (!state.config?.budget) {
    return na(state.issues.length ? 'La configuration du budget ou de la charge de la méthode est invalide.' : 'La méthode du projet ne configure pas de budget.');
  }
  const config = state.config.budget;
  const vat = vatOf(project.fields);
  const currency = trackedCurrency(config.currency ?? '€', vat);
  const money = (n: number) => `${formatMoney(n)} ${currency}`;
  const has = prepared.budgetHas;
  // Lignes comptées triées par référence : l'ordre des sommes et des alertes de `computeBudget`.
  lines.sort((a, b) => REF_ORDER.compare(a.ref, b.ref));
  const totals = { planned: 0, committed: 0, actual: 0 };
  for (const l of lines) {
    totals.planned = roundAmount(totals.planned + (l.planned ?? 0));
    totals.committed = roundAmount(totals.committed + (l.committed ?? 0));
    totals.actual = roundAmount(totals.actual + (l.actual ?? 0));
  }
  const converted = sumRoundings(lines.map((l) => l.converted));
  const alerts: { level: 'danger' | 'warning'; message: string }[] = [];
  if (has.planned) {
    for (const m of ['committed', 'actual'] as const) {
      if (!has[m]) continue;
      if (exceedsPlanned(totals[m], totals.planned, totalsSlack(lines, 'planned', m))) {
        alerts.push({ level: 'danger', message: `Dépassement : le total ${MEASURE_FR[m]} (${money(totals[m])}) dépasse le total prévu (${money(totals.planned)}) de ${money(roundAmount(totals[m] - totals.planned))}.` });
      } else if (config.warningRatio !== undefined && totals.planned > 0 && totals[m] >= config.warningRatio * totals.planned) {
        alerts.push({ level: 'warning', message: `Seuil d’alerte atteint : le total ${MEASURE_FR[m]} (${money(totals[m])}) atteint ${Math.round((totals[m] / totals.planned) * 100)} % du prévu (seuil : ${Math.round(config.warningRatio * 100)} %).` });
      }
    }
  }
  const envelopeValue = config.envelopeField ? trackedEnvelope(vat, numOf(project.fields, config.envelopeField)) : null;
  if (config.envelopeField && envelopeValue !== null) {
    const all = { ...converted, envelope: vat && vat.entered !== vat.tracked && vat.rate !== 0 ? 1 : 0 };
    for (const m of ['planned', 'committed', 'actual'] as const) {
      if (has[m] && exceeds(totals[m], envelopeValue, slackBetween(all, m, 'envelope'))) {
        alerts.push({ level: 'danger', message: `Le total ${MEASURE_FR[m]} (${money(totals[m])}) dépasse « ${prepared.envelopeLabel} » (${money(envelopeValue)}).` });
      }
    }
  }
  for (const t of transfers?.rows ?? []) if (t.status === 'invalid') alerts.push({ level: 'warning', message: invalidTransferText(t) });
  for (const l of lines) {
    if (l.planned !== null && l.planned < 0) alerts.push({ level: 'danger', message: negativePlannedText(l, l.initial, money) });
    for (const m of l.overruns) {
      alerts.push({ level: 'danger', message: `${l.ref} « ${l.title} » : ${MEASURE_FR[m]} ${money(l[m]!)} supérieur au prévu ${money(l.planned!)}.` });
    }
    if (l.planned === null && prepared.budgetCfgByType.get(l.typeKey)?.plannedField && ((l.committed ?? 0) > 0 || (l.actual ?? 0) > 0)) {
      alerts.push({ level: 'warning', message: `${l.ref} « ${l.title} » : montant commandé ou payé sans montant prévu.` });
    }
    if (l.paidOverrun) alerts.push({ level: 'warning', message: paidOverrunMessage(l, l.paidOverrun, money) });
  }
  const overrun = lines.some((l) => l.overruns.length > 0) || alerts.some((a) => a.level === 'danger');
  return ok({
    currency,
    planned: has.planned ? totals.planned : null,
    committed: has.committed ? totals.committed : null,
    actual: has.actual ? totals.actual : null,
    entered: (['planned', 'committed', 'actual'] as const).filter((m) => has[m] && lines.some((l) => l[m] !== null)),
    overrun,
    ...(converted ? { converted } : {}),
    alerts: alerts.map((a) => a.message),
    // CH-180 (D-271, réponse 21) : sorte la plus forte des lignes comptées, lue sur leur `kind` — jamais sur le texte d'une alerte.
    paidOverrunKind: lines.some((l) => l.paidOverrun?.kind === 'paid_overrun') ? 'paid_overrun' : lines.some((l) => l.paidOverrun?.kind === 'paid_overrun_optional') ? 'paid_overrun_optional' : null,
  });
}

function activity(ev: HistoryEvent | null, summary: string | undefined): PortfolioActivity | null {
  if (!ev) return null;
  return { at: ev.at, actorName: ev.actorName, summary: summary ?? ev.action };
}

/** Indicateurs d'un projet : une seule passe sur les objets vivants (EC-19, mêmes règles que les modules). */
export function computeProjectRow(input: ProjectInput, today: string): PortfolioProjectRow {
  const { project, def } = input;
  const prep = prepare(def);
  // D-1151 : mêmes montants, dans la même base HT ou TTC, que le budget du projet.
  const vat = prep.budgetCfgByType.size ? vatOf(project.fields) : null;
  const items = trackedItems(def, input.items, vat);
  const turned = convertedIds(def, input.items, vat);
  const live = items.filter((i) => !i.deletedAt);
  // Audit US-036 (D-335) : mêmes montants comptés que le budget du projet (pièces d'achat liées à la place de la saisie).
  const pieces = prep.budgetCfgByType.size ? toBudgetExtra(procurementBudgetFeed(def, resolveProcurementConfig(def), input.items, vat)).lines : undefined;

  const progressBuckets = new Map<string, { total: number; done: number; cancelled: number }>();
  const overdue: PortfolioItemRef[] = [];
  const blocked: PortfolioItemRef[] = [];
  const decisions: PortfolioItemRef[] = [];
  let nextMilestone: PortfolioItemRef | null = null;
  let lateMilestone: PortfolioItemRef | null = null;
  const riskRows = new Map<string, RiskRowLite[]>();
  const moves = prep.finance.config?.budget ? computeTransfers(def, prep.finance.config.budget, items) : { transfers: null, net: new Map<string, number>() };
  const moved = convertedMoves(moves.transfers, turned);
  const budgetLines: BudgetLineLite[] = [];

  for (const i of live) {
    const slot = prep.types.get(i.typeKey);
    const st = slot && i.state !== null ? slot.states.get(i.state) : undefined;
    const category = st?.category ?? null;
    const open = category === null || category === 'todo' || category === 'active';

    // Tranche l3-5c : même exclusion que `typeProgress(def, items, excluded)` du tableau de bord (équivalence épinglée par les essais).
    if (slot?.work && !input.progressExcluded?.has(i.id)) {
      const b = progressBuckets.get(i.typeKey) ?? { total: 0, done: 0, cancelled: 0 };
      b.total += 1;
      if (category === 'done') b.done += 1;
      else if (category === 'cancelled') b.cancelled += 1;
      progressBuckets.set(i.typeKey, b);
    }
    // États bloquants : sans condition « ouvert » (règle du tableau de bord).
    if (st?.blocked === true) blocked.push({ id: i.id, ref: i.ref, title: i.title, date: dueOr(def, i, roleDateOf(slot, i.fields, 'due')) });
    if (open) {
      const due = dueOr(def, i, roleDateOf(slot, i.fields, 'due'));
      if (due !== null && due < today) overdue.push({ id: i.id, ref: i.ref, title: i.title, date: due });
      const t = slot?.type;
      if (t?.traits.includes('decision')) decisions.push({ id: i.id, ref: i.ref, title: i.title, date: roleDateOf(slot, i.fields, 'due', 'date') });
      if (t?.traits.includes('milestone')) {
        const d = roleDateOf(slot, i.fields, 'date', 'due', 'start');
        if (d !== null) {
          const cand: PortfolioItemRef = { id: i.id, ref: i.ref, title: i.title, date: d };
          if (d < today) {
            if (lateMilestone === null || byDateThenRef(cand, lateMilestone) < 0) lateMilestone = cand;
          } else if (nextMilestone === null || byDateThenRef(cand, nextMilestone) < 0) nextMilestone = cand;
        }
      }
      const risk = prep.riskSlots.get(i.typeKey);
      // D-570 : une opportunité n'est pas un risque élevé du projet ; elle reste dans la rubrique « RAID ».
      if (risk && !isOpportunity(risk.cfg, i.fields)) {
        const cfg = risk.cfg;
        const pv = i.fields[cfg.probabilityField];
        const iv = i.fields[cfg.impactField];
        const probability = typeof pv === 'string' ? risk.probabilities.get(pv) : undefined;
        const impact = typeof iv === 'string' ? risk.impacts.get(iv) : undefined;
        const rated = probability !== undefined && impact !== undefined;
        let score: number | null = null;
        if (cfg.scoreField) {
          const v = i.fields[cfg.scoreField];
          score = typeof v === 'number' && Number.isFinite(v) ? v : null;
        } else if (rated) score = probability! * impact!;
        const list = riskRows.get(i.typeKey) ?? [];
        list.push({ id: i.id, ref: i.ref, title: i.title, score, level: levelOf(prep.risks.config!.levels, score) });
        riskRows.set(i.typeKey, list);
      }
    }
    const bc = prep.budgetCfgByType.get(i.typeKey);
    if (bc && category !== 'cancelled') {
      const { planned, initial } = plannedOf(bc, i.fields, moves.net.get(i.id));
      const { committed, actual, counted } = countedAmounts(pieces?.[i.id], bc, { committed: numOf(i.fields, bc.committedField), actual: numOf(i.fields, bc.actualField) });
      const converted = lineRoundings({ planned, committed, actual }, turned.has(i.id), moved.get(i.id) ?? 0, pieces?.[i.id], counted);
      const paid = linePaidOverrun(bc, i.fields, committed, actual, slot?.type, slackBetween(converted, 'committed', 'actual'));
      const kind = paidOverrunAlertKind(paid);
      budgetLines.push({ ref: i.ref, title: i.title, typeKey: i.typeKey, planned, initial, committed, actual, overruns: lineOverruns({ planned, committed, actual }, converted), converted, paidOverrun: paid && kind ? { kind, computed: paid.computed, required: paid.required } : null });
    }
  }
  overdue.sort(byDateThenRef);
  blocked.sort(byDateThenRef);
  decisions.sort(byDateThenRef);
  // Ce qui reste ouvert dans un projet clôturé ou archivé n'alerte plus personne (D-578) : l'avancement et les montants, eux, restent.
  const over = project.status === 'active' ? null : `Sans objet : projet ${project.status === 'closed' ? 'clôturé' : 'archivé'}.`;
  const alerts = (followed: boolean, list: PortfolioItemRef[], why: string): Indicator<PortfolioItemRef[]> => (over ? na(over) : followed ? ok(list) : na(why));

  const milestone = milestoneIndicator(def, project, input.phases, nextMilestone, lateMilestone, prep.noMilestoneType, today);
  return {
    projectId: project.id,
    code: project.code,
    name: project.name,
    status: project.status,
    methodKey: project.methodKey,
    methodName: input.methodName,
    methodVersion: project.methodVersion,
    phase: phaseIndicator(def, input.phases),
    nextMilestone: milestone,
    progress: progressIndicator(prep, progressBuckets, def),
    overdue: alerts(prep.hasDue, overdue, prep.hasCards ? 'Sans objet : les échéances des cartes restent sur leur tableau.' : 'Sans objet : la méthode ne donne pas d’échéance à ses éléments.'),
    blocked: alerts(prep.hasBlocked, blocked, 'Sans objet : la méthode n’a pas d’état « bloqué ».'),
    pendingDecisions: alerts(prep.hasDecision, decisions, 'Sans objet : la méthode n’a pas de type de décision.'),
    risks: risksIndicator(prep, riskRows),
    budget: budgetIndicator(prep, budgetLines, moves.transfers, project),
    dependencyConflicts: over ? 0 : input.dependencyConflicts,
    lastActivity: activity(input.lastEvent, input.lastEventSummary),
    program: input.classification?.program ?? null,
    direction: input.classification?.direction ?? null,
    tabs: {
      phase: 'phases',
      nextMilestone: def.phases.length > 0 && !(milestone.applicable && milestone.value?.source === 'item') ? 'phases' : 'cockpit',
      progress: 'cockpit',
      overdue: 'cockpit',
      blocked: 'cockpit',
      pendingDecisions: 'cockpit',
      risks: 'tab:raid', // D-321 : les risques sont dans la rubrique « RAID »
      budget: 'tab:finance',
      dependencies: 'tab:dependencies',
      lastActivity: 'history',
    },
  };
}

/** Synthèses du portefeuille, chacune avec sa règle et les projets qui y contribuent. */
export function computeTotals(rows: PortfolioProjectRow[]): PortfolioTotal[] {
  const totals: PortfolioTotal[] = [];
  const applicable = <K extends 'overdue' | 'blocked' | 'pendingDecisions' | 'risks' | 'budget' | 'progress'>(k: K) =>
    rows.filter((r) => r[k].applicable) as (PortfolioProjectRow & { [P in K]: { applicable: true; value: Extract<PortfolioProjectRow[K], { applicable: true }>['value'] } })[];
  const notApplicable = (k: 'overdue' | 'blocked' | 'pendingDecisions' | 'risks' | 'budget' | 'progress') => rows.length - applicable(k).length;
  // Projets exclus d'une synthèse (indicateur sans objet pour leur méthode) : champ séparé `exclusion`, affiché hors du
  // repli de la règle (U-6, MC69-U-5), et plus dans la règle (R-12, réponse REP-20261005-1500-R).
  const exclusionText = (n: number) =>
    n ? `${plural(n, 'projet est exclu', 'projets sont exclus')} (indicateur non applicable à ${n > 1 ? 'leur' : 'sa'} méthode).` : '';
  const exclusion = (n: number): { exclusion?: string } => (n ? { exclusion: exclusionText(n) } : {});
  // Retards, blocages, décisions et conflits d'un projet clos ne comptent plus : dit à part, la méthode n'y est pour rien.
  const finished = rows.filter((r) => r.status !== 'active').length;
  const alertExclusion = (n: number): { exclusion?: string } => {
    const said = [exclusionText(n - finished), finished ? `${plural(finished, 'projet clôturé ou archivé ne compte plus', 'projets clôturés ou archivés ne comptent plus')}.` : ''].filter(Boolean).join(' ');
    return said ? { exclusion: said } : {};
  };

  totals.push({ key: 'projects', label: 'Projets', value: String(rows.length), rule: 'Projets retenus par le filtre.', projectIds: rows.map((r) => r.projectId) });

  const prog = applicable('progress');
  const done = prog.reduce((a, r) => a + r.progress.value.done, 0);
  const counted = prog.reduce((a, r) => a + r.progress.value.counted, 0);
  totals.push({
    key: 'progress',
    label: 'Avancement global',
    value: counted ? `${Math.round((done / counted) * 100)} %` : '—',
    rule: `Éléments terminés sur éléments non annulés, tous projets (${done} sur ${counted}) : actions, livrables, jalons et documents quand la méthode en déclare, sinon tous les éléments suivis hors risques et lignes budgétaires ; même règle que le tableau de bord de chaque projet. Les éditions diffusées des points ne sont pas comptées quand ce ne sont pas des documents prévus par la méthode.`,
    ...exclusion(notApplicable('progress')),
    projectIds: prog.filter((r) => r.progress.value.counted > 0).map((r) => r.projectId),
  });

  for (const [key, label, what] of [
    ['overdue', 'Éléments en retard', 'Éléments ouverts dont l’échéance est passée'],
    ['blocked', 'Éléments bloqués', 'Éléments dans un état « bloqué » de leur méthode'],
    ['pendingDecisions', 'Décisions à prendre', 'Décisions ouvertes'],
  ] as const) {
    const list = applicable(key);
    const n = list.reduce((a, r) => a + r[key].value.length, 0);
    totals.push({
      key,
      label,
      value: String(n),
      rule: `${what}, tous projets ; même règle que le tableau de bord de chaque projet.`,
      ...alertExclusion(notApplicable(key)),
      projectIds: list.filter((r) => r[key].value.length > 0).map((r) => r.projectId),
    });
  }

  const risk = applicable('risks');
  const openRisks = risk.reduce((a, r) => a + r.risks.value.open, 0);
  const top = risk.filter((r) => r.risks.value.highest?.isTopOfScale);
  totals.push({
    key: 'risks',
    label: 'Risques ouverts',
    value: String(openRisks),
    rule: `Risques ouverts (à traiter ou en traitement), tous projets dont la méthode a un registre des risques.`,
    ...exclusion(notApplicable('risks')),
    projectIds: risk.filter((r) => r.risks.value.open > 0).map((r) => r.projectId),
  });
  totals.push({
    key: 'risksTop',
    label: 'Projets au niveau de risque maximal',
    value: String(top.length),
    rule: 'Projets ayant un risque ouvert au plus haut niveau de leur propre échelle ; les échelles de méthodes différentes ne sont pas comparées.',
    projectIds: top.map((r) => r.projectId),
  });

  const budget = applicable('budget');
  const byCurrency = new Map<string, { planned: number; committed: number; actual: number; ids: string[] }>();
  for (const r of budget) {
    const b = r.budget.value;
    const t = byCurrency.get(b.currency) ?? { planned: 0, committed: 0, actual: 0, ids: [] };
    t.planned += b.planned ?? 0;
    t.committed += b.committed ?? 0;
    t.actual += b.actual ?? 0;
    t.ids.push(r.projectId);
    byCurrency.set(b.currency, t);
  }
  for (const [currency, t] of byCurrency) {
    totals.push({
      key: `budget:${currency}`,
      label: byCurrency.size > 1 ? `Budget (${currency})` : 'Budget',
      value: `prévu ${formatMoney(t.planned)} ${currency} · commandé ${formatMoney(t.committed)} ${currency} · payé ${formatMoney(t.actual)} ${currency}`,
      rule: `Somme des budgets (lignes non annulées) des ${plural(t.ids.length, 'projet', 'projets')} en ${currency} ; des devises différentes ne sont jamais additionnées.`,
      ...exclusion(notApplicable('budget')),
      projectIds: t.ids,
    });
  }
  const over = budget.filter((r) => r.budget.value.overrun);
  totals.push({
    key: 'budgetOverrun',
    label: 'Projets en dépassement',
    value: String(over.length),
    rule: 'Projets dont le commandé ou le payé dépasse le prévu, pour le projet entier ou pour une ligne.',
    projectIds: over.map((r) => r.projectId),
  });

  const late = rows.filter((r) => r.nextMilestone.applicable && r.nextMilestone.value?.late);
  totals.push({
    key: 'lateMilestones',
    label: 'Jalons dépassés',
    value: String(late.length),
    rule: 'Projets actifs dont un jalon non terminé, ou la fin prévue de l’étape en cours, a une date passée ; même règle que le tableau de bord.',
    projectIds: late.map((r) => r.projectId),
  });

  const deps = rows.filter((r) => r.dependencyConflicts > 0);
  totals.push({
    key: 'dependencyConflicts',
    label: 'Dépendances en conflit',
    value: String(rows.reduce((a, r) => a + r.dependencyConflicts, 0)),
    rule: 'Dépendances (« dépend de ») dont l’élément attendu est annulé, supprimé ou en retard, ou finit après le début ou l’échéance de l’élément qui attend ; comptées dans le projet de celui-ci, s’il est actif.',
    projectIds: deps.map((r) => r.projectId),
  });
  return totals;
}

export function portfolioRules(includeClosed: boolean): string[] {
  return [
    includeClosed ? 'Tous les projets sont retenus, y compris clôturés et archivés.' : 'Seuls les projets actifs sont retenus ; les projets clôturés ou archivés sont exclus (filtre pour les inclure).',
    'Chaque indicateur est recalculé à partir des objets du projet source, selon la méthode du projet ; aucune donnée n’est recopiée.',
    '« Sans objet » : la méthode du projet ne permet pas cet indicateur, ou le projet est clôturé ou archivé. Ce n’est pas zéro : le projet est laissé hors de la synthèse.',
    'Avancement, retards, blocages et décisions : mêmes règles que le tableau de bord du projet (l’avancement ne compte que le travail : actions, livrables, jalons et documents, quand la méthode en déclare) ; risques : niveaux du registre des risques de la méthode ; budget : totaux du budget du projet.',
  ];
}
