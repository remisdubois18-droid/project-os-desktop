/**
 * Rapports sur tous les projets (D-577) : lignes d'origine lues dans les projets et les demandes, et compositions enregistrées
 * (`portfolio_reports`). Les valeurs ne sont jamais stockées : `core/portfolio/reporting.ts` les calcule à chaque lecture. Retards,
 * blocages, avancement et budget d'un projet sont ceux de la synthèse (`PortfolioService.overview`), jamais recomptés autrement.
 */
import type { ReportDefinition, ReportFilter, ReportKey, ReportReading, ReportRows, ReportRun, PortfolioReport } from '../../../core/contracts/api/portfolio-reports';
import { REPORTS_MAX } from '../../../core/contracts/api/portfolio-reports';
import { REQUEST_STATUS_LABELS, REQUEST_URGENCY_LABELS } from '../../../core/contracts/api/portfolio-demand';
import { PosError } from '../../../core/contracts/errors';
import type { StateCategory } from '../../../core/contracts/method';
import { progressTypeFilter } from '../../../core/domain/cockpit';
import { isIsoDate, toIsoDate } from '../../../core/domain/dates';
import { codedRef } from '../../../core/domain/qualified-ref';
import { NO_PEOPLE_SOURCE, PEOPLE_DIRECTORY_SERVICE, personResolver, type PeopleDirectorySource } from '../../../core/people';
import { monthLabel, reportRows, runReport, type ReportFact } from '../../../core/portfolio/reporting';
import { answerLateDays } from '../../../core/portfolio/request-follow';
import { assigneeOf } from '../../../core/reminders/work';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import { listRequests } from './demand';
import type { PortfolioService } from './service';

const CATEGORY: Record<StateCategory, string> = { todo: 'À faire', active: 'En cours', done: 'Terminé', cancelled: 'Annulé' };
const SITUATION = { blocked: 'Bloqué', late: 'En retard', ontime: 'Dans les temps', nodate: 'Sans échéance', closed: 'Terminé ou annulé' } as const;
const situation = (key: keyof typeof SITUATION): ReportKey => ({ key, label: SITUATION[key] });
const named = (value: string | null | undefined): ReportKey | null => (value ? { key: value, label: value } : null);
const month = (date: string | null): ReportKey | null => (date ? { key: date.slice(0, 7), label: monthLabel(date.slice(0, 7)) } : null);

/** Mois du poste, pas celui de Greenwich : une demande créée le 1er à minuit et demi est de ce mois. */
const monthOf = (at: string) => month(toIsoDate(new Date(at)));

