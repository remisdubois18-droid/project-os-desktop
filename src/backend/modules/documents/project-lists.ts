/**
 * Listes d'un projet pour `documents.exportRegister` (D-636) : temps passés, parties prenantes, plan de communication, marchés et achats,
 * recette, points d'avancement, déroulés. Tout est relu par les méthodes des écrans, donc avec les mêmes droits. Lecture seule.
 */
import type { ApiParams } from '../../../core/contracts/api';
import type { ProjectListKey } from '../../../core/contracts/api/documents-exports';
import { PosError } from '../../../core/contracts/errors';
import type { PrintDocument, PrintTable } from '../../../core/documents/print-html';
import type { PrintWorkbookTyped } from '../../../core/documents/print-workbook';
import { complianceOverview } from '../../../core/compliance/compute';
import { resolveComplianceConfig } from '../../../core/compliance/config';
import { resolveGuestsConfig } from '../../../core/guests/config';
import { guestsOverview, isAtDoor } from '../../../core/guests/guests';
import { programmeOverview } from '../../../core/guests/programme';
import { trainingOverview } from '../../../core/training/compute';
import { resolveTrainingConfig } from '../../../core/training/config';
import { incomeOverview } from '../../../core/income/compute';
import { resolveIncomeConfig } from '../../../core/income/config';
import { followupsOverview } from '../../../core/followups/compute';
import { resolveFollowupsConfig } from '../../../core/followups/config';
import { CHAIN_LINK_KIND } from '../../../core/raid/treatments';
import { inMonth, siteDays, sitelogTotals } from '../../../core/sitelog/compute';
import { resolveSitelogConfig } from '../../../core/sitelog/config';
import { visitReport, visitsOverview } from '../../../core/visits/compute';
import { resolveVisitsConfig } from '../../../core/visits/config';
import { arrivalsList, attendanceSheet, guestsList, communicationsList, complianceList, incomeList, followupsList, trainingList, sitelogList, visitsList, procurementList, qualityList, reportsList, runsheetsList, rolloutList, stakeholdersList, timesList, type ProjectList, type TimeLine } from '../../../core/documents/project-lists-print';
import { monthOf, daysInMonth, shiftWeeks } from '../../../core/domain/calendar-weeks';
import { formatDateFr } from '../../../core/domain/dates';
import { plural } from '../../../core/domain/text';
import { formatAmount, formatMoney } from '../../../core/finance/format';
import { qualityOverview } from '../../../core/quality/campaigns';
import { resolveQualityConfig } from '../../../core/quality/config';
import { matrixShown, traceabilityMatrix } from '../../../core/quality/traceability';
import { resolveRolloutConfig, rolloutRows, rolloutTotals } from '../../../core/rollout';
import { computeCommunicationPlan, computeRaciMatrix, computeStakeholderRegister, resolveStakeholdersConfig } from '../../../core/stakeholders';
import type { ModuleContext } from '../types';
import { lateCounterOf } from './bao16-common';
import { visitReportContent } from './visit-report';

type Params = ApiParams<'documents.exportRegister'>;
interface Content {
  rows: number;
  summary: string;
  tables: PrintTable[];
  typed: PrintWorkbookTyped;
  /** Mise en page propre à ce fichier : son titre, son corps et ses images remplacent les tableaux dans le PDF. */
  layout?: Partial<PrintDocument>;
}

