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
 *   aucun nom n'est gardé : ni « retards du responsable », ni colonne « Responsable » au diaporama d'un point. Tranche l3-5 (D-290
 *   Q13) : le responsable de chaque retard est désormais figé ; ces deux sorties reviennent pour les points qui le gardent.
 *
 * MANDAT-AUTONOMIE, tranche l3-4 (D-288 ; L3.7-b, L3.8-d, S31, L2bis-B9) :
 * - `committeeIndicators` est la **seule** fonction qui met en indicateurs de comité (valeur, unité, date d'arrêté, règle,
 *   exclusions, sources lisibles par le lecteur) les mesures de l'encart « Avancement » : celles du jour (écran) comme la
 *   photographie d'un point (rapport, exports) ;
 * - `pointDeckInput` remplace l'adaptation après coup du diaporama d'un point : retards inconnus, colonne « Responsable »,
 *   décisions figées reliées à leurs objets, indicateurs et pièces passent par les options de `reportDeckSlides` ;
 * - `pointAnnexBlocks` : indicateurs et pièces du point ajoutés au texte des fichiers Word et PDF (même texte pour les deux).
 *
 * MANDAT-AUTONOMIE, tranche l3-4b (D-288 ; L3.8-e, L3.8-d, S31) : `readableAnnex` réduit l'annexe d'un point (éditions diffusées,
 * pièces ajoutées après le point) aux documents que le lecteur lit, par la règle des pièces figées (`readableFrozen`) ; les pièces
 * ajoutées entrent dans le Word, le PDF (`pointAnnexBlocks`) et le diaporama (`pointDeckInput`) sous « Pièces ajoutées après le point ».
 */
import { buildCommunicationContext, type ContextInput, type ContextRisk } from '../communications/context';
import { TO_COMPLETE, type CommunicationContext } from '../communications/model';
import type { Block } from '../communications/render';
import type {
  CommitteeIndicator,
  CommitteeIndicators,
  ProgressReportSummary,
  ReportAnnex,
  ReportBudgetTotals,
  ReportContextValues,
  ReportFrozen,
  ReportFrozenEntry,
  ReportFrozenGaps,
  ReportFrozenMeasures,
  ReportFrozenPart,
  ReportSnapshotItem,
} from '../contracts/api/reports';
import type { BaselineComparison } from '../contracts/entities';
import { progressOfType, type Cockpit, type CockpitEntry, type TypeProgress } from '../domain/cockpit';
import { formatDateFr } from '../domain/dates';
import { plural } from '../domain/text';
import { workdayGap } from '../domain/workday-spans';
import type { WorkCalendar } from '../domain/workdays';
import { formatAmount, formatMoney } from '../finance/format';
import { unknownRemainingText } from '../timesheets/summary';
import { ADDED_PIECES_TITLE, pieceLines, type ReportDeckInput } from './deck';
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
  return `Budget au ${formatDateFr(reportDate)}${authorPartial ? ' (lignes que lisait l’auteur du point)' : ''} : prévu ${formatMoney(b.planned)}${cur}, commandé ${formatMoney(b.committed)}${cur}, payé ${formatMoney(b.actual)}${cur}`;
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
 * Tranche l3-4 : `whole`, donné par le serveur au seul lecteur qui lit chaque élément du projet **supprimés compris**, avec le cliché
 * entier du point. À ce lecteur seulement : sommes de la charge et du temps (`measures`) ; comptes des éléments terminés sur le
 * cliché entier (`wholeProgress`, relecture R2 : un élément supprimé après le point ne les change plus) ; nombre de pièces
 * supprimées depuis le point (`piecesRemoved`, relecture R3 : il lit les supprimés, une pièce absente de sa liste l'a été).
 */
export function readableFrozen(
  f: ReportFrozen,
  readable: ReadonlySet<string>,
  sections: { risks: boolean; baseline: boolean; whole?: { snapshot: readonly ReportSnapshotItem[] } | undefined },
): ReportFrozen {
  const keep = (e: ReportFrozenEntry | null) => (e && readable.has(e.id) ? e : null);
  const list = (l: readonly ReportFrozenEntry[]) => l.filter((e) => readable.has(e.id));
  const whole = sections.whole;
  // Tranche l3-4 : mesures de la charge (sommes sur tout ce que lisait l'auteur) rendues seulement à un lecteur qui lit chaque
  // élément du projet, supprimés compris ; une méthode qui ne suit pas la charge n'a aucune somme à taire.
  const measures = f.measures === undefined ? {} : { measures: f.measures && (whole || f.measures.unit === null) ? f.measures : null };
  const pieces = f.pieces?.filter((x) => readable.has(x.id));
  const removed = whole && f.pieces && pieces ? f.pieces.length - pieces.length : 0;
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
    ...measures,
    ...(pieces === undefined ? {} : { pieces }),
    // Tranche l3-5 : éléments retirés de l'avancement, réduits à ceux que le lecteur lit (son recompte ne lit que ceux-là).
    ...(f.progressExcluded === undefined ? {} : { progressExcluded: f.progressExcluded.filter((id) => readable.has(id)) }),
    // Seulement si un élément du cliché a disparu de sa liste (supprimé depuis le point) : sinon les comptes réduits sont les mêmes
    // et la réponse reste celle d'avant.
    ...(whole && whole.snapshot.some((x) => !readable.has(x.id)) ? { wholeProgress: countedProgress(f, whole.snapshot) } : {}),
    ...(removed > 0 ? { piecesRemoved: removed } : {}),
  };
}

