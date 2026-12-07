/**
 * Valeurs d'un rapport pour les communications (BAO-7, UC-15, UC-29 en partie) : météo dite en mots, « fait depuis le dernier
 * point » et écarts. Noyau pur : les écarts reprennent des valeurs **déjà calculées** par le produit (comparaison à la
 * référence `baselines.compare`, totaux du budget `finance.budget` lus au jour du point) : aucun calcul nouveau, seulement la
 * mise en phrases. Les éléments que le lecteur ne lit pas sont retirés avant (`readable`).
 *
 * MANDAT-AUTONOMIE, tranche l3-1 (D-288) :
 * - S07-b : l'écart d'une date à la référence est compté en **jours de travail de l'équipe** par `workdayGap`
 *   (`core/domain/workday-spans.ts`), la règle de l'onglet « Références » et celle sur laquelle repose `dependencyGap`
 *   (`link-timing.ts`, lot 1) : aucune seconde règle. Jours non lus ou date hors de 2000 à 2999 : jours du calendrier, et c'est dit.
 * - L3.8-b, L3.8-g : les valeurs du rapport d'un point (retards, blocages, décisions, risques, écarts, phase) sont **figées** à la
 *   création (`ReportFrozen`) et relues réduites aux éléments que le lecteur lit ; `pointCommunicationContext` est le seul
 *   chemin qui les met en variables, pour les exports (serveur) comme pour l'onglet « Communications » (écran).
 * - L3.8-h : un point sans valeurs figées est dit « historique incomplet » ; rien n'est complété avec la date du jour.
 * - Relecture du 2026-12-07 : R1, les parties qu'un auteur à la lecture partielle ne pouvait pas voir entières (`incompleteParts`)
 *   restent « à compléter » pour tout lecteur, et `AUTHOR_PARTIAL_SCOPE` le dit (sur le modèle de la mention m6 du budget) ; R5,
 *   aucun nom n'est gardé : ni « retards du responsable », ni colonne « Responsable » au diaporama d'un point (`pointDeckSlides`).
 */
import { buildCommunicationContext, type ContextInput, type ContextRisk } from '../communications/context';
import { TO_COMPLETE, type CommunicationContext } from '../communications/model';
import type { ProgressReportSummary, ReportBudgetTotals, ReportContextValues, ReportFrozen, ReportFrozenEntry, ReportFrozenGaps, ReportFrozenPart, ReportSnapshotItem } from '../contracts/api/reports';
import type { BaselineComparison } from '../contracts/entities';
import type { Cockpit, CockpitEntry } from '../domain/cockpit';
import { formatDateFr } from '../domain/dates';
import { workdayGap } from '../domain/workday-spans';
import type { WorkCalendar } from '../domain/workdays';
import { formatAmount } from '../finance/format';
import type { DeckSlide } from '../presentations/deck-build';
import { sinceLastReport, type ReportScope } from './since';
import { weatherText } from './weather';

export const NO_GAP = 'Aucun écart relevé.';

/** Repli dit quand les jours de travail de l'équipe ne se lisaient pas (S07-b) : ligne ajoutée après les écarts. */
export const GAPS_CALENDAR_DAYS_NOTE = 'Les jours de travail de l’équipe ne se lisaient pas : ces écarts sont comptés en jours du calendrier.';

/**
 * Mention « historique incomplet » (L3.8-h) : ajoutée aux écarts d'un point qui n'a pas ses valeurs figées. Les parties qui en
 * dépendent restent « à compléter » ; aucune n'est reprise de la date du jour.
 */
export const HISTORY_INCOMPLETE =
  'Historique incomplet : ce point a été enregistré sans ses retards, risques, décisions et écarts du jour du point. Project OS ne les remplace pas par ceux d’aujourd’hui : ces parties restent à compléter.';

/**
 * Mention d'un point fait par un auteur qui ne lisait pas tout le projet (relecture R1) : ajoutée aux écarts, à l'écran comme aux
 * exports (un seul chemin, `contextOf` du service). Ne nomme ni les types ni les éléments.
 */
export const AUTHOR_PARTIAL_SCOPE =
  'Portée limitée : l’auteur de ce point ne lisait pas tout le projet. Les parties qui dépendent d’éléments qu’il ne lisait pas restent à compléter, et les écarts relevés se limitent à ce qu’il lisait.';

