/**
 * Tableau de bord d’un projet → document imprimable (UC-15), pour le PDF comme pour le classeur. Fonctions pures.
 * Mêmes encarts, même ordre et mêmes règles de calcul que l’écran ; listes entières, sauf les dernières modifications (8).
 * Un encart sans lecture prévue est nommé dans « Encarts non repris ».
 */
import { riskLevelText } from '../risks/register';
import type { DocumentSummary } from '../contracts/api/documents';
import type { DashboardExportSection } from '../contracts/api/documents-exports';
import type { BudgetSummary } from '../contracts/api/finance';
import { meetingHoursLabel } from '../contracts/api/meetings';
import { stationZone } from '../meetings/order';
import type { ProjectChart, ProjectChartsRun } from '../contracts/api/portfolio-reports';
import { bookingFor, spanText, thingText } from '../bookings/words';
import type { Booking } from '../contracts/api/bookings';
import type { ProcurementSummary } from '../contracts/api/procurement';
import type { RiskRegister } from '../contracts/api/risks';
import type { HistoryEvent, Item, Link, Proposal } from '../contracts/entities';
import type { DashboardBuiltinCard, DashboardCardDef, MethodDefinition, StateCategory } from '../contracts/method';
import type { CommitteeIndicators } from '../contracts/api/reports';
import { MEASURE_DISTINCT_TEXT, viewCardEntries, type Cockpit, type CockpitEntry, shownNextAction } from '../domain/cockpit';
import { BUILTIN_CARD_LABELS, dashboardCardLabel, MODULE_DASHBOARD_CARDS, projectDefaultDashboard } from '../domain/dashboard';
import { formatDateFr } from '../domain/dates';
import { joinReasons } from '../domain/text';
import type { ViewScope } from '../domain/view-start';
import type { BoardMarks } from '../domain/work-due';
import { journalEventText } from '../journal/action-labels';
import { PROPOSAL_SOURCE_LABELS } from '../journal/proposal-sources';
import { documentReviewCell } from './columns';
import { applyOverlay, composedCardIds, ownChartId } from '../ui/dashboard';
import type { DashboardOverlay } from '../ui/layout';
import { formatMoney } from '../finance/format';
import { budgetAlertLabel, paidOverrunAlertLabel } from '../finance/budget-export';
import { procurementCockpitFigures, toPayText } from '../procurement/screen';
import { complianceFigures, complianceOverview } from '../compliance/compute';
import { resolveComplianceConfig } from '../compliance/config';
import { followupsFigures, followupsOverview } from '../followups/compute';
import { resolveFollowupsConfig } from '../followups/config';
import { siteDays, sitelogFigures, sitelogTotals } from '../sitelog/compute';
import { resolveSitelogConfig } from '../sitelog/config';
import { visitsFigures, visitsOverview } from '../visits/compute';
import { resolveVisitsConfig } from '../visits/config';
import { guestFigures, guestsOverview } from '../guests/guests';
import { resolveGuestsConfig } from '../guests/config';
import { trainingFigures, trainingOverview } from '../training/compute';
import { resolveTrainingConfig } from '../training/config';
import { incomeFigures, incomeOverview } from '../income/compute';
import { resolveIncomeConfig } from '../income/config';
import { weatherCardText, type WeatherCardSource } from '../reports/weather';
import { EDITIONS_UNREAD_TEXT, editionsExcludedText } from '../reports/edition-progress';
import { committeeIndicatorCells, DECK_INDICATOR_COLUMNS, showsLoadIndicators } from '../reports/deck';
import { budgetCockpitChartModel, checkChartModel } from './chart-svg';
import type { PrintDocument, PrintFigure, PrintTable } from './print-html';
import { NO_VALUE, numbersTable, widgetTables } from './report-print';

/** Encart affiché dont la lecture n'a pas été demandée (`sections`). */
export const NOT_ASKED = 'Non demandé pour ce fichier.';

export { NO_VALUE };

/** Encart du plan de l'export, dans l'ordre de la disposition. */
export type DashboardPlanCard =
  | { id: string; kind: 'builtin'; key: DashboardBuiltinCard; label: string }
  | { id: string; kind: 'module'; key: string; label: string }
  | { id: string; kind: 'chart'; chart: ProjectChart; label: string }
  | { id: string; kind: 'view'; label: string; typeKeys: string[]; categories?: StateCategory[]; scope?: ViewScope };