/**
 * Annexe d'un point réduite à ce que le lecteur lit (tranche l3-4b) : éditions et pièces ajoutées dont le document est un élément qu'il
 * lit (`readable`, `items.list` sous ses droits : même règle que les pièces figées de `readableFrozen`). Au seul lecteur qui lit chaque
 * élément du projet, supprimés compris (`whole`), le nombre d'éditions et de pièces ajoutées dont le document a été supprimé depuis,
 * sans titre ; tout autre lecteur n'en apprend rien (dire qu'une édition manque révélerait une suppression qu'il ne voit pas).
 */
export function readableAnnex(a: ReportAnnex, readable: ReadonlySet<string>, whole: boolean): ReportAnnex {
  const editions = a.editions.filter((e) => readable.has(e.documentId));
  const addedPieces = a.addedPieces.filter((x) => readable.has(x.id));
  const editionsRemoved = whole ? a.editions.length - editions.length : 0;
  const addedPiecesRemoved = whole ? a.addedPieces.length - addedPieces.length : 0;
  return { editions, addedPieces, ...(editionsRemoved > 0 ? { editionsRemoved } : {}), ...(addedPiecesRemoved > 0 ? { addedPiecesRemoved } : {}) };
}

/** Éditions diffusées supprimées depuis (tranche l3-4b) : « 1 édition supprimée », sans titre. */
export const removedEditionsText = (n: number) => plural(n, 'édition supprimée', 'éditions supprimées');

/**
 * Éléments terminés par type du point, comptés sur un cliché (règle unique `progressOfType`) ; types sans élément omis. Tranche l3-5 :
 * les éléments retirés de l'avancement au jour du point (`progressExcluded`, éditions diffusées hors de la méthode) ne sont pas comptés ;
 * un point plus ancien, sans ce membre, garde ses comptes (S31).
 */
function countedProgress(f: ReportFrozen, snapshot: readonly ReportSnapshotItem[]): TypeProgress[] {
  const out = new Set(f.progressExcluded ?? []);
  const counted = out.size === 0 ? snapshot : snapshot.filter((s) => !out.has(s.id));
  return f.progressTypes.map((t) => progressOfType(t.typeKey, t.label, counted.filter((s) => s.typeKey === t.typeKey).map((s) => s.category))).filter((p) => p.total > 0);
}

type ContextCockpit = ContextInput['cockpit'];
/** Tranche l3-5 : le responsable figé d'un retard est transmis tel quel ; aucun autre nom (blocages, décisions, point ancien). */
const asCockpitEntry = ({ assignee, ...e }: ReportFrozenEntry): CockpitEntry => ({ ...e, assignee: assignee ?? null });

/**
 * Le point garde-t-il le responsable de ses retards (tranche l3-5) ? Marqueur au niveau du point (relecture, constat 1 : jamais déduit
 * d'une liste de retards vide) : `progressExcluded`, posé sur chaque point créé depuis la tranche. Point plus ancien : « retards du
 * responsable » reste « à compléter » et le diaporama garde le tableau sans colonne « Responsable ».
 */
export const keepsOverdueAssignees = (f: Pick<ReportFrozen, 'progressExcluded'>): boolean => f.progressExcluded !== undefined;

