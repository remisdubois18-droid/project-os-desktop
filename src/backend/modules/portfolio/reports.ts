/**
 * Rapports sur tous les projets (D-577) : lignes d'origine lues dans les projets et les demandes, et compositions enregistrées
 * (`portfolio_reports`). Les valeurs ne sont jamais stockées : `core/portfolio/reporting.ts` les calcule à chaque lecture. Retards,
 * blocages, avancement et budget d'un projet sont ceux de la synthèse (`PortfolioService.overview`), jamais recomptés autrement.
 */
import type { FixedDim, ProjectChart, ProjectChartsRun, ReportDefinition, ReportFilter, ReportKey, ReportReading, ReportRows, ReportRun, PortfolioReport } from '../../../core/contracts/api/portfolio-reports';
import { fieldOfDim, isPersonDim, REPORTS_MAX } from '../../../core/contracts/api/portfolio-reports';
import { REQUEST_STATUS_LABELS, REQUEST_URGENCY_LABELS } from '../../../core/contracts/api/portfolio-demand';
import type { ProjectStatus } from '../../../core/contracts/entities';
import type { PortfolioProjectRow } from '../../../core/contracts/api/portfolio';
import type { MethodDefinition } from '../../../core/contracts/method';
import { PosError } from '../../../core/contracts/errors';
import { progressTypeFilter } from '../../../core/domain/cockpit';
import { isIsoDate, toIsoDate } from '../../../core/domain/dates';
import { codedRef } from '../../../core/domain/qualified-ref';
import { foldText } from '../../../core/domain/text';
import { NO_PEOPLE_SOURCE, PEOPLE_DIRECTORY_SERVICE, personResolver, type PeopleDirectorySource } from '../../../core/people';
import { methodFollows } from '../../../core/portfolio/indicators';
import { monthLabel, REPORT_CATEGORY_LABELS, REPORT_SITUATION_LABELS, reportRows, runReport, type ReportFact, type ReportLookup } from '../../../core/portfolio/reporting';
import { fieldsContext, itemKits, once, projectKit, type ReportFieldsContext } from '../../../core/portfolio/report-fields';
import { budgetYearsOf } from '../../../core/portfolio/budget-years';
import { projectBudget } from '../../../core/finance/project-budget';
import { nameTaken } from '../../../core/portfolio/names';
import { answerLateDays } from '../../../core/portfolio/request-follow';
import { assigneeOf } from '../../../core/reminders/work';
import { NO_TIMESHEETS_SPENT, TIMESHEETS_SPENT_SERVICE, type TimesheetsSpentSource } from '../../../core/timesheets';
import { vatOf } from '../../../core/vat';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import { listRequests } from './demand';
import type { PortfolioService } from './service';
import { dueOr, hasDueRule } from '../../../core/domain/work-due';

const situation = (key: keyof typeof REPORT_SITUATION_LABELS): ReportKey => ({ key, label: REPORT_SITUATION_LABELS[key] });
const named = (value: string | null | undefined): ReportKey | null => (value ? { key: value, label: value } : null);
const month = (date: string | null): ReportKey | null => (date ? { key: date.slice(0, 7), label: monthLabel(date.slice(0, 7)) } : null);

/** Une direction est la même sans tenir compte des accents ni de la casse, comme dans les programmes. */
const directionKey = (name: string): string => foldText(name.trim());

/** Mois du poste, pas celui de Greenwich : une demande créée le 1er à minuit et demi est de ce mois. */
const monthOf = (at: string) => month(toIsoDate(new Date(at)));

type SeenProject = ReturnType<PortfolioService['seenForPlanning']>[number];

/** Noms communs à toutes les lignes : une personne et une direction gardent la même clé d'un projet à l'autre. */
function namers({ session }: { session: WorkspaceSession }): { person: (name: string | null) => ReportKey | null; direction: (name: string | null) => ReportKey | null } {
  // Les autres écritures d'un nom comptent pour la même personne, comme dans la charge partagée.
  const people = personResolver(session.service<PeopleDirectorySource>(PEOPLE_DIRECTORY_SERVICE, () => NO_PEOPLE_SOURCE).directory());
  const person = (name: string | null) => named(name ? people.canonical(name) : null);
  // La première écriture rencontrée nomme la direction.
  const directions = new Map<string, ReportKey>();
  const direction = (name: string | null): ReportKey | null => {
    const label = name?.trim();
    if (!label) return null;
    const key = directionKey(label);
    if (!directions.has(key)) directions.set(key, { key, label });
    return directions.get(key)!;
  };
  return { person, direction };
}