export interface DashboardExportPlan {
  /** Encarts repris, dans l'ordre affiché. */
  cards: DashboardPlanCard[];
  /** Encarts affichés que le fichier ne reprend pas (nommés à l'écran et dans le fichier). */
  omitted: { label: string; reason: string }[];
  /** Lectures facultatives utiles aux encarts affichés (l'écran les demande toutes). */
  sections: DashboardExportSection[];
}

/** Encarts de modules repris dans le fichier et leurs lectures (les autres encarts de modules affichés sont nommés dans `omitted`). */
const EXPORTED_MODULE_CARDS: Readonly<Record<string, readonly DashboardExportSection[]>> = { reports: ['weather'], risks: ['risks'], finance: ['budget', 'budgetChart'], procurement: ['procurement'], documents: ['documents'], compliance: [], training: [], guests: [], income: [], visits: [], sitelog: [], followups: [], bookings: ['bookings'] };
/** Lecture facultative d'un encart fixe. */
const BUILTIN_SECTIONS: Partial<Record<DashboardBuiltinCard, DashboardExportSection>> = { 'prochain-jalon': 'milestone', propositions: 'proposals', activite: 'activity' };
/** Raison écrite pour un encart affiché non repris. */
export const NOT_EXPORTED = 'Cet encart n’est pas repris dans le fichier.';
/** Libellé neutre d'un encart de module inconnu : jamais sa clé technique (MC73-UB-8, comme l'écran). */
const UNKNOWN_MODULE_LABEL = 'Encart d’un module';

/**
 * Plan de l'export du tableau de bord (BAO-16, relance D-264) : **seule règle**, appelée par le serveur
 * (`documents.exportDashboard`) et par l'écran (boîte « Exporter… »). Identifiants de la composition de la méthode
 * (`composedCardIds`) ou de la composition par défaut du projet (`projectDefaultDashboard`), surcouche appliquée par
 * `applyOverlay` (encart masqué absent ; encart retiré par la méthode ignoré ; encart nouveau à sa place). Un encart de
 * module que le projet n'a pas (l'écran ne l'affiche pas) et une liste de vue inconnue de la méthode sont écartés sans le
 * dire, comme à l'écran.
 */
export function dashboardExportPlan(input: { def: MethodDefinition; moduleData: Readonly<Record<string, boolean>>; overlay: DashboardOverlay | null; methodVersion: string }): DashboardExportPlan {
  const { def } = input;
  const defaults = projectDefaultDashboard(def, input.moduleData);
  const source = def.dashboard?.cards ?? defaults;
  const sourceIds = composedCardIds(source);
  const byId = new Map<string, DashboardCardDef>([...sourceIds.map((id, i) => [id, source[i]!] as const), ...(input.overlay?.charts ?? []).map((chart) => [ownChartId(chart.id), { kind: 'chart', chart }] as const)]);
  const available = new Set(defaults.filter((c) => c.kind === 'module').map((c) => (c.kind === 'module' ? c.key : '')));
  const cards: DashboardPlanCard[] = [];
  const omitted: DashboardExportPlan['omitted'] = [];
  const sections = new Set<DashboardExportSection>();
  for (const id of applyOverlay(sourceIds, input.overlay, input.methodVersion).shown) {
    const card = byId.get(id)!;
    if (card.kind === 'builtin') {
      cards.push({ id, kind: 'builtin', key: card.key, label: BUILTIN_CARD_LABELS[card.key] });
      const s = BUILTIN_SECTIONS[card.key];
      if (s && (s !== 'milestone' || def.phases.length > 0)) sections.add(s);
    } else if (card.kind === 'module') {
      const known = MODULE_DASHBOARD_CARDS.find((m) => m.key === card.key);
      if (known && !available.has(card.key)) continue;
      const label = known?.label ?? UNKNOWN_MODULE_LABEL;
      const s = EXPORTED_MODULE_CARDS[card.key];
      if (!s) {
        omitted.push({ label, reason: NOT_EXPORTED });
        continue;
      }
      cards.push({ id, kind: 'module', key: card.key, label });
      for (const x of s) sections.add(x);
    } else if (card.kind === 'chart') {
      cards.push({ id, kind: 'chart', chart: card.chart, label: dashboardCardLabel(def, card) });
    } else {
      const view = def.views.find((v) => v.key === card.view);
      if (!view) continue;
      cards.push({ id, kind: 'view', label: card.label ?? view.label, typeKeys: [...view.typeKeys], ...(view.showWhen || view.showPeriod ? { scope: { showWhen: view.showWhen, showPeriod: view.showPeriod } } : {}), ...(card.categories ? { categories: [...card.categories] } : {}) });
    }
  }
  return { cards, omitted, sections: [...sections] };
}