/**
 * Tableau de bord du rapport d'un point, tiré de ses valeurs figées (déjà réduites au lecteur) : avancement recompté sur le
 * cliché réduit (catégories gardées au jour du point), listes et prochaines échéances telles qu'elles étaient. Relecture R2 de la
 * tranche l3-4 : pour le lecteur qui lit chaque élément du projet, supprimés compris, les comptes du cliché entier
 * (`wholeProgress`, faits par `readableFrozen`) — les mêmes à l'écran « Communications », au Word, au PDF et au diaporama.
 */
export function frozenCockpit(f: ReportFrozen, snapshot: readonly ReportSnapshotItem[]): ContextCockpit {
  const progress: Cockpit['progress'] = f.wholeProgress ?? countedProgress(f, snapshot);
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
 * d'un responsable aussi pour un point plus ancien, qui ne garde aucun nom (R5) ; tranche l3-5 : un point qui garde le responsable de
 * ses retards les rend (Q13).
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
  // Tranche l3-5 (Q13) : « retards du responsable » se lit sur les noms figés ; un point plus ancien, sans eux, reste « à compléter ».
  return toComplete(context, [...(keepsOverdueAssignees(f) ? [] : ['retards_responsable']), ...f.incompleteParts.flatMap((part) => PART_VARIABLES[part])]);
}

/* ------------------------------------------------------------------ indicateurs de comité (tranche l3-4, L3.7-b) */

/** Mesures de la charge d'un point non communiquées au lecteur : il ne lit pas chaque élément du projet. */
export const INDICATOR_MEASURES_WITHHELD =
  'Mesures de la charge arrêtées sur tout le projet : votre compte ne lit pas chaque élément, elles ne vous sont pas communiquées.';
/** Point enregistré avant la conservation des mesures de la charge : elles ne sont pas remplacées par celles du jour. */
export const INDICATOR_MEASURES_NOT_KEPT =
  'Mesures de la charge non conservées pour ce point (enregistré avant leur conservation) : Project OS ne les remplace pas par celles d’aujourd’hui.';
/** Valeur d'un point dont l'auteur ne lisait pas tout ce qui y entre (relecture R1 de la tranche l3-1). */
export const INDICATOR_AUTHOR_PARTIAL = 'À compléter : l’auteur de ce point ne lisait pas tout le projet.';

const percent = (r: number) => `${Math.round(r * 100)} %`;
const quantity = (n: number, unit: string) => `${formatAmount(n)} ${unit}`;

export interface CommitteeIndicatorsInput {
  /** Date d'arrêté, `AAAA-MM-JJ` : le jour (écran) ou le jour du point (photographie). */
  asOf: string;
  /** Éléments terminés par type (règle de l'encart, `typeProgress`), sur les éléments que le lecteur lit. */
  progress: readonly TypeProgress[];
  /**
   * Mesures de la charge (`computeProgressMeasures` du jour, ou figées au point) ; `undefined` : non conservées (point plus ancien) ;
   * `null` : non communiquées au lecteur (il ne lit pas chaque élément).
   */
  measures: ReportFrozenMeasures | null | undefined;
  /** Le lecteur ne lit pas chaque élément du projet : les sources le disent. */
  readerPartial: boolean;
  /** L'auteur d'un point ne voyait pas tout ce qui entre dans l'avancement (R1) : valeurs « à compléter ». */
  authorPartial?: boolean | undefined;
}

/**
 * Indicateurs de comité (mandat D-288, lot 3, point 7 ; L3.7-b) — seule mise en indicateurs des mesures de l'encart « Avancement »
 * (`computeProgressMeasures`, tranche l3-3) : pour chacune, valeur, unité, date d'arrêté, règle, exclusions et sources **lisibles
 * par le lecteur**. Aucun calcul nouveau : les valeurs viennent des mesures ; une valeur absente dit pourquoi (`missing`), jamais 0.
 */