/** Lignes d'origine de projets, et ce que leurs méthodes savent des champs et du temps passé (D-1388). */
interface ProjectLines {
  facts: ReportFact[];
  fields: ReportFieldsContext;
}

/** Le projet, puis ses éléments ; `rows` : leur synthèse. */
function projectLines(s: WorkspaceSession, svc: PortfolioService, seen: readonly SeenProject[], rows: ReadonlyMap<string, PortfolioProjectRow>, { person, direction }: ReturnType<typeof namers>): ProjectLines {
  const facts: ReportFact[] = [];
  const times = s.service<TimesheetsSpentSource>(TIMESHEETS_SPENT_SERVICE, () => NO_TIMESHEETS_SPENT);
  // Les temps ne sont lus que si un encart les demande, une fois par projet.
  const timed = seen.map((x) => ({ ...x, time: once(() => times.forProject(x.project.id)) }));
  for (const { project, def, items, time } of timed) {
    const row = rows.get(project.id);
    if (!row) continue;
    const source = { def, items, vat: vatOf(project.fields), person, time };
    const kits = itemKits(source);
    const shared = {
      project: { key: project.id, label: project.name },
      program: row.program ? { key: row.program.id, label: row.program.name } : null,
      direction: direction(row.direction),
    };
    // La synthèse ne rend plus d'alerte pour un projet clôturé ou archivé (D-578) ; ce que la méthode ne suit pas n'est pas zéro.
    const open = project.status === 'active';
    const follows = methodFollows(def);
    const late = new Set(row.overdue.applicable ? row.overdue.value.map((x) => x.id) : []);
    const blocked = new Set(row.blocked.applicable ? row.blocked.value.map((x) => x.id) : []);
    const progress = row.progress.applicable ? row.progress.value : null;
    const budget = row.budget.applicable ? row.budget.value : null;
    const amount = (m: 'planned' | 'committed' | 'actual') => (budget?.entered?.includes(m) ? budget[m] : null);
    const own: ReportFact = {
      source: 'projects',
      kit: projectKit(source),
      row: { id: project.id, typeKey: '', fields: project.fields },
      id: project.id,
      projectId: project.id,
      ref: project.code,
      title: project.name,
      project: project.name,
      due: null,
      late: follows.late ? late.size : null,
      blocked: follows.blocked ? blocked.size : null,
      done: progress?.done ?? 0,
      counted: progress?.counted ?? 0,
      nums: {
        // Un total 0 sans aucune saisie n'est pas un montant : rien à montrer.
        planned: amount('planned'),
        committed: amount('committed'),
        actual: amount('actual'),
        risks: row.risks.applicable ? row.risks.value.open : null,
      },
      currency: budget?.currency ?? null,
      budgetYears: once(() => budgetYearsOf(projectBudget(def, items, project.fields))),
      dims: {
        ...shared,
        phase: named(row.phase.applicable ? row.phase.value.label : null),
        method: named(row.methodName),
        situation: situation(!open ? 'closed' : blocked.size ? 'blocked' : late.size ? 'late' : 'nodate'),
        created_month: monthOf(project.createdAt),
      },
    };
    facts.push(own);
    const types = new Map(def.objectTypes.map((t) => [t.key, t]));
    const flows = new Map(def.workflows.map((w) => [w.key, new Map(w.states.map((st) => [st.key, st]))]));
    const blockable = new Set(def.workflows.filter((w) => w.states.some((x) => x.blocked)).map((w) => w.key));
    const inProgress = progressTypeFilter(def);
    const excluded = svc.progressExcluded(project.id, def, items);
    const phases = new Map(def.phases.map((p) => [p.key, p.label]));
    for (const i of items) {
      const type = types.get(i.typeKey);
      if (!type) continue;
      // Ni statut, ni échéance : l'élément n'est pas suivi. Seul un encart qui cite un champ le compte (D-1388).
      const untracked = !type.workflow && !type.roles?.due;
      const state = i.state === null || !type.workflow ? undefined : flows.get(type.workflow)?.get(i.state);
      const category = state?.category ?? null;
      const raw = type.roles?.due ? i.fields[type.roles.due] : null;
      const due = dueOr(def, i, isIsoDate(raw) ? raw : null);
      // La part terminée compte les mêmes éléments que l'avancement du projet.
      const counts = inProgress(type) && !excluded?.has(i.id);
      const closed = category === 'done' || category === 'cancelled';
      if (due && !closed && own.dims.situation?.key === 'nodate') own.dims.situation = situation('ontime');
      facts.push({
        source: 'items',
        kit: kits.get(i.typeKey)!,
        row: i,
        ...(untracked ? { untracked } : {}),
        id: i.id,
        projectId: project.id,
        ref: codedRef({ projectCode: project.code ?? undefined }, i.ref),
        title: i.title,
        project: project.name,
        due,
        late: hasDueRule(def, type) ? Number(late.has(i.id)) : null,
        blocked: type.workflow && blockable.has(type.workflow) ? Number(blocked.has(i.id)) : null,
        done: counts && category === 'done' ? 1 : 0,
        counted: counts && category !== 'cancelled' ? 1 : 0,
        nums: {},
        currency: null,
        dims: {
          ...shared,
          person: person(assigneeOf(def, i)),
          type: named(type.label),
          state: named(state?.label),
          category: category ? { key: category, label: REPORT_CATEGORY_LABELS[category] } : null,
          situation: situation(blocked.has(i.id) ? 'blocked' : closed ? 'closed' : !open ? 'over' : late.has(i.id) ? 'late' : due ? 'ontime' : 'nodate'),
          phase: named(i.phase ? (phases.get(i.phase) ?? i.phase) : null),
          due_month: month(due),
          created_month: monthOf(i.createdAt),
        },
      });
    }
  }
  return { facts, fields: fieldsContext(timed.map(({ project, def, time }) => ({ id: project.id, def, time }))) };
}