/** Jalon de l'étape courante (`phases.overview`), réduit à ce qui est imprimé. */
export interface DashboardPhaseMilestone {
  /** Étape courante ; null : toutes les étapes sont passées. */
  current: string | null;
  currentLabel: string;
  milestoneLabel: string | null;
  plannedEnd: string | null;
  checksOk: number;
  checksTotal: number;
}

export interface DashboardPrintInput {
  projectName: string;
  projectCode: string | null;
  /** Date de situation, AAAA-MM-JJ. */
  today: string;
  /** Projet actif : une date de jalon dépassée n'est signalée que pour un projet actif (règle de l'écran). */
  projectActive: boolean;
  /** Définition de la méthode du projet (listes de vues). */
  def: MethodDefinition;
  cockpit: Cockpit;
  /** Éléments du projet (listes de vues, objet des dernières modifications). */
  items: Item[];
  /** Liens d'une réserve vers l'action qui la lève : sa personne et son échéance peuvent en venir (D-791). */
  links?: Link[];
  /** Repères du tableau sur les cartes sans statuts, comme à l'écran (`viewCardEntries`) ; absents : toutes les cartes sont listées. */
  marks?: BoardMarks;
  /** Encarts du plan (`dashboardExportPlan`), dans l'ordre. */
  cards: DashboardPlanCard[];
  /** Encarts affichés non repris (`dashboardExportPlan`). */
  omitted: DashboardExportPlan['omitted'];
  /** Jalon de l'étape courante ; absent : non lu (méthode sans étapes, ou encart non demandé). */
  phase?: DashboardPhaseMilestone;
  /** Budget lu (`finance.budget`) ; absent : non demandé. */
  budget?: BudgetSummary;
  /** Registre des risques ouverts (`risks.register`) ; absent : non demandé. */
  risks?: RiskRegister;
  /** Propositions en attente (`proposals.list`) ; absentes : non lues. */
  proposals?: Proposal[];
  /** Dernières modifications (`history.list`, 8 au plus) ; absentes : non lues. */
  activity?: HistoryEvent[];
  /** Documents du projet (`documents.list`, non archivés) ; absents : non lus. */
  documents?: DocumentSummary[];
  /** Dernier point d'avancement (`report.latest`) ; `null` : aucun point ; absent : non lu. */
  weather?: WeatherCardSource | null;
  /** Marchés et achats (`procurement.summary`) ; absents : non lus. */
  procurement?: ProcurementSummary;
  /** Réservations à venir du projet (`bookings.list`) ; absentes : non lues. */
  bookings?: readonly Booking[];
  /** Graphiques du plan, calculés (`portfolio.projectCharts`), dans l'ordre des encarts `chart` ; absents : non lus. */
  charts?: Pick<ProjectChartsRun, 'widgets' | 'currency'>;
  /** Graphique du budget demandé (section `budgetChart`, étape E5) ; dessiné seulement si `budget` a été lu. */
  budgetChart?: boolean;
  /**
   * Tranche l3-4b : quatre mesures de l'avancement en indicateurs de comité, arrêtées à la date de situation (`committeeIndicators`) ;
   * absent : non lues (encart « Avancement » masqué, ou méthode qui ne suit pas la charge).
   */
  indicators?: CommitteeIndicators;
  /**
   * Mandat D-288, tranche v4-suites (E, passage l3-5 P1) : éditions diffusées des points retirées de l'avancement (nombre), ou
   * `'unread'` si leur lecture (`report.list`) a échoué ; absent ou 0 : rien n'est dit. Même phrase que l'écran, sous le tableau.
   */
  editionsExcluded?: number | 'unread';
  footer: string;
}