const days = (n: number | undefined) => (n === undefined ? '' : ` (${n > 0 ? '+' : ''}${n} jour${Math.abs(n) > 1 ? 's' : ''})`);
/** « (+10 jours de travail) », « (−3 jours de travail) », « (0 jour de travail) » : même écriture que l'onglet « Références ». */
const workdays = (n: number) => ` (${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)} jour${Math.abs(n) > 1 ? 's' : ''} de travail)`;
const day = (v: unknown) => (typeof v === 'string' && v ? formatDateFr(v) || v : null);
/** « du 01/12/2026 au 11/12/2026 », « posée au 20/12/2026 » (aucune date à la référence), « retirée (le 01/12/2026 à la référence) ». */
const span = (before: unknown, after: unknown): string => {
  const b = day(before);
  const a = day(after);
  if (b && a) return `du ${b} au ${a}`;
  if (a) return `posée au ${a} (aucune date à la référence)`;
  if (b) return `retirée (le ${b} à la référence)`;
  return 'sans date';
};

/**
 * Écart d'une date : jours de travail de l'équipe (`workdayGap`, intervalle ]référence, actuelle]) ; sans calendrier, date
 * absente ou hors bornes : l'écart du serveur en jours du calendrier (`days`). `calendar` : vrai si ce repli a servi.
 */
function gapText(cal: WorkCalendar | null, baseline: unknown, current: unknown, calendarDays: number | undefined): { text: string; calendar: boolean } {
  const work = cal && typeof baseline === 'string' && typeof current === 'string' ? workdayGap(cal, baseline, current) : undefined;
  if (work !== undefined) return { text: workdays(work), calendar: false };
  return { text: days(calendarDays), calendar: calendarDays !== undefined };
}

/**
 * Écarts de dates à la référence, au jour où ils sont lus (création d'un point) : tous les éléments comparés, chacun avec son
 * identifiant (le lecteur est filtré ensuite, `gapLinesOf`) ; jalons de phase compris (identifiant `null`). `cal` : calendrier
 * de l'équipe (`null` : non lu, jours du calendrier, dit par `GAPS_CALENDAR_DAYS_NOTE`).
 */
export function frozenBaselineGaps(c: Pick<BaselineComparison, 'baseline' | 'changed' | 'milestones'>, cal: WorkCalendar | null, readable?: ReadonlySet<string>): ReportFrozenGaps {
  const ref = `référence n° ${c.baseline.number}`;
  const lines: ReportFrozenGaps['lines'] = [];
  let calendar = false;
  for (const m of c.milestones) {
    const g = gapText(cal, m.baseline, m.current, m.days);
    calendar ||= g.calendar;
    lines.push({ id: null, text: `Jalon « ${m.label} » : ${span(m.baseline, m.current)}${g.text}, ${ref}` });
  }
  for (const ch of c.changed) {
    if (readable && !readable.has(ch.id)) continue;
    for (const x of ch.changes) {
      if (x.field !== 'due' && x.field !== 'start') continue;
      const g = gapText(cal, x.baseline, x.current, x.days);
      calendar ||= g.calendar;
      lines.push({ id: ch.id, text: `${x.label} : ${ch.ref} — ${ch.title.replace(/\s+/g, ' ').trim()}, ${span(x.baseline, x.current)}${g.text}, ${ref}` });
    }
  }
  return { unit: calendar ? 'calendar' : 'workdays', lines };
}

/** Lignes d'écarts figées réduites aux éléments que le lecteur lit ; repli en jours du calendrier dit après les lignes. */
export function gapLinesOf(g: ReportFrozenGaps, readable: ReadonlySet<string>): string[] {
  const lines = g.lines.filter((l) => l.id === null || readable.has(l.id)).map((l) => l.text);
  return g.unit === 'calendar' && lines.length > 0 ? [...lines, GAPS_CALENDAR_DAYS_NOTE] : lines;
}

/** Écarts de dates à la référence, pour les seuls éléments lus ; jalons de phase compris ; jours de travail de l'équipe (S07-b). */
export function baselineGapLines(c: Pick<BaselineComparison, 'baseline' | 'changed' | 'milestones'>, readable: ReadonlySet<string>, cal: WorkCalendar | null): string[] {
  return gapLinesOf(frozenBaselineGaps(c, cal), readable);
}

/**
 * Totaux du budget lus au jour du point (aucun calcul nouveau). `authorPartial` (COORD-FUITES-D268, relance 4, m6) : l'auteur du
 * point ne lisait pas tout le projet — ses totaux sont ceux des lignes qu'il lisait, et la ligne le dit (sans rien nommer).
 */