/** Lignes d'origine du moment, gardées tant que la base n'a pas changé. */
function reportLines(s: WorkspaceSession, svc: PortfolioService, today: string, includeClosed: boolean): ProjectLines {
  return svc.remember(`report-facts|${today}|${includeClosed}`, () => {
    const names = namers({ session: s });
    const { person, direction } = names;
    const { facts, fields } = projectLines(s, svc, svc.seenForPlanning(includeClosed), new Map(svc.overview(today, includeClosed).rows.map((r) => [r.projectId, r])), names);
    const programs = new Map(s.db.all<{ id: string; name: string }>('SELECT id, name FROM portfolio_programs').map((p) => [p.id, p.name]));
    for (const r of listRequests(s).requests) {
      facts.push({
        source: 'requests',
        id: r.id,
        projectId: null,
        ref: r.ref,
        title: r.title,
        project: null,
        due: r.answerBy,
        late: (answerLateDays(r, today) ?? 0) > 0 ? 1 : 0,
        blocked: 0,
        done: 0,
        counted: 0,
        nums: { cost: r.cost, load_days: r.loadDays },
        currency: r.cost === null ? null : r.currency,
        dims: {
          program: r.programId && programs.has(r.programId) ? { key: r.programId, label: programs.get(r.programId)! } : null,
          direction: direction(r.direction),
          person: person(r.owner),
          state: { key: r.status, label: REQUEST_STATUS_LABELS[r.status] },
          urgency: { key: r.urgency, label: REQUEST_URGENCY_LABELS[r.urgency] },
          due_month: month(r.answerBy),
          created_month: monthOf(r.createdAt),
        },
      });
    }
    return { facts, fields };
  });
}

/** Choix qu'une méthode prévoit encore pour un champ, même si aucune ligne ne le porte. */
const offeredField = (fields: ReportFieldsContext, own: { type: string; key: string }, key: string): string | undefined => (fields.choices.some((c) => c.type === own.type && c.key === own.key && c.values?.includes(key)) ? key : undefined);

/** Statuts, types et étapes que proposent les méthodes des projets, même sans aucun élément : une valeur prévue n'est pas « disparue ». */
function offered(svc: PortfolioService, includeClosed: boolean): Partial<Record<FixedDim, ReadonlySet<string>>> {
  return svc.remember(`report-offered|${includeClosed}`, () => offeredBy(svc.seenForPlanning(includeClosed).map((x) => x.def)));
}