const or = (v: string | null | undefined) => (v === null || v === undefined || v === '' ? NO_VALUE : v);
const date = (v: string | null) => (v ? formatDateFr(v) : NO_VALUE);
const ENTRY_COLUMNS = (dateLabel: string) => ['Réf.', 'Titre', 'Type', 'État', 'Responsable', dateLabel];
const entryRow = (e: CockpitEntry) => [e.ref, e.title, e.typeLabel, or(e.stateLabel), or(e.assignee), `${date(e.date)}${e.hours ? `, ${meetingHoursLabel(e.hours, stationZone())}` : ''}`];
const entries = (heading: string, list: CockpitEntry[], dateLabel: string): PrintTable => ({ heading, columns: ENTRY_COLUMNS(dateLabel), rows: list.map(entryRow) });
const counted = (label: string, n: number) => `${label} (${n})`;
/** Tableau d'une seule phrase (encart sans objet pour la méthode, ou sans valeur). */
const note = (heading: string, text: string): PrintTable => ({ heading, columns: ['Situation'], rows: [[text]] });

function milestoneTable(input: DashboardPrintInput): PrintTable {
  const { phase, cockpit } = input;
  if (phase) {
    if (!phase.current) return note('Prochain jalon', 'Toutes les étapes sont passées : le projet peut être clôturé.');
    const late = !!phase.plannedEnd && phase.plannedEnd < input.today && input.projectActive;
    return {
      heading: 'Prochain jalon',
      columns: ['Jalon', 'Étape', 'Date prévue', 'Prérequis remplis', 'Situation'],
      rows: [[or(phase.milestoneLabel), phase.currentLabel, phase.plannedEnd ? formatDateFr(phase.plannedEnd) : 'Non planifiée', `${phase.checksOk} sur ${phase.checksTotal}`, late ? 'Date dépassée' : NO_VALUE]],
    };
  }
  if (cockpit.noMilestoneType) return note('Prochain jalon', 'La méthode du projet ne définit pas de jalons.');
  return entries('Prochain jalon', cockpit.nextMilestone ? [cockpit.nextMilestone] : [], 'Date');
}

/** De l’argent payé sur une fiche annulée n’est pas un seuil atteint (D-1456). */
const alertLabel = (a: BudgetSummary['alerts'][number]): string =>
  a.kind === 'paid_line_cancelled' || a.kind === 'paid_cancelled' ? budgetAlertLabel(a) : (paidOverrunAlertLabel(a.kind) ?? (a.level === 'danger' ? 'Dépassement' : 'Seuil d’alerte'));

function budgetTables(b: BudgetSummary): PrintTable[] {
  if (!b.configured) return [note('Budget', b.explanations[0]?.text ?? 'Le budget n’est pas configuré pour ce projet.')];
  const amount = (v: number) => `${formatMoney(v)} ${b.currency}`;
  const rows = b.measures.filter((m) => m.available).map((m) => [m.label, amount(b.totals[m.key])]);
  if (b.envelope && b.envelope.value !== null) rows.push([b.envelope.label, amount(b.envelope.value)]);
  const alerts = [...b.alerts].sort((x, y) => (x.level === y.level ? 0 : x.level === 'danger' ? -1 : 1));
  return [
    { heading: 'Budget', columns: ['Mesure', 'Montant'], rows },
    { heading: counted('Alertes du budget', alerts.length), columns: ['Niveau', 'Message'], rows: alerts.map((a) => [alertLabel(a), a.message]) },
  ];
}

/** Titre du tableau des risques : celui de l'encart de l'écran et de la boîte (`MODULE_DASHBOARD_CARDS`). */
const RISKS_HEADING = 'Risques principaux';

function risksTable(r: RiskRegister): PrintTable {
  if (!r.configured) return note(RISKS_HEADING, r.explanations[0] ?? 'Les risques ne sont pas configurés pour ce projet.');
  // D-570 : comme l'encart de l'écran, sans les opportunités.
  const threats = r.rows.filter((row) => !row.opportunity);
  return {
    heading: counted(RISKS_HEADING, threats.length),
    columns: ['Réf.', 'Titre', 'Niveau', r.scoreLabel, r.ownerLabel ?? 'Responsable', 'État'],
    rows: threats.map((row) => [row.ref, row.title, riskLevelText(row), row.score === null ? NO_VALUE : String(row.score), or(row.owner), or(row.stateLabel)]),
  };
}