const content = (rows: number, summary: string, list: ProjectList, currency = ''): Content => ({ rows, summary, tables: list.tables, typed: { currency, tables: list.typed } });
const unset = (what: string) => new PosError('VALIDATION', `La méthode de ce projet ne règle pas ${what} : rien à exporter.`);
const monthName = (month: string) => new Date(`${month}-15T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(/^./, (c) => c.toUpperCase());

/** Temps d'un mois, jour par jour, des personnes de la liste ; lus semaine par semaine, comme la grille. */
async function monthLines(ctx: ModuleContext, projectId: string, month: string, people: readonly { id: string; name: string }[]): Promise<TimeLine[]> {
  const { y, m } = monthOf(`${month}-01`);
  const last = `${month}-${String(daysInMonth(y, m)).padStart(2, '0')}`;
  const lines: TimeLine[] = [];
  for (const person of people) {
    for (let week = `${month}-01`, done = false; !done; week = shiftWeeks(week, 1)) {
      const read = await ctx.app.call('timesheets.week', { projectId, weekOf: week, personId: person.id });
      done = read.days[6]! >= last;
      for (const row of read.rows) for (const c of row.cells) if (c.day.startsWith(month)) lines.push({ day: c.day, person: person.name, ref: row.ref, title: row.title, quantity: c.quantity });
    }
  }
  return lines.sort((a, b) => a.day.localeCompare(b.day) || a.person.localeCompare(b.person, 'fr') || a.ref.localeCompare(b.ref, 'fr', { numeric: true }));
}

async function times(ctx: ModuleContext, p: Params): Promise<Content> {
  const s = await ctx.app.call('timesheets.summary', { projectId: p.projectId });
  if (!s.configured) throw unset('la charge');
  const people = new Map<string, string>();
  let removed = 0;
  for (const x of s.rows.flatMap((r) => r.byPerson ?? [])) {
    if (x.actual <= 0) continue;
    if (x.name === null) removed += 1;
    else people.set(x.personId, x.name);
  }
  const lines = p.month ? await monthLines(ctx, p.projectId, p.month, [...people].map(([id, name]) => ({ id, name }))) : null;
  const notes = [
    `${formatAmount(s.totals.actual)} ${s.unit} passés, ${formatAmount(s.totals.planned)} prévus.`,
    ...(s.otherUnitEntries > 0 ? [`${plural(s.otherUnitEntries, 'temps saisi', 'temps saisis')} dans une autre unité, non comptés.`] : []),
    ...(lines && removed > 0 ? ['Le détail du mois laisse de côté les personnes retirées de la liste.'] : []),
    ...(lines && lines.length === 0 ? [`Aucun temps en ${monthName(p.month!).toLowerCase()}.`] : []),
  ];
  return content(s.rows.length, notes.join(' '), timesList(s, lines && p.month ? { label: monthName(p.month), lines } : null));
}

/** Une liste du projet ; `rows` à zéro : rien à écrire. */
export async function readProjectList(ctx: ModuleContext, key: ProjectListKey, p: Params): Promise<Content> {
  const session = ctx.requireSession();
  const { projectId, today } = p;
  if (key === 'times') return times(ctx, p);
  if (key === 'reports') {
    const reports = await ctx.app.call('report.list', { projectId });
    return content(reports.length, `${plural(reports.length, 'point', 'points')}${reports.length > 0 ? `, le dernier du ${formatDateFr(reports.reduce((d, r) => (r.reportDate > d ? r.reportDate : d), ''))}` : ''}.`, reportsList(reports));
  }
  if (key === 'runsheets') {
    const sheets = (await ctx.app.call('runsheet.list', { projectId })).filter((r) => p.runsheetId === undefined || r.id === p.runsheetId);
    const rows = sheets.reduce((n, r) => n + r.steps.length, 0);
    return content(rows, `${plural(sheets.length, 'déroulé', 'déroulés')}, ${plural(rows, 'étape', 'étapes')}.`, runsheetsList(sheets, Date.now()));
  }
  if (key === 'procurement') {
    const s = await ctx.app.call('procurement.summary', { projectId });
    if (!s.configured) throw unset('les marchés et les achats');
    const rows = s.contracts.length + s.amendments.length + s.pieces.length + s.orderLines.length + s.receipts.length + s.equipment.length;
    return content(rows, `${plural(s.contracts.length, 'marché', 'marchés')}, ${plural(s.pieces.length, 'devis, commande ou facture', 'devis, commandes et factures')}.`, procurementList(s), s.currency);
  }
  const project = session.projects.get(projectId);
  const def = session.methods.get(project.methodKey, project.methodVersion).definition;
  const items = session.items.list({ projectId });
  if (key === 'quality') {
    const { config } = resolveQualityConfig(def);
    if (!config) throw unset('la recette');
    const links = session.links.list({ projectId });
    const overview = qualityOverview(def, config, items, links);
    const trace = matrixShown(config, items) ? traceabilityMatrix(def, config, items, links) : null;
    const list = qualityList(def, config, items, overview, trace);
    const rows = list.tables.reduce((n, t) => n + t.rows.length, 0);
    return content(rows, `${plural(overview.campaigns.length, 'campagne', 'campagnes')}, ${plural(overview.anomalies.open, 'anomalie ouverte', 'anomalies ouvertes')}, ${plural(overview.reserveCounts.open + overview.reserveCounts.blocked, 'réserve ouverte', 'réserves ouvertes')}.`, list);
  }
  if (key === 'rollout') {
    const { config } = resolveRolloutConfig(def);
    if (!config) throw unset('le déploiement');
    const rows = config.grids.flatMap((g) => rolloutRows(def, g, items, today));
    const t = rolloutTotals(rows);
    return content(rows.length, `${plural(t.finished, 'ligne finie', 'lignes finies', 'Aucune ligne finie')} sur ${t.total}, ${t.late} en retard, ${plural(t.blocked, 'bloquée', 'bloquées', 'aucune bloquée')}.`, rolloutList(def, config, items, today));
  }
  if (key === 'compliance') {
    const { config } = resolveComplianceConfig(def);
    if (!config) throw unset('les exigences et les preuves');
    const o = complianceOverview(def, config, items, today);
    const c = o.counts;
    const covered = c.requirements > 0 ? [`${c.covered} sur ${plural(c.requirements, 'exigence couverte', 'exigences couvertes')}`] : [];
    return content(o.requirements.length + o.proofs.length, `${[...covered, plural(c.expired, 'preuve échue', 'preuves échues'), `${c.soon} à renouveler`].join(', ')}.`, complianceList(o));
  }
  if (key === 'income') {
    const { config } = resolveIncomeConfig(def);
    if (!config) throw unset('l’argent à recevoir');
    const o = incomeOverview(def, config, items, today);
    const money = (v: number) => `${formatMoney(v)} ${o.currency}`;
    return content(o.funding.length + o.payments.length, `${money(o.totals.received)} reçus sur ${money(o.totals.granted)} accordés, ${money(o.totals.remaining)} à recevoir.`, incomeList(o), o.currency);
  }
  if (key === 'training') {
    const { config } = resolveTrainingConfig(def);
    if (!config) throw unset('les formations');
    const o = trainingOverview(def, config, items, today);
    if (p.sessionId) {
      const course = o.courses.find((c) => c.sessions.some((s) => s.id === p.sessionId));
      const sheet = course?.sessions.find((s) => s.id === p.sessionId);
      if (!course || !sheet) throw new PosError('NOT_FOUND', 'Cette session n’existe plus, ou sa formation est introuvable.');
      return content(sheet.registrations.length, `${course.title}. ${plural(sheet.registrations.length, 'personne inscrite', 'personnes inscrites')}.`, attendanceSheet(course.title, sheet));
    }
    return content(o.courses.length, `${plural(o.courses.length, 'formation', 'formations')}, ${o.counts.upToDate} sur ${plural(o.counts.people, 'personne à jour', 'personnes à jour')}.`, trainingList(o));
  }
  if (key === 'guests') {
    const { config } = resolveGuestsConfig(def);
    if (!config) throw unset('le programme et les invités');
    const programme = config.programme ? programmeOverview(def, config.programme, items) : null;
    const guests = config.guests ? guestsOverview(def, config.guests, items) : null;
    if (p.arrivals) {
      if (!guests) throw unset('les invités');
      return content(guests.guests.filter(isAtDoor).length, `${plural(guests.counts.expected, 'personne attendue', 'personnes attendues')}, accompagnants compris.`, arrivalsList(guests, programme));
    }
    const said = [programme && plural(programme.moments.length, 'temps du programme', 'temps du programme'), guests && `${guests.counts.coming} réponses « vient » sur ${plural(guests.counts.guests, 'invité', 'invités')}`].filter(Boolean);
    return content((programme?.moments.length ?? 0) + (guests?.counts.guests ?? 0), `${said.join(', ')}.`, guestsList(programme, guests));
  }
  if (key === 'visits') {
    const { config } = resolveVisitsConfig(def);
    if (!config) throw unset('les réserves');
    const o = visitsOverview(def, config, items, today, session.links.list({ projectId, kind: CHAIN_LINK_KIND }));
    if (p.visit) {
      const report = visitReport(o, p.visit.id);
      if (!report) throw new PosError('NOT_FOUND', 'Cette visite n’existe plus.');
      const { rows, summary, list, layout } = visitReportContent(project, report, p.visit.photos ?? [], p.format);
      return { ...content(rows, summary, list), layout };
    }
    return content(o.reserves.length + o.visits.length, `${plural(o.counts.open, 'réserve à lever', 'réserves à lever')}, dont ${o.counts.late} en retard. ${plural(o.visits.length, 'visite', 'visites')}.`, visitsList(o));
  }
  if (key === 'sitelog') {
    const { config } = resolveSitelogConfig(def);
    if (!config) throw unset('le journal de chantier');
    const days = inMonth(siteDays(def, config, items), p.month ?? '');
    const t = sitelogTotals(days);
    return content(days.length, `${p.month ? `${monthName(p.month)} : ` : ''}${plural(t.days, 'journée notée', 'journées notées')}, ${formatAmount(t.lostHours)} h perdues à cause du temps, ${plural(t.incidents, 'incident', 'incidents', 'aucun incident')}.`, sitelogList(days));
  }
  if (key === 'followups') {
    const { config } = resolveFollowupsConfig(def);
    if (!config) throw unset('les suites du projet');
    const o = followupsOverview(def, config, items, today);
    return content(o.open.length + o.closed.length, `${plural(o.counts.open, 'suite à suivre', 'suites à suivre')}, dont ${o.counts.late} en retard.`, followupsList(o));
  }
  const { config } = resolveStakeholdersConfig(def);
  if (!config) throw unset('les parties prenantes');
  if (key === 'stakeholders') {
    const registers = config.types.map((t) => computeStakeholderRegister(def, t, items));
    const rows = registers.reduce((n, r) => n + r.rows.length, 0);
    return content(rows, `${plural(rows, 'partie prenante', 'parties prenantes')}.`, stakeholdersList(def, registers, computeRaciMatrix(def, config, items, session.links.list({ projectId }))));
  }
  const plan = computeCommunicationPlan(def, config, items, config.plan?.communicationField ? await ctx.app.call('communications.list', { projectId, includeArchived: true }) : [], today);
  if (!plan) throw unset('le plan de communication');
  return content(plan.rows.length, `${plural(plan.rows.length, 'action', 'actions')}.`, communicationsList(def, plan, today, await lateCounterOf(ctx, today, projectId), p.format === 'xlsx'));
}