const offeredBy = (defs: readonly MethodDefinition[]): Partial<Record<FixedDim, ReadonlySet<string>>> => ({
  state: new Set(defs.flatMap((d) => d.workflows.flatMap((w) => w.states.map((x) => x.label)))),
  type: new Set(defs.flatMap((d) => d.objectTypes.map((t) => t.label))),
  phase: new Set(defs.flatMap((d) => d.phases.map((x) => x.label))),
});

/** Nom d'une valeur filtrée qu'aucune ligne comptée ne porte, lu là où elle existe encore, avec la raison. */
function lookupOf(s: WorkspaceSession, svc: PortfolioService, today: string, includeClosed: boolean): ReportLookup {
  return (dim, key) => {
    if (dim === 'project') {
      const p = s.db.get<{ name: string; status: ProjectStatus; deleted_at: string | null }>('SELECT name, status, deleted_at FROM projects WHERE id = ?', key);
      if (!p) return { label: 'Projet effacé', why: 'gone' };
      if (p.deleted_at !== null) return { label: `${p.name} (à la corbeille)`, why: 'trash' };
      return p.status === 'active' || includeClosed ? { label: p.name, why: null } : { label: `${p.name} (${p.status === 'closed' ? 'clôturé' : 'archivé'})`, why: 'closed' };
    }
    if (isPersonDim(dim)) return { label: key, why: null };
    const own = fieldOfDim(dim);
    // Portée par une demande ou un projet compté, même si ce cadre n'en montre aucune ligne : la valeur vit. Sinon, seulement chez les clos.
    for (const closed of includeClosed ? [true] : [false, true]) {
      const { facts, fields } = reportLines(s, svc, today, closed);
      const label = own ? offeredField(fields, own, key) : offered(svc, closed)[dim as FixedDim]?.has(key) ? key : facts.find((f) => f.dims[dim as FixedDim]?.key === key)?.dims[dim as FixedDim]?.label;
      if (label !== undefined) return closed && !includeClosed ? { label: `${label} (projets clôturés)`, why: 'closed' } : { label, why: null };
    }
    const program = dim === 'program' ? s.db.get<{ name: string }>('SELECT name FROM portfolio_programs WHERE id = ?', key) : undefined;
    // Une direction que plus rien ne porte n'a gardé que sa clé, sans accents ni majuscules.
    const last = dim === 'direction' ? key.charAt(0).toLocaleUpperCase('fr') + key.slice(1) : key;
    return program ? { label: program.name, why: null } : { label: dim === 'program' ? 'Programme effacé' : `${last} (n’existe plus)`, why: 'gone' };
  };
}

export function computeReport(s: WorkspaceSession, svc: PortfolioService, p: { today: string; definition: ReportDefinition; reading: ReportReading[] }): ReportRun {
  const { includeClosed } = p.definition;
  const { facts, fields } = reportLines(s, svc, p.today, includeClosed);
  // Un champ qu'aucun projet compté n'a vit peut-être encore chez un projet clôturé (D-1388).
  const all = once(() => [...reportLines(s, svc, p.today, true).fields.projects.values()]);
  const elsewhere: ReportFieldsContext['elsewhere'] = includeClosed ? undefined : (...field) => all().some((x) => x.has(...field));
  const run = runReport(facts, p.definition, p.reading, lookupOf(s, svc, p.today, includeClosed), { ...fields, ...(elsewhere ? { elsewhere } : {}) });
  const { unreadable } = svc.overview(p.today, includeClosed);
  return unreadable && p.definition.widgets.some((w) => w.source !== 'requests') ? { ...run, unreadable } : run;
}

export function computeReportRows(s: WorkspaceSession, svc: PortfolioService, p: { today: string; definition: ReportDefinition; reading: ReportReading[]; widgetId: string; group?: string | undefined; split?: string | undefined }): ReportRows {
  const { facts, fields } = reportLines(s, svc, p.today, p.definition.includeClosed);
  const rows = reportRows(facts, p.definition, p.reading, p.widgetId, p.group, p.split, fields);
  if (!rows) throw new PosError('NOT_FOUND', 'Ce cadre n’est plus dans le rapport.');
  return rows;
}