/** Nombre de dernières modifications écrites (comme l'écran, `CockpitView.tsx` : `limit: 8`). */
export const DASHBOARD_ACTIVITY_LIMIT = 8;
const PROPOSAL_KIND_PREFIX: Record<string, string> = { update: 'Modification de ', transition: 'Changement de statut de ' };
/** Date et heure d'un horodatage, à l'heure du poste (comme l'écran). */
const dateTime = (iso: string) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });

function warningsTable(c: Cockpit): PrintTable {
  return {
    heading: counted('À vérifier', c.warnings.length),
    columns: [...ENTRY_COLUMNS('Échéance'), 'Contrôles'],
    rows: c.warnings.map((w) => [...entryRow(w), joinReasons(w.messages)]),
  };
}

function proposalsTable(list: Proposal[] | undefined): PrintTable {
  if (!list) return note('Propositions à valider', NOT_ASKED);
  return {
    heading: counted('Propositions à valider', list.length),
    columns: ['Proposition', 'Origine', 'Proposé par', 'Le'],
    // Origine : table unique du noyau, comme l'écran (une origine inconnue est écrite telle quelle).
    rows: list.map((p) => [`${PROPOSAL_KIND_PREFIX[p.kind] ?? ''}${p.payload.title}`, PROPOSAL_SOURCE_LABELS[p.sourceKind] ?? p.sourceKind, or(p.createdBy), dateTime(p.createdAt)]),
  };
}

/**
 * « Dernières modifications » : date, auteur, action en clair (`journalEventText`) et objet.
 * La phrase détaillée de l’écran (`describeProjectEvent`) n’est pas reprise.
 */
function activityTable(list: HistoryEvent[] | undefined, items: Item[]): PrintTable {
  if (!list) return note('Dernières modifications', NOT_ASKED);
  const byId = new Map(items.map((i) => [i.id, i]));
  const subject = (ev: HistoryEvent): string => {
    if (ev.entityKind === 'project') return 'Projet';
    const it = byId.get(ev.entityId);
    if (it) return `${it.ref} « ${it.title} »`;
    const d = (ev.data ?? {}) as { ref?: unknown; title?: unknown };
    const ref = typeof d.ref === 'string' ? d.ref : null;
    const title = typeof d.title === 'string' ? d.title : null;
    return ref ? `${ref}${title ? ` « ${title} »` : ''}` : NO_VALUE;
  };
  return {
    heading: 'Dernières modifications',
    columns: ['Date', 'Auteur', 'Action', 'Objet'],
    rows: list.slice(0, DASHBOARD_ACTIVITY_LIMIT).map((ev) => [dateTime(ev.at), or(ev.actorName), journalEventText(ev), subject(ev)]),
  };
}

/** Colonne des remarques sous les indicateurs (tranche l3-4b). */
export const DASHBOARD_REMARKS_COLUMN = 'Remarques';

/**
 * Tranche l3-4b : indicateurs de comité sous le tableau « Avancement » — tableau sans titre (une ligne par indicateur : valeur, unité,
 * date d'arrêté, règle et exclusions, sources), puis les remarques. Rien sans mesure de la charge (`showsLoadIndicators`).
 */
function indicatorTables(set: CommitteeIndicators | undefined): PrintTable[] {
  if (!showsLoadIndicators(set)) return [];
  return [
    { columns: [...DECK_INDICATOR_COLUMNS], rows: set.indicators.map(committeeIndicatorCells) },
    { columns: [DASHBOARD_REMARKS_COLUMN], rows: [...set.notes, MEASURE_DISTINCT_TEXT].map((n) => [n]) },
  ];
}

/** Tranche v4-suites (E) : sous « Avancement », la phrase de l'écran sur les éditions diffusées (`editionsExcludedText`, ou lecture en échec). */
function editionsTables(excluded: DashboardPrintInput['editionsExcluded']): PrintTable[] {
  if (excluded === 'unread') return [{ columns: [DASHBOARD_REMARKS_COLUMN], rows: [[EDITIONS_UNREAD_TEXT]] }];
  return excluded ? [{ columns: [DASHBOARD_REMARKS_COLUMN], rows: [[editionsExcludedText(excluded)]] }] : [];
}