export function budgetGapLine(b: ReportBudgetTotals, reportDate: string, authorPartial = false): string {
  const cur = b.currency ? ` ${b.currency}` : '';
  return `Budget au ${formatDateFr(reportDate)}${authorPartial ? ' (lignes que lisait l’auteur du point)' : ''} : prévu ${formatAmount(b.planned)}${cur}, commandé ${formatAmount(b.committed)}${cur}, payé ${formatAmount(b.actual)}${cur}`;
}

export interface ReportValuesInput {
  report: ProgressReportSummary;
  /** Cliché du point, déjà réduit aux éléments que le lecteur lit. */
  snapshot: readonly ReportSnapshotItem[];
  /** Portée lue par le créateur du point (`null` : tout le projet). */
  scope?: ReportScope;
  /** Point précédent (cliché réduit de même, portée de son créateur), ou `null` pour le premier point. */
  previous: { reportDate: string; snapshot: readonly ReportSnapshotItem[]; scope?: ReportScope } | null;
  /** Portée que le lecteur lit maintenant (`null` : tout le projet). */
  readerScope?: ReportScope;
  /** Lignes d'écarts déjà mises en phrases ; `null` : aucune section d'écarts lue (variable absente). */
  gaps: string[] | null;
}

export function reportContextValues(input: ReportValuesInput): ReportContextValues {
  const since = sinceLastReport(input.previous, input.snapshot, { current: input.scope ?? null, reader: input.readerScope ?? null });
  const note = input.report.weatherNote.trim();
  return {
    weather: `${weatherText(input.report.weather)} (point du ${formatDateFr(input.report.reportDate)})`,
    weatherNote: note === '' ? null : note,
    since: since.lines,
    sinceEmpty: since.empty,
    gaps: input.gaps,
  };
}

/* ------------------------------------------------------------------ valeurs figées d'un point (tranche l3-1) */

/**
 * Valeurs figées réduites à ce que le lecteur lit maintenant : éléments par identifiant (`readable`, `items.list` sous ses
 * droits) ; risques et écarts seulement s'il lit ces sections (décisions à blanc du serveur). Prochaine action ou réunion
 * illisible : absente (« à compléter »), jamais remplacée par une autre.
 */
export function readableFrozen(f: ReportFrozen, readable: ReadonlySet<string>, sections: { risks: boolean; baseline: boolean }): ReportFrozen {
  const keep = (e: ReportFrozenEntry | null) => (e && readable.has(e.id) ? e : null);
  const list = (l: readonly ReportFrozenEntry[]) => l.filter((e) => readable.has(e.id));
  return {
    asOf: f.asOf,
    phase: f.phase,
    progressTypes: f.progressTypes,
    overdue: list(f.overdue),
    blocked: list(f.blocked),
    pendingDecisions: list(f.pendingDecisions),
    nextAction: keep(f.nextAction),
    nextMeeting: keep(f.nextMeeting),
    risks: sections.risks && f.risks ? f.risks.filter((r) => readable.has(r.id)) : null,
    baselineGaps: sections.baseline && f.baselineGaps ? { unit: f.baselineGaps.unit, lines: f.baselineGaps.lines.filter((l) => l.id === null || readable.has(l.id)) } : null,
    incompleteParts: f.incompleteParts,
  };
}

type ContextCockpit = ContextInput['cockpit'];
const asCockpitEntry = (e: ReportFrozenEntry): CockpitEntry => ({ ...e, assignee: null });

/**
 * Tableau de bord du rapport d'un point, tiré de ses valeurs figées (déjà réduites au lecteur) : avancement recompté sur le
 * cliché réduit (catégories gardées au jour du point), listes et prochaines échéances telles qu'elles étaient.
 */
export function frozenCockpit(f: ReportFrozen, snapshot: readonly ReportSnapshotItem[]): ContextCockpit {
  const progress: Cockpit['progress'] = f.progressTypes
    .map((t) => {
      const list = snapshot.filter((s) => s.typeKey === t.typeKey);
      const done = list.filter((s) => s.category === 'done').length;
      const cancelled = list.filter((s) => s.category === 'cancelled').length;
      return { typeKey: t.typeKey, label: t.label, total: list.length, done, cancelled, open: list.length - done - cancelled, ratio: list.length - cancelled > 0 ? done / (list.length - cancelled) : null };
    })
    .filter((p) => p.total > 0);
  return {
    progress,
    overdue: f.overdue.map(asCockpitEntry),
    blocked: f.blocked.map(asCockpitEntry),
    pendingDecisions: f.pendingDecisions.map(asCockpitEntry),
    nextAction: f.nextAction ? asCockpitEntry(f.nextAction) : null,
    nextMeeting: f.nextMeeting ? asCockpitEntry(f.nextMeeting) : null,
  };
}