/* ------------------------------------------------------------------ Graphiques d'un projet (D-699) */

/** Un rapport d'un seul projet : ses lignes, la devise de son budget, et les valeurs que sa méthode prévoit. */
function ofProject(s: WorkspaceSession, svc: PortfolioService, projectId: string, today: string) {
  const seen = svc.seenForPlanning(true, projectId);
  if (seen.length === 0) throw new PosError('NOT_FOUND', 'Projet introuvable');
  const { facts, fields } = svc.remember(`project-facts|${projectId}|${today}`, () => projectLines(s, svc, seen, new Map(svc.projectOverview(projectId, today).rows.map((r) => [r.projectId, r])), namers({ session: s })));
  const currency = facts.find((f) => f.source === 'projects')?.currency ?? '€';
  const known = offeredBy(seen.map((x) => x.def));
  const lookup: ReportLookup = (dim, key) => {
    const own = fieldOfDim(dim);
    const lives = isPersonDim(dim) || (own ? offeredField(fields, own, key) !== undefined : known[dim as FixedDim]?.has(key) || facts.some((f) => f.dims[dim as FixedDim]?.key === key));
    return lives ? { label: key, why: null } : { label: `${key} (n’existe plus)`, why: 'gone' };
  };
  const definition = (charts: readonly ProjectChart[]): ReportDefinition => ({ includeClosed: true, currency, filters: [], widgets: charts.map((c) => ({ ...c, wide: false })) });
  return { facts, fields, currency, lookup, definition };
}

export function computeProjectCharts(s: WorkspaceSession, svc: PortfolioService, p: { projectId: string; today: string; charts: ProjectChart[] }): ProjectChartsRun {
  const { facts, fields, currency, lookup, definition } = ofProject(s, svc, p.projectId, p.today);
  const { widgets, options, filterNames, fields: choices, time } = runReport(facts, definition(p.charts), [], lookup, fields);
  return { widgets, options, filterNames, fields: choices, time, currency };
}

export function computeProjectChartRows(s: WorkspaceSession, svc: PortfolioService, p: { projectId: string; today: string; chart: ProjectChart; group?: string | undefined; split?: string | undefined }): ReportRows & { currency: string } {
  const { facts, fields, currency, definition } = ofProject(s, svc, p.projectId, p.today);
  return { ...reportRows(facts, definition([p.chart]), [], p.chart.id, p.group, p.split, fields)!, currency };
}

/* ------------------------------------------------------------------ Compositions enregistrées */

interface ReportTableRow {
  id: string;
  name: string;
  definition: string;
  archived_at: string | null;
  updated_at: string;
  updated_by: string;
  rev: number;
}

const EMPTY: ReportDefinition = { includeClosed: false, currency: '€', filters: [], widgets: [] };
/** Une direction gardée avec une autre écriture désigne la même : sa clé est ramenée à celle des lignes. */
const sameDirections = (fs: ReportFilter[]): ReportFilter[] => fs.map((f) => (f.dim === 'direction' ? { ...f, keys: [...new Set(f.keys.map(directionKey))] } : f));
const definitionOf = (raw: string): ReportDefinition => {
  const def = parseJson<ReportDefinition>(raw, EMPTY);
  return { ...def, filters: sameDirections(def.filters), widgets: def.widgets.map((w) => ({ ...w, filters: sameDirections(w.filters) })) };
};
const toReport = (r: ReportTableRow): PortfolioReport => ({
  id: r.id,
  name: r.name,
  definition: definitionOf(r.definition),
  archivedAt: r.archived_at,
  updatedAt: r.updated_at,
  updatedBy: r.updated_by,
  rev: Number(r.rev),
});

function reportRow(s: WorkspaceSession, id: string): ReportTableRow {
  const row = s.db.get<ReportTableRow>('SELECT * FROM portfolio_reports WHERE id = ?', id);
  if (!row) throw new PosError('NOT_FOUND', 'Rapport introuvable.', { id });
  return row;
}

export const listReports = (s: WorkspaceSession): PortfolioReport[] => s.db.all<ReportTableRow>('SELECT * FROM portfolio_reports ORDER BY created_at, id').map(toReport);