function builtinTables(key: DashboardBuiltinCard, input: DashboardPrintInput): PrintTable[] {
  const c = input.cockpit;
  switch (key) {
    case 'avancement':
      return [
        {
          heading: 'Avancement',
          columns: ['Type', 'Terminés', 'Ouverts', 'Annulés', 'Suivis (hors annulés)', 'Part terminée'],
          rows: c.progress.map((p) => [p.label, String(p.done), String(p.open), String(p.cancelled), String(p.total - p.cancelled), p.ratio === null ? 'Sans objet' : `${Math.round(p.ratio * 100)} %`]),
        },
        ...editionsTables(input.editionsExcluded),
        ...indicatorTables(input.indicators),
      ];
    case 'prochaine-action':
    {
      // ERG-11 (audit du 21/12) : même règle qu'à l'écran — pas de répétition de « En retard » quand cet encart est repris.
      const next = shownNextAction(c, input.cards.some((x) => x.kind === 'builtin' && x.key === 'retards'));
      return [entries('Prochaine action', next ? [next] : [], 'Échéance')];
    }
    case 'prochaine-reunion':
      return [c.noMeetingType ? note('Prochaine réunion', 'La méthode du projet ne prévoit pas de réunions.') : entries('Prochaine réunion', c.nextMeeting ? [c.nextMeeting] : [], 'Date')];
    case 'prochain-jalon': {
      // Règle de l'écran : un jalon dont la date est passée est dit pour un projet actif, avant le prochain.
      const late = input.projectActive ? c.lateMilestones : [];
      return [...(late.length > 0 ? [entries(counted('Jalons dépassés', late.length), late, 'Date')] : []), milestoneTable(input)];
    }
    case 'retards':
      return [entries(counted('En retard', c.overdue.length), c.overdue, 'Échéance')];
    case 'a-venir':
      return [entries(counted('À venir', c.upcoming.length), c.upcoming, 'Échéance')];
    case 'blocages':
      return [entries(counted('Blocages', c.blocked.length), c.blocked, 'Échéance')];
    case 'decisions':
      return [entries(counted('Décisions à prendre', c.pendingDecisions.length), c.pendingDecisions, 'Date')];
    case 'alertes':
      return [warningsTable(c)];
    case 'propositions':
      return [proposalsTable(input.proposals)];
    case 'activite':
      return [activityTable(input.activity, input.items)];
  }
}

/**
 * « Documents à examiner » (étape E2) : documents signalés par la règle unique du noyau (`documentReviewCell`, qui applique
 * `documentReviewSignal`, comme l'encart de l'écran et la colonne « À examiner ») ; liste entière (l'écran en montre 5).
 */
function documentsTable(list: DocumentSummary[] | undefined): PrintTable {
  if (!list) return note('Documents à examiner', NOT_ASKED);
  const rows = list.flatMap((d) => {
    const cell = documentReviewCell(d);
    return cell ? [[d.item.ref, d.item.title, d.typeLabel, or(d.stateLabel), d.currentVersion === null ? NO_VALUE : String(d.currentVersion), or(cell.detail)]] : [];
  });
  return { heading: counted('Documents à examiner', rows.length), columns: ['Réf.', 'Titre', 'Type', 'État', 'Version', 'À examiner'], rows };
}

/** « Météo du projet » : les lignes de l’encart (`weatherCardText`) ; `null` : aucun point ; `undefined` : lecture non demandée. */
function weatherTable(src: WeatherCardSource | null | undefined): PrintTable {
  if (src === undefined) return note('Météo du projet', NOT_ASKED);
  return { heading: 'Météo du projet', columns: ['Situation'], rows: weatherCardText(src).lines.map((l) => [l]) };
}