/** Variables tirées du jour (tableau de bord, risques, phase) : rendues « à compléter » pour un point à l'historique incomplet. */
const DAY_VARIABLES = ['phase', 'avancement', 'retards', 'blocages', 'decisions_attendues', 'prochaine_reunion', 'prochaine_action', 'retards_responsable', 'risques'] as const;

/** Variables d'une partie du rapport (relecture R1) : « à compléter » quand l'auteur ne pouvait pas la voir entière. */
const PART_VARIABLES: Record<ReportFrozenPart, readonly (typeof DAY_VARIABLES)[number][]> = {
  progress: ['avancement'],
  overdue: ['retards', 'retards_responsable'],
  blocked: ['blocages'],
  pendingDecisions: ['decisions_attendues'],
  nextAction: ['prochaine_action'],
  nextMeeting: ['prochaine_reunion'],
  risks: ['risques'],
};

/** Variables rendues « à compléter » (absentes laissées telles quelles). */
function toComplete(context: CommunicationContext, names: Iterable<string>): CommunicationContext {
  const out: CommunicationContext = { ...context };
  for (const name of names) {
    const v = out[name];
    if (!v) continue;
    out[name] = v.kind === 'list' ? { kind: 'list', items: null, empty: '' } : v.kind === 'text' ? { kind: 'text', value: null } : { kind: 'sections', sections: null };
  }
  return out;
}

/**
 * Contexte des variables du rapport d'**un point** : le seul chemin, pour les exports (serveur) et l'onglet « Communications »
 * ouvert sur ce point (écran). Valeurs figées (`frozen`, déjà réduites au lecteur) : tableau de bord, risques, phase et jour du
 * point. Sans elles (`null`, historique incomplet) : aucune donnée du jour, ces variables restent « à compléter ».
 * Avec elles : les parties que l'auteur ne pouvait pas voir entières (`incompleteParts`) restent « à compléter » (R1) ; les retards
 * d'un responsable aussi, toujours, car le point ne garde aucun nom (R5).
 */
export function pointCommunicationContext(p: {
  base: Omit<ContextInput, 'today' | 'phase' | 'cockpit' | 'risks' | 'report'>;
  reportDate: string;
  frozen: ReportFrozen | null;
  /** Cliché du point réduit au lecteur. */
  snapshot: readonly ReportSnapshotItem[];
  report: ReportContextValues | null;
}): CommunicationContext {
  const f = p.frozen;
  const empty: ContextCockpit = { progress: [], overdue: [], blocked: [], pendingDecisions: [], nextAction: null, nextMeeting: null };
  const risks: ContextRisk[] | null = f?.risks ? f.risks.map((r) => ({ ref: r.ref, title: r.title, level: r.level, score: r.score })) : null;
  const context = buildCommunicationContext({ ...p.base, today: f ? f.asOf : p.reportDate, phase: f ? f.phase : null, cockpit: f ? frozenCockpit(f, p.snapshot) : empty, risks, report: p.report });
  if (!f) return toComplete(context, DAY_VARIABLES);
  return toComplete(context, ['retards_responsable', ...f.incompleteParts.flatMap((part) => PART_VARIABLES[part])]);
}

/**
 * Diaporama du rapport d'**un point** (R5) : diapositives de `reportDeckSlides`, tableau des retards adapté aux valeurs figées. Le
 * point ne garde aucun nom : la colonne « Responsable », toujours vide, est retirée. Point sans valeurs figées, ou retards que
 * l'auteur ne pouvait pas voir entiers : le tableau devient « à compléter » (jamais « Aucun élément en retard. »).
 */
export function pointDeckSlides(slides: readonly DeckSlide[], frozen: ReportFrozen | null): DeckSlide[] {
  const unknown = !frozen || frozen.incompleteParts.includes('overdue');
  return slides.map((s) => {
    if (s.kind !== 'table' || s.title !== 'Retards') return s;
    if (unknown) return { kind: 'bullets', title: s.title, items: [TO_COMPLETE] };
    const at = s.columns.indexOf('Responsable');
    if (at < 0) return s;
    const keep = <T>(row: readonly T[]) => row.filter((_, i) => i !== at);
    return { ...s, columns: keep(s.columns), rows: s.rows.map(keep) };
  });
}