function checkName(s: WorkspaceSession, name: string, exceptId: string | null): void {
  const refused = nameTaken('Un rapport', name, s.db.all<{ id: string; name: string }>('SELECT id, name FROM portfolio_reports WHERE archived_at IS NULL'), exceptId);
  if (refused) throw new PosError('VALIDATION', refused);
}

function checkRoom(s: WorkspaceSession): void {
  const n = s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM portfolio_reports WHERE archived_at IS NULL')!.n;
  if (n >= REPORTS_MAX) throw new PosError('VALIDATION', `Au plus ${REPORTS_MAX} rapports : mettez-en d’abord un de côté.`);
}

export function saveReport(s: WorkspaceSession, p: { id?: string | undefined; rev?: number | undefined; name: string; definition: ReportDefinition }): PortfolioReport {
  return s.tx(() => {
    const definition = JSON.stringify(p.definition);
    const at = s.now();
    const by = s.actor.name;
    if (!p.id) {
      checkRoom(s);
      checkName(s, p.name, null);
      const id = s.newEntityId();
      s.db.run(
        'INSERT INTO portfolio_reports (id, name, definition, archived_at, created_at, created_by, updated_at, updated_by, rev) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, 1)',
        id, p.name, definition, at, by, at, by,
      );
      s.record({ projectId: null, entityKind: 'portfolio_report', entityId: id, action: 'portfolio.report_created', data: { summary: `Rapport « ${p.name} » créé` } });
      return toReport(reportRow(s, id));
    }
    const before = reportRow(s, p.id);
    if (p.rev !== Number(before.rev)) throw new PosError('CONFLICT', 'Ce rapport a été modifié entre-temps. Rechargez-le puis recommencez.', { currentRev: Number(before.rev), expectedRev: p.rev ?? null });
    if (before.archived_at !== null) throw new PosError('FORBIDDEN', 'Ce rapport est mis de côté : remettez-le pour le modifier.');
    if (before.name === p.name && before.definition === definition) return toReport(before);
    if (before.name !== p.name) checkName(s, p.name, p.id);
    s.db.run('UPDATE portfolio_reports SET name = ?, definition = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', p.name, definition, at, by, p.id);
    s.record({
      projectId: null,
      entityKind: 'portfolio_report',
      entityId: p.id,
      action: 'portfolio.report_updated',
      changes: before.name === p.name ? [] : [{ field: 'name', before: before.name, after: p.name }],
      data: { summary: `Rapport « ${p.name} » modifié` },
    });
    return toReport(reportRow(s, p.id));
  });
}

export function archiveReport(s: WorkspaceSession, id: string, archived: boolean): PortfolioReport {
  return s.tx(() => {
    const before = reportRow(s, id);
    if ((before.archived_at !== null) === archived) return toReport(before);
    if (!archived) {
      checkRoom(s);
      checkName(s, before.name, id);
    }
    const at = s.now();
    s.db.run('UPDATE portfolio_reports SET archived_at = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', archived ? at : null, at, s.actor.name, id);
    s.record({
      projectId: null,
      entityKind: 'portfolio_report',
      entityId: id,
      action: archived ? 'portfolio.report_archived' : 'portfolio.report_restored',
      data: { summary: `Rapport « ${before.name} » ${archived ? 'mis de côté' : 'remis'}` },
    });
    return toReport(reportRow(s, id));
  });
}

/** Effacement définitif d'un projet (D-379) : il est retiré des filtres ; un filtre qui n'avait que lui garde une clé sans projet, donc rien. */
export function purgeReports(s: WorkspaceSession, projectId: string): number {
  let n = 0;
  for (const r of s.db.all<{ id: string; definition: string }>('SELECT id, definition FROM portfolio_reports WHERE instr(definition, ?) > 0', projectId)) {
    const def = parseJson<ReportDefinition>(r.definition, EMPTY);
    const clean = (fs: ReportFilter[]) => fs.map((f) => ({ ...f, keys: f.keys.some((k) => k !== projectId) ? f.keys.filter((k) => k !== projectId) : ['projet-efface'] }));
    const next: ReportDefinition = { ...def, filters: clean(def.filters), widgets: def.widgets.map((w) => ({ ...w, filters: clean(w.filters) })) };
    n += s.db.run('UPDATE portfolio_reports SET definition = ?, rev = rev + 1 WHERE id = ?', JSON.stringify(next), r.id).changes;
  }
  return n;
}