/** Lignes d'origine du moment, gardées tant que la base n'a pas changé. */
function reportFacts(s: WorkspaceSession, svc: PortfolioService, today: string, includeClosed: boolean): ReportFact[] {
  return svc.remember(`report-facts|${today}|${includeClosed}`, () => {
    const rows = new Map(svc.overview(today, includeClosed).rows.map((r) => [r.projectId, r]));
    const facts: ReportFact[] = [];
    // Les autres écritures d'un nom comptent pour la même personne, comme dans la charge partagée.
    const people = personResolver(s.service<PeopleDirectorySource>(PEOPLE_DIRECTORY_SERVICE, () => NO_PEOPLE_SOURCE).directory());
    const person = (name: string | null) => named(name ? people.canonical(name) : null);
    for (const { project, def, items } of svc.seenForPlanning(includeClosed)) {
      const row = rows.get(project.id);
      if (!row) continue;
      const shared = {
        project: { key: project.id, label: project.name },
        program: row.program ? { key: row.program.id, label: row.program.name } : null,
        direction: named(row.direction),
      };
      const late = new Set(row.overdue.applicable ? row.overdue.value.map((x) => x.id) : []);
      const blocked = new Set(row.blocked.applicable ? row.blocked.value.map((x) => x.id) : []);
      const progress = row.progress.applicable ? row.progress.value : null;
      const budget = row.budget.applicable ? row.budget.value : null;
      const amount = (m: 'planned' | 'committed' | 'actual') => (budget?.entered?.includes(m) ? budget[m] : null);
      const own: ReportFact = {
        source: 'projects',
        id: project.id,
        projectId: project.id,
        ref: project.code,
        title: project.name,
        project: project.name,
        due: null,
        late: late.size,
        blocked: blocked.size,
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
        dims: {
          ...shared,
          phase: named(row.phase.applicable ? row.phase.value.label : null),
          method: named(row.methodName),
          situation: situation(project.status !== 'active' ? 'closed' : blocked.size ? 'blocked' : late.size ? 'late' : 'nodate'),
          created_month: monthOf(project.createdAt),
        },
      };
      facts.push(own);
      const types = new Map(def.objectTypes.map((t) => [t.key, t]));
      const flows = new Map(def.workflows.map((w) => [w.key, new Map(w.states.map((st) => [st.key, st]))]));
      const inProgress = progressTypeFilter(def);
      const excluded = svc.progressExcluded(project.id, def, items);
      const phases = new Map(def.phases.map((p) => [p.key, p.label]));
      for (const i of items) {
        const type = types.get(i.typeKey);
        // Ni statut, ni échéance : l'élément n'est pas suivi.
        if (!type || (!type.workflow && !type.roles?.due)) continue;
        const state = i.state === null || !type.workflow ? undefined : flows.get(type.workflow)?.get(i.state);
        const category = state?.category ?? null;
        const raw = type.roles?.due ? i.fields[type.roles.due] : null;
        const due = isIsoDate(raw) ? raw : null;
        // La part terminée compte les mêmes éléments que l'avancement du projet.
        const counts = inProgress(type) && !excluded?.has(i.id);
        const closed = category === 'done' || category === 'cancelled';
        if (due && !closed && own.dims.situation?.key === 'nodate') own.dims.situation = situation('ontime');
        facts.push({
          source: 'items',
          id: i.id,
          projectId: project.id,
          ref: codedRef({ projectCode: project.code ?? undefined }, i.ref),
          title: i.title,
          project: project.name,
          due,
          late: late.has(i.id) ? 1 : 0,
          blocked: blocked.has(i.id) ? 1 : 0,
          done: counts && category === 'done' ? 1 : 0,
          counted: counts && category !== 'cancelled' ? 1 : 0,
          nums: {},
          currency: null,
          dims: {
            ...shared,
            person: person(assigneeOf(def, i)),
            type: named(type.label),
            state: named(state?.label),
            category: category ? { key: category, label: CATEGORY[category] } : null,
            situation: situation(blocked.has(i.id) ? 'blocked' : closed ? 'closed' : late.has(i.id) ? 'late' : due ? 'ontime' : 'nodate'),
            phase: named(i.phase ? (phases.get(i.phase) ?? i.phase) : null),
            due_month: month(due),
            created_month: monthOf(i.createdAt),
          },
        });
      }
    }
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
          direction: named(r.direction),
          person: person(r.owner),
          state: { key: r.status, label: REQUEST_STATUS_LABELS[r.status] },
          urgency: { key: r.urgency, label: REQUEST_URGENCY_LABELS[r.urgency] },
          due_month: month(r.answerBy),
          created_month: monthOf(r.createdAt),
        },
      });
    }
    return facts;
  });
}

export function computeReport(s: WorkspaceSession, svc: PortfolioService, p: { today: string; definition: ReportDefinition; reading: ReportReading[] }): ReportRun {
  const run = runReport(reportFacts(s, svc, p.today, p.definition.includeClosed), p.definition, p.reading);
  const { unreadable } = svc.overview(p.today, p.definition.includeClosed);
  return unreadable && p.definition.widgets.some((w) => w.source !== 'requests') ? { ...run, unreadable } : run;
}

export function computeReportRows(s: WorkspaceSession, svc: PortfolioService, p: { today: string; definition: ReportDefinition; reading: ReportReading[]; widgetId: string; group?: string | undefined; split?: string | undefined }): ReportRows {
  const rows = reportRows(reportFacts(s, svc, p.today, p.definition.includeClosed), p.definition, p.reading, p.widgetId, p.group, p.split);
  if (!rows) throw new PosError('NOT_FOUND', 'Ce cadre n’est plus dans le rapport.');
  return rows;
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
const toReport = (r: ReportTableRow): PortfolioReport => ({
  id: r.id,
  name: r.name,
  definition: parseJson<ReportDefinition>(r.definition, EMPTY),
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
    if (!archived) checkRoom(s);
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