export function committeeIndicators(p: CommitteeIndicatorsInput): CommitteeIndicators {
  const { asOf } = p;
  const whose = p.readerPartial ? 'que votre compte lit' : 'du projet';
  const unknown = p.authorPartial ? INDICATOR_AUTHOR_PARTIAL : null;
  const indicators: CommitteeIndicator[] = p.progress.map((t) => {
    const base = t.total - t.cancelled;
    return {
      key: `termines:${t.typeKey}`,
      label: `${t.label} : éléments terminés`,
      value: unknown || t.ratio === null ? null : percent(t.ratio),
      detail: unknown ? null : `${t.done} sur ${base}`,
      unit: '% des éléments (en nombre)',
      asOf,
      rule: 'éléments terminés sur éléments du type, annulés exclus',
      exclusions: t.cancelled > 0 ? [plural(t.cancelled, 'élément annulé', 'éléments annulés')] : [],
      sources: [`éléments « ${t.label} » ${whose} (${t.total})`],
      missing: unknown ?? (t.ratio === null ? 'Tous les éléments de ce type sont annulés : rien à compter.' : null),
    };
  });
  const notes: string[] = [];
  const m = p.measures;
  if (m === undefined) notes.push(INDICATOR_MEASURES_NOT_KEPT);
  else if (m === null) notes.push(INDICATOR_MEASURES_WITHHELD);
  else if (m.unit === null) {
    if (m.loadShare.status === 'na') notes.push(m.loadShare.reason);
  } else {
    const unit = m.unit;
    const loadWhat = m.scope === 'actions' ? 'actions terminées' : 'éléments terminés';
    indicators.push(
      {
        key: 'part-charge',
        label: `Part de la charge prévue portée par les ${loadWhat}`,
        value: unknown ? null : m.loadShare.status === 'ok' ? percent(m.loadShare.ratio) : null,
        detail: unknown || m.loadShare.status !== 'ok' ? null : `${quantity(m.loadShare.doneLoad, unit)} sur ${quantity(m.loadShare.plannedLoad, unit)} prévus`,
        unit: `% de la charge prévue (${unit})`,
        asOf,
        rule: 'charge prévue des éléments terminés sur charge prévue des éléments suivis (un parent dont des sous-éléments sont chargés compte pour eux)',
        exclusions: [...(m.unloaded > 0 ? [plural(m.unloaded, 'élément sans charge prévue', 'éléments sans charge prévue')] : []), 'éléments annulés ou supprimés'],
        sources: [`charge prévue des éléments ${whose}`],
        missing: unknown ?? (m.loadShare.status === 'na' ? m.loadShare.reason : null),
      },
      {
        key: 'charge-realisee',
        label: 'Charge réalisée (temps saisis)',
        value: unknown ? null : m.actual.status === 'ok' ? (m.actual.noTimes ? 'Aucun temps saisi' : quantity(m.actual.value, unit)) : null,
        detail: null,
        unit,
        asOf,
        rule: `somme des temps saisis en « ${unit} » (rubrique « Temps »)`,
        exclusions: ['temps saisis dans une autre unité (dits sous les indicateurs)'],
        sources: [`temps saisis sur les éléments ${whose} (rubrique « Temps »)`],
        missing: unknown ?? (m.actual.status === 'na' ? m.actual.reason : null),
      },
      {
        key: 'reste',
        label: 'Reste à faire',
        value: unknown ? null : m.remaining.status === 'ok' ? quantity(m.remaining.value, unit) : null,
        detail: null,
        unit,
        asOf,
        rule: 'somme des restes connus : prévu moins temps saisis, ou dernière réestimation (rubrique « Temps »)',
        exclusions: m.remaining.status === 'ok' && m.remaining.unknown > 0 ? [unknownRemainingText(m.remaining.unknown)] : [],
        sources: [`prévus, temps saisis et réestimations des éléments ${whose} (rubrique « Temps »)`],
        missing: unknown ?? (m.remaining.status === 'na' ? m.remaining.reason : null),
      },
    );
    if (!unknown) notes.push(...m.notes);
  }
  return { asOf, indicators, notes };
}

/** Ligne d'un indicateur pour un texte (Word, PDF) : valeur, unité, date d'arrêté, règle, exclusions, sources. */
export function committeeIndicatorLine(i: CommitteeIndicator): string {
  const value = i.value === null ? `non disponible — ${i.missing ?? TO_COMPLETE}` : i.detail ? `${i.value} (${i.detail})` : i.value;
  const exclusions = i.exclusions.length > 0 ? i.exclusions.join(', ') : 'aucune';
  return `${i.label} : ${value} · unité : ${i.unit} · arrêté au ${formatDateFr(i.asOf)} · règle : ${i.rule} · exclusions : ${exclusions} · sources : ${i.sources.join(', ')}`;
}

/** Titre de la photographie d'un point (S31) : distincte du pilotage du jour. */
export const photographTitle = (asOf: string) => `Photographie du ${formatDateFr(asOf)}`;

