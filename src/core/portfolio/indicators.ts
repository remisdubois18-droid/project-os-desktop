/**
 * Indicateurs du portefeuille (UC-21), calculés à la lecture à partir des projets sources. Chaque projet reste
 * piloté par sa méthode : les indicateurs s'appuient sur les traits, rôles, catégories d'état et blocs de module
 * de la méthode du projet ; un indicateur sans objet pour une méthode est « non applicable », jamais 0.
 * Règles reprises des modules existants (aucune règle nouvelle) : avancement, retards, blocages et décisions du
 * tableau de bord (`computeCockpit`), niveaux du module Risques, totaux du module Finance.
 * Fonctions pures : la date du jour est un paramètre.
 */
import type { HistoryEvent, Item, PhaseOverview, Project, ProjectStatus } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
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
import { computeCockpit, type CockpitEntry } from '../domain/cockpit';
import { plural } from '../domain/text';
import { computeBudget, formatAmount, resolveFinanceConfig } from '../finance';
import { computeRiskRegister, resolveRisksConfig } from '../risks';

export interface ProjectInput {
  project: Project;
  methodName: string;
  def: MethodDefinition;
  /** Objets non supprimés du projet. */
  items: Item[];
  /** Vue des phases (méthodes à phases) ; null sans phase. */
  phases: PhaseOverview | null;
  /** Dernier événement d'historique du projet. */
  lastEvent: HistoryEvent | null;
  /** Libellé lisible du dernier événement (calculé par l'appelant, qui connaît les objets). */
  lastEventSummary?: string | undefined;
  /** Dépendances de ce projet en conflit (voir `dependencies.ts`). */
  dependencyConflicts: number;
}

const na = <T>(reason: string): Indicator<T> => ({ applicable: false, reason });
const ok = <T>(value: T): Indicator<T> => ({ applicable: true, value });

const refOf = (e: CockpitEntry): PortfolioItemRef => ({ id: e.id, ref: e.ref, title: e.title, date: e.date });

const OPEN_CATEGORIES = ['todo', 'active', null];

function phaseIndicator(def: MethodDefinition, phases: PhaseOverview | null): Indicator<PortfolioPhase> {
  if (def.phases.length === 0 || !phases) return na('Sans objet : la méthode n’a pas de phases.');
  const index = phases.phases.findIndex((p) => p.key === phases.current);
  if (index < 0) return ok({ key: null, label: 'Toutes les phases sont passées', position: null, count: phases.phases.length });
  return ok({ key: phases.current, label: phases.phases[index]!.label, position: index + 1, count: phases.phases.length });
}

function milestoneIndicator(
  def: MethodDefinition,
  project: Project,
  phases: PhaseOverview | null,
  next: CockpitEntry | null,
  noMilestoneType: boolean,
  today: string,
): Indicator<PortfolioMilestone | null> {
  if (phases && phases.current && phases.milestoneLabel) {
    // Date prévue du jalon planifiée pour le projet (demande F-3), sinon aucune ; dépassée : règle du tableau de bord.
    const date = phases.phases.find((p) => p.key === phases.current)?.plannedEnd ?? null;
    return ok({ label: phases.milestoneLabel, date, late: !!date && date < today && project.status === 'active', item: null, source: 'phase' });
  }
  // Prochain objet jalon : le tableau de bord ne retient que les dates à venir (jamais dépassé ici).
  if (!noMilestoneType) return ok(next ? { label: next.title, date: next.date, late: false, item: refOf(next), source: 'item' } : null);
  if (def.phases.length > 0) return ok(null);
  return na('Sans objet : la méthode n’a pas de jalons.');
}

function progressIndicator(cockpit: ReturnType<typeof computeCockpit>, def: MethodDefinition): Indicator<PortfolioProgress> {
  const workTypes = def.objectTypes.filter((t) => t.workflow && !t.traits.some((x) => x === 'risk' || x === 'cost'));
  if (workTypes.length === 0) return na('Sans objet : la méthode n’a pas d’éléments à suivre (hors risques et lignes budgétaires).');
  const byType = cockpit.progress.map((p) => ({ typeKey: p.typeKey, label: p.label, done: p.done, counted: p.total - p.cancelled }));
  const done = byType.reduce((a, t) => a + t.done, 0);
  const counted = byType.reduce((a, t) => a + t.counted, 0);
  return ok({ done, counted, ratio: counted > 0 ? done / counted : null, byType });
}

