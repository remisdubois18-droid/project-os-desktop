/**
 * Tableau de bord d'un projet → document imprimable (BAO-16, UC-15). Fonction pure : elle met en tableaux le calcul
 * unique du tableau de bord (`computeCockpit`, `core/domain/cockpit.ts`) et, s'ils ont été lus, le jalon de l'étape
 * courante, le budget et les risques ouverts. Le même document sert au PDF (`printHtml`) et au classeur
 * (`printWorkbook`).
 *
 * Encarts repris (première version, Question 2 de la fiche) : les encarts **de base** — avancement, prochaine action,
 * prochaine réunion, prochain jalon, en retard, blocages, décisions attendues — puis Budget et Risques. Les listes de
 * vues d'un tableau de bord composé et la disposition personnelle ne sont pas reprises. Les listes sont **entières**
 * (l'écran n'en montre que les premières). Prochain jalon : même règle que l'écran (`CockpitView.tsx`) — jalon de sortie
 * de l'étape courante s'il a été lu, sinon prochain élément de trait `milestone`. Aucune date relative (« aujourd'hui ») :
 * la date de situation est écrite en tête.
 */
import type { BudgetSummary } from '../contracts/api/finance';
import type { RiskRegister } from '../contracts/api/risks';
import type { Cockpit, CockpitEntry } from '../domain/cockpit';
import { formatDateFr } from '../domain/dates';
import { formatAmount } from '../finance/format';
import type { PrintDocument, PrintTable } from './print-html';

/** Valeur absente écrite dans le document (jamais 0 ni une case vide qui se lirait comme une valeur). */
export const NO_VALUE = '—';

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
  cockpit: Cockpit;
  /** Jalon de l'étape courante ; absent : non lu (méthode sans étapes, ou encart non demandé). */
  phase?: DashboardPhaseMilestone;
  /** Budget lu (`finance.budget`) ; absent : non demandé. */
  budget?: BudgetSummary;
  /** Registre des risques ouverts (`risks.register`) ; absent : non demandé. */
  risks?: RiskRegister;
  footer: string;
}

const or = (v: string | null | undefined) => (v === null || v === undefined || v === '' ? NO_VALUE : v);
const date = (v: string | null) => (v ? formatDateFr(v) : NO_VALUE);
const ENTRY_COLUMNS = (dateLabel: string) => ['Réf.', 'Titre', 'Type', 'État', 'Responsable', dateLabel];
const entryRow = (e: CockpitEntry) => [e.ref, e.title, e.typeLabel, or(e.stateLabel), or(e.assignee), date(e.date)];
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

function budgetTables(b: BudgetSummary): PrintTable[] {
  if (!b.configured) return [note('Budget', b.explanations[0]?.text ?? 'Le budget n’est pas configuré pour ce projet.')];
  const amount = (v: number) => `${formatAmount(v)} ${b.currency}`;
  const rows = b.measures.filter((m) => m.available).map((m) => [m.label, amount(b.totals[m.key])]);
  if (b.envelope && b.envelope.value !== null) rows.push([b.envelope.label, amount(b.envelope.value)]);
  const alerts = [...b.alerts].sort((x, y) => (x.level === y.level ? 0 : x.level === 'danger' ? -1 : 1));
  return [
    { heading: 'Budget', columns: ['Mesure', 'Montant'], rows },
    { heading: counted('Alertes du budget', alerts.length), columns: ['Niveau', 'Message'], rows: alerts.map((a) => [a.level === 'danger' ? 'Dépassement' : 'Seuil d’alerte', a.message]) },
  ];
}

function risksTable(r: RiskRegister): PrintTable {
  if (!r.configured) return note('Risques ouverts', r.explanations[0] ?? 'Les risques ne sont pas configurés pour ce projet.');
  return {
    heading: counted('Risques ouverts', r.rows.length),
    columns: ['Réf.', 'Titre', 'Niveau', r.scoreLabel, r.ownerLabel ?? 'Responsable', 'État'],
    rows: r.rows.map((row) => [row.ref, row.title, row.level?.label ?? 'Non coté', row.score === null ? NO_VALUE : String(row.score), or(row.owner), or(row.stateLabel)]),
  };
}

export function dashboardPrintDocument(input: DashboardPrintInput): PrintDocument {
  const c = input.cockpit;
  const progress: PrintTable = {
    heading: 'Avancement',
    columns: ['Type', 'Terminés', 'Ouverts', 'Annulés', 'Suivis (hors annulés)', 'Part terminée'],
    rows: c.progress.map((p) => [p.label, String(p.done), String(p.open), String(p.cancelled), String(p.total - p.cancelled), p.ratio === null ? 'Sans objet' : `${Math.round(p.ratio * 100)} %`]),
  };
  const tables: PrintTable[] = [
    progress,
    entries('Prochaine action', c.nextAction ? [c.nextAction] : [], 'Échéance'),
    c.noMeetingType ? note('Prochaine réunion', 'La méthode du projet ne prévoit pas de réunions.') : entries('Prochaine réunion', c.nextMeeting ? [c.nextMeeting] : [], 'Date'),
    milestoneTable(input),
    entries(counted('En retard', c.overdue.length), c.overdue, 'Échéance'),
    entries(counted('Blocages', c.blocked.length), c.blocked, 'Échéance'),
    entries(counted('Décisions attendues', c.pendingDecisions.length), c.pendingDecisions, 'Date'),
  ];
  if (input.budget) tables.push(...budgetTables(input.budget));
  if (input.risks) tables.push(risksTable(input.risks));
  const name = input.projectCode ? `${input.projectCode} — ${input.projectName}` : input.projectName;
  return { title: `Tableau de bord — ${name}`, subtitle: `Situation au ${formatDateFr(input.today)}`, tables, footer: input.footer, orientation: 'portrait' };
}