/**
 * Indicateurs de comité d'un point, tirés de ses valeurs figées réduites au lecteur (tranche l3-4) : nombre recompté sur le cliché
 * réduit (`frozenCockpit`), mesures de la charge gardées au jour du point ; date d'arrêté = jour du point. `null` : historique incomplet.
 */
export function pointIndicators(f: ReportFrozen | null, snapshot: readonly ReportSnapshotItem[], readerPartial: boolean): CommitteeIndicators | null {
  if (!f) return null;
  return committeeIndicators({ asOf: f.asOf, progress: frozenCockpit(f, snapshot).progress, measures: f.measures, readerPartial, authorPartial: f.incompleteParts.includes('progress') });
}

/**
 * Parties du diaporama d'un **point** (tranche l3-4 ; remplace l'adaptation après coup `pointDeckSlides`) : colonne « Responsable »
 * avec les noms figés des retards (tranche l3-5) ; point plus ancien sans ces noms : pas de colonne ; retards inconnus (point sans valeurs figées, ou auteur qui ne les voyait pas entiers) :
 * `null` ; décisions attendues **figées** du point reliées à leurs objets (L2bis-B9), seulement si l'auteur les voyait entières
 * (sinon la liste « à compléter » du texte).
 */
export function pointDeckInput(
  f: ReportFrozen | null,
  snapshot: readonly ReportSnapshotItem[],
  indicators: CommitteeIndicators | null,
  /** Tranche l3-4b : annexe du point réduite au lecteur (pièces ajoutées après le point) ; absente : aucune. */
  annex?: ReportAnnex | null,
): Pick<ReportDeckInput, 'overdue' | 'assigneeColumn' | 'decisions' | 'pointValues' | 'indicators' | 'pieces' | 'piecesRemoved' | 'addedPieces' | 'addedPiecesRemoved'> {
  const c = f ? frozenCockpit(f, snapshot) : null;
  const known = (part: ReportFrozenPart) => !!f && !f.incompleteParts.includes(part);
  return {
    overdue: c && known('overdue') ? c.overdue : null,
    // Tranche l3-5 : colonne « Responsable » revenue (noms figés au jour du point) ; point plus ancien : sans elle, comme avant.
    assigneeColumn: !!f && keepsOverdueAssignees(f),
    decisions: c && known('pendingDecisions') ? c.pendingDecisions : undefined,
    pointValues: true,
    indicators,
    pieces: f?.pieces,
    piecesRemoved: f?.piecesRemoved,
    addedPieces: annex?.addedPieces,
    addedPiecesRemoved: annex?.addedPiecesRemoved,
  };
}

/**
 * Parties ajoutées au texte des fichiers Word et PDF d'un point (tranche l3-4) : indicateurs de comité (photographie du jour du
 * point) et pièces du point, avec le nombre de pièces supprimées depuis (relecture R3). Rien pour un point sans indicateurs ni
 * pièces (historique incomplet : la mention suffit).
 */
export function pointAnnexBlocks(
  indicators: CommitteeIndicators | null,
  frozen: Pick<ReportFrozen, 'pieces' | 'piecesRemoved'> | null,
  /** Tranche l3-4b : annexe du point réduite au lecteur ; ses pièces ajoutées forment une partie distinte, après les pièces du point. */
  annex?: Pick<ReportAnnex, 'addedPieces' | 'addedPiecesRemoved'> | null,
): Block[] {
  const out: Block[] = [];
  if (indicators && (indicators.indicators.length > 0 || indicators.notes.length > 0)) {
    out.push({ type: 'heading', text: `Indicateurs du comité — ${photographTitle(indicators.asOf).toLowerCase()}` });
    if (indicators.indicators.length > 0) out.push({ type: 'bullets', items: indicators.indicators.map(committeeIndicatorLine) });
    if (indicators.notes.length > 0) out.push({ type: 'paragraph', lines: [...indicators.notes] });
  }
  const pieces = pieceLines(frozen?.pieces, frozen?.piecesRemoved);
  if (pieces.length > 0) {
    out.push({ type: 'heading', text: 'Pièces du point' });
    out.push({ type: 'bullets', items: pieces });
  }
  const added = pieceLines(annex?.addedPieces, annex?.addedPiecesRemoved);
  if (added.length > 0) {
    out.push({ type: 'heading', text: ADDED_PIECES_TITLE });
    out.push({ type: 'bullets', items: added });
  }
  return out;
}