function risksIndicator(def: MethodDefinition, items: Item[]): Indicator<PortfolioRisks> {
  const state = resolveRisksConfig(def);
  if (!state.config) {
    // Texte gardé tant que le test de la coordination `tests/integration/portfolio.test.ts` le vérifie (demande R-12).
    return na(state.issues.length ? 'La configuration des risques de la méthode est invalide.' : 'La méthode du projet ne configure pas le module Risques.');
  }
  const levels = [...state.config.levels].sort((a, b) => a.min - b.min);
  const rank = (key: string) => levels.findIndex((l) => l.key === key);
  let open = 0;
  let unrated = 0;
  let best: { key: string; label: string; color: string | null; rank: number; items: PortfolioItemRef[] } | null = null;
  // Le registre ne calcule qu'un type à la fois : on le calcule pour chaque type de risque configuré.
  for (const cfg of state.config.types) {
    const reg = computeRiskRegister(def, state, items, { typeKey: cfg.typeKey, scope: 'open' });
    if (reg.typeKey !== cfg.typeKey) continue;
    for (const row of reg.rows) {
      if (!OPEN_CATEGORIES.includes(row.category)) continue;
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

function budgetIndicator(def: MethodDefinition, items: Item[], project: Project): Indicator<PortfolioBudget> {
  const state = resolveFinanceConfig(def);
  if (!state.config?.budget) {
    return na(state.issues.length ? 'La configuration du budget de la méthode est invalide.' : 'La méthode du projet ne configure pas de budget.');
  }
  const b = computeBudget(def, state, items, project.fields);
  const has = (k: 'planned' | 'committed' | 'actual') => b.measures.find((m) => m.key === k)?.available ?? false;
  const overrun = b.lines.some((l) => !l.excluded && l.overruns.length > 0) || b.alerts.some((a) => a.level === 'danger');
  return ok({
    currency: b.currency,
    planned: has('planned') ? b.totals.planned : null,
    committed: has('committed') ? b.totals.committed : null,
    actual: has('actual') ? b.totals.actual : null,
    overrun,
    alerts: b.alerts.map((a) => a.message),
  });
}

function activity(ev: HistoryEvent | null, summary: string | undefined): PortfolioActivity | null {
  if (!ev) return null;
  return { at: ev.at, actorName: ev.actorName, summary: summary ?? ev.action };
}

/** Indicateurs d'un projet. */
export function computeProjectRow(input: ProjectInput, today: string): PortfolioProjectRow {
  const { project, def, items } = input;
  const live = items.filter((i) => !i.deletedAt);
  const cockpit = computeCockpit(def, live, today);
  const hasDue = def.objectTypes.some((t) => t.workflow && t.roles?.due);
  const hasBlocked = def.workflows.some((w) => w.states.some((s) => s.blocked));
  const hasDecision = def.objectTypes.some((t) => t.traits.includes('decision'));
  return {
    projectId: project.id,
    code: project.code,
    name: project.name,
    status: project.status,
    methodKey: project.methodKey,
    methodName: input.methodName,
    methodVersion: project.methodVersion,
    phase: phaseIndicator(def, input.phases),
    nextMilestone: milestoneIndicator(def, project, input.phases, cockpit.nextMilestone, cockpit.noMilestoneType, today),
    progress: progressIndicator(cockpit, def),
    overdue: hasDue ? ok(cockpit.overdue.map(refOf)) : na('Sans objet : la méthode ne donne pas d’échéance à ses éléments.'),
    blocked: hasBlocked ? ok(cockpit.blocked.map(refOf)) : na('Sans objet : la méthode n’a pas d’état « bloqué ».'),
    pendingDecisions: hasDecision ? ok(cockpit.pendingDecisions.map(refOf)) : na('Sans objet : la méthode n’a pas de type de décision.'),
    risks: risksIndicator(def, live),
    budget: budgetIndicator(def, live, project),
    dependencyConflicts: input.dependencyConflicts,
    lastActivity: activity(input.lastEvent, input.lastEventSummary),
    tabs: {
      phase: 'phases',
      nextMilestone: def.phases.length > 0 ? 'phases' : 'cockpit',
      progress: 'cockpit',
      overdue: 'cockpit',
      blocked: 'cockpit',
      pendingDecisions: 'cockpit',
      risks: 'tab:risks',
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
  // repli de la règle (U-6, MC69-U-5). La même phrase reste en fin de règle tant que le test de la coordination
  // `tests/unit/portfolio.test.ts` la vérifie là (demande R-12 ; choix réversible, à revoir).
  const exclusionText = (n: number) => (n ? `${plural(n, 'projet est exclu', 'projets sont exclus')} (indicateur non applicable à sa méthode).` : '');
  const naText = (n: number) => (n ? ` ${exclusionText(n)}` : '');
  const exclusion = (n: number): { exclusion?: string } => (n ? { exclusion: exclusionText(n) } : {});

  totals.push({ key: 'projects', label: 'Projets', value: String(rows.length), rule: 'Projets retenus par le filtre.', projectIds: rows.map((r) => r.projectId) });

  const prog = applicable('progress');
  const done = prog.reduce((a, r) => a + r.progress.value.done, 0);
  const counted = prog.reduce((a, r) => a + r.progress.value.counted, 0);
  totals.push({
    key: 'progress',
    label: 'Avancement global',
    value: counted ? `${Math.round((done / counted) * 100)} %` : '—',
    rule: `Éléments terminés sur éléments non annulés, tous projets (${done} sur ${counted}, hors risques et lignes budgétaires) ; même règle que le tableau de bord de chaque projet.${naText(notApplicable('progress'))}`,
    ...exclusion(notApplicable('progress')),
    projectIds: prog.filter((r) => r.progress.value.counted > 0).map((r) => r.projectId),
  });

  for (const [key, label, what] of [
    ['overdue', 'Éléments en retard', 'Éléments ouverts dont l’échéance est passée'],
    ['blocked', 'Éléments bloqués', 'Éléments dans un état « bloqué » de leur méthode'],
    ['pendingDecisions', 'Décisions attendues', 'Décisions ouvertes'],
  ] as const) {
    const list = applicable(key);
    const n = list.reduce((a, r) => a + r[key].value.length, 0);
    totals.push({
      key,
      label,
      value: String(n),
      rule: `${what}, tous projets ; même règle que le tableau de bord de chaque projet.${naText(notApplicable(key))}`,
      ...exclusion(notApplicable(key)),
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
    rule: `Risques ouverts (à traiter ou en traitement), tous projets dont la méthode a un registre des risques.${naText(notApplicable('risks'))}`,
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
      value: `prévu ${formatAmount(t.planned)} ${currency} · engagé ${formatAmount(t.committed)} ${currency} · réalisé ${formatAmount(t.actual)} ${currency}`,
      rule: `Totaux du budget (lignes non annulées) des ${plural(t.ids.length, 'projet', 'projets')} en ${currency} ; des devises différentes ne sont jamais additionnées.${naText(notApplicable('budget'))}`,
      ...exclusion(notApplicable('budget')),
      projectIds: t.ids,
    });
  }
  const over = budget.filter((r) => r.budget.value.overrun);
  totals.push({
    key: 'budgetOverrun',
    label: 'Projets en dépassement',
    value: String(over.length),
    rule: 'Projets dont l’engagé ou le réalisé dépasse le prévu, pour le projet entier ou pour une ligne.',
    projectIds: over.map((r) => r.projectId),
  });

  const late = rows.filter((r) => r.nextMilestone.applicable && r.nextMilestone.value?.late);
  totals.push({
    key: 'lateMilestones',
    label: 'Jalons de phase dépassés',
    value: String(late.length),
    rule: 'Projets actifs dont la date prévue du jalon de la phase en cours est passée (jalon sans date non compté) ; même règle que le tableau de bord.',
    projectIds: late.map((r) => r.projectId),
  });

  const deps = rows.filter((r) => r.dependencyConflicts > 0);
  totals.push({
    key: 'dependencyConflicts',
    label: 'Dépendances en conflit',
    value: String(rows.reduce((a, r) => a + r.dependencyConflicts, 0)),
    rule: 'Dépendances (« dépend de ») dont l’élément amont est annulé, supprimé ou en retard, ou finit après le début ou l’échéance de l’élément aval ; comptées dans le projet de l’élément aval.',
    projectIds: deps.map((r) => r.projectId),
  });
  return totals;
}

export const PORTFOLIO_STATUSES_DEFAULT: ProjectStatus[] = ['active'];

export function portfolioRules(includeClosed: boolean): string[] {
  return [
    includeClosed ? 'Tous les projets sont retenus, y compris clôturés et archivés.' : 'Seuls les projets actifs sont retenus ; les projets clôturés ou archivés sont exclus (filtre pour les inclure).',
    'Chaque indicateur est recalculé à partir des objets du projet source, selon la méthode du projet ; aucune donnée n’est recopiée.',
    '« Non applicable » : la méthode du projet ne permet pas cet indicateur (ce n’est pas une valeur nulle) ; le projet est alors exclu de la synthèse correspondante.',
    'Avancement, retards, blocages et décisions : mêmes règles que le tableau de bord du projet ; risques : niveaux du registre des risques de la méthode ; budget : totaux du budget du projet.',
  ];
}