/** « Matériel et salles » : toutes les réservations à venir du projet. */
function bookingsTable(list: readonly Booking[] | undefined): PrintTable {
  const heading = 'Matériel et salles';
  if (!list) return note(heading, NOT_ASKED);
  if (list.length === 0) return note(heading, 'Aucune réservation à venir.');
  return { heading, columns: ['Salle ou matériel', 'Quand', 'Pour', 'Conflit'], rows: list.map((b) => [thingText(b.thingName, b.quantity), spanText(b), bookingFor(b), b.clash ? 'Oui' : '']) };
}

/** « Marchés et achats » : chiffres et alertes par la règle de l’encart (`procurementCockpitFigures`), toutes les alertes. */
function procurementTables(s: ProcurementSummary | undefined): PrintTable[] {
  const heading = 'Marchés et achats';
  if (!s) return [note(heading, NOT_ASKED)];
  if (!s.configured) return [note(heading, s.explanations[0]?.text ?? NO_VALUE)];
  const f = procurementCockpitFigures(s);
  const amount = (v: number) => `${formatMoney(v)} ${f.currency}`;
  const alerts = 'Alertes des marchés et achats';
  return [
    {
      heading,
      columns: ['Mesure', 'Valeur'],
      rows: [
        ['Marchés ouverts', String(f.openContracts)],
        ['Consommé (marchés ouverts)', amount(f.consumed)],
        ['Facturé (marchés ouverts)', amount(f.invoiced)],
        ...(f.toPay ? [['Factures à payer', toPayText(f.toPay, f.currency)]] : []),
        ...(f.toReceive !== null ? [['Commandes à recevoir', String(f.toReceive)]] : []),
      ],
    },
    f.alertCount === 0
      ? note(alerts, 'Aucune alerte sur les marchés et achats.')
      : // n2 : mots neutres (« Dépassement », « Seuil d'alerte » sont ceux du budget, faux pour un préavis ou une facture sans commande).
        { heading: counted(alerts, f.alertCount), columns: ['Niveau', 'Message'], rows: f.alerts.map((a) => [a.level === 'danger' ? 'Alerte forte' : 'Alerte', a.message]) },
  ];
}

/** Encarts des rubriques facultatives (exigences, formations, argent à recevoir, réserves, suites) : leurs chiffres, calculés sur les éléments du projet. */
function figuresTable(heading: string, figures: readonly { label: string; value: string | number }[]): PrintTable {
  return figures.length > 0 ? { heading, columns: ['Mesure', 'Valeur'], rows: figures.map((f) => [f.label, String(f.value)]) } : note(heading, 'Réglage de la méthode à corriger dans le Studio.');
}

function moduleTables(key: string, input: DashboardPrintInput): PrintTable[] {
  if (key === 'compliance') {
    const { config } = resolveComplianceConfig(input.def);
    return [figuresTable('Exigences et preuves', config ? complianceFigures(complianceOverview(input.def, config, input.items, input.today)) : [])];
  }
  if (key === 'training') {
    const { config } = resolveTrainingConfig(input.def);
    return [figuresTable('Formations', config ? trainingFigures(trainingOverview(input.def, config, input.items, input.today)) : [])];
  }
  if (key === 'guests') {
    const { config } = resolveGuestsConfig(input.def);
    return config && !config.guests ? [] : [figuresTable('Invités', config?.guests ? guestFigures(guestsOverview(input.def, config.guests, input.items)) : [])];
  }
  if (key === 'income') {
    const { config } = resolveIncomeConfig(input.def);
    return [figuresTable('Argent à recevoir', config ? incomeFigures(incomeOverview(input.def, config, input.items, input.today)) : [])];
  }
  if (key === 'visits') {
    const { config } = resolveVisitsConfig(input.def);
    return [figuresTable('Réserves et visites', config ? visitsFigures(visitsOverview(input.def, config, input.items, input.today, input.links)) : [])];
  }
  if (key === 'sitelog') {
    const { config } = resolveSitelogConfig(input.def);
    return [figuresTable('Journal de chantier', config ? sitelogFigures(sitelogTotals(siteDays(input.def, config, input.items)), config) : [])];
  }
  if (key === 'followups') {
    const { config } = resolveFollowupsConfig(input.def);
    return [figuresTable('Suites du projet', config ? followupsFigures(followupsOverview(input.def, config, input.items, input.today)) : [])];
  }
  if (key === 'reports') return [weatherTable(input.weather)];
  if (key === 'procurement') return procurementTables(input.procurement);
  if (key === 'bookings') return [bookingsTable(input.bookings)];
  if (key === 'documents') return [documentsTable(input.documents)];
  if (key === 'finance') return input.budget ? [...budgetTables(input.budget), ...budgetChartRefused(input)] : [note('Budget', NOT_ASKED)];
  if (key === 'risks') return input.risks ? [risksTable(input.risks)] : [note(RISKS_HEADING, NOT_ASKED)];
  return [];
}

/** Titre de la figure du graphique du budget (et de son tableau de valeurs dans le classeur). */
export const BUDGET_CHART_HEADING = 'Graphique du budget';
/** Phrase écrite à la place du graphique quand son modèle est refusé par la validation (jamais le libellé refusé). */
export const BUDGET_CHART_REFUSED = 'Le graphique du budget n’a pas pu être dessiné : un libellé du budget n’est pas admis dans un graphique (balise, caractère de contrôle ou plus de 120 signes). Ses valeurs sont dans le tableau « Budget ».';

/**
 * Modèle du graphique du budget, validé, ou `null` : graphique non demandé, budget non lu ou non configuré, aucune barre
 * (l'écran n'en dessine pas non plus), ou modèle refusé (`refused`).
 */
function budgetChartModel(input: DashboardPrintInput): { chart: ReturnType<typeof checkChartModel> | null; refused: boolean } {
  const b = input.budget;
  if (!input.budgetChart || !b || !b.configured) return { chart: null, refused: false };
  const model = budgetCockpitChartModel(b);
  if (model.categories.length === 0) return { chart: null, refused: false };
  try {
    return { chart: checkChartModel(model), refused: false };
  } catch {
    return { chart: null, refused: true };
  }
}

function budgetChartRefused(input: DashboardPrintInput): PrintTable[] {
  return budgetChartModel(input).refused ? [note(BUDGET_CHART_HEADING, BUDGET_CHART_REFUSED)] : [];
}

/** Graphique d'un tableau de bord : ses valeurs, comme dans un rapport ; un nombre tient en une ligne. */
function chartTables(card: Extract<DashboardPlanCard, { kind: 'chart' }>, r: ProjectChartsRun['widgets'][number] | undefined, currency = '€'): PrintTable[] {
  if (!r) return [note(card.label, 'Ce graphique n’a pas pu être lu.')];
  return card.chart.kind === 'number' ? [numbersTable(r.title, [{ w: card.chart, r }], currency)] : widgetTables(card.chart, r, currency);
}

export function dashboardPrintDocument(input: DashboardPrintInput): PrintDocument {
  const tables: PrintTable[] = [];
  let chartRank = 0;
  for (const card of input.cards) {
    if (card.kind === 'builtin') tables.push(...builtinTables(card.key, input));
    else if (card.kind === 'module') tables.push(...moduleTables(card.key, input));
    else if (card.kind === 'chart') tables.push(...chartTables(card, input.charts?.widgets[chartRank++], input.charts?.currency));
    else {
      const list = viewCardEntries(input.def, card.typeKeys, input.items, { categories: card.categories, scope: card.scope && { ...card.scope, today: input.today }, marks: input.marks, limit: Number.MAX_SAFE_INTEGER });
      tables.push(entries(counted(card.label, list.total), list.entries, 'Date'));
    }
  }
  if (input.omitted.length > 0) tables.push({ heading: 'Encarts non repris', columns: ['Encart', 'Raison'], rows: input.omitted.map((o) => [o.label, o.reason]) });
  const name = input.projectCode ? `${input.projectCode} — ${input.projectName}` : input.projectName;
  // Étape E5 : la figure du graphique du budget, si l'encart « Budget » est repris et le budget lu.
  const figures: PrintFigure[] = [];
  const chart = input.cards.some((c) => c.kind === 'module' && c.key === 'finance') ? budgetChartModel(input).chart : null;
  if (chart) figures.push({ kind: 'chart', heading: BUDGET_CHART_HEADING, chart });
  return { title: `Tableau de bord — ${name}`, subtitle: `Situation au ${formatDateFr(input.today)}`, tables, footer: input.footer, orientation: 'portrait', ...(figures.length > 0 ? { figures } : {}) };
}
