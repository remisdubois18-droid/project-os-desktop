/**
 * Index d'une archive de projet (`index.html`), D-657 : analyses, points d'avancement, communications, sondages et déroulés, lisibles sans
 * Project OS. Fonctions pures, sur les lignes déjà collectées. Ce qui n'est pas montré (cliché d'un point, présentation d'une analyse)
 * est dit, et reste dans `dossier.json`. Un sondage anonyme n'entre que par sa synthèse figée à la clôture.
 */
import { MATRIX_AID_NOTE, scoreDecisionMatrix } from '../analyses/decision-matrix';
import {
  ANALYSIS_KIND_LABELS,
  isAnalysisKind,
  MATRIX_DIRECTION_LABELS,
  parseAnalysisData,
  SWOT_BOX_LABELS,
  SWOT_BOXES,
  type AnalysisKind,
  type DecisionMatrixData,
  type IshikawaData,
  type ParetoData,
  type SwotData,
} from '../analyses/model';
import type { OpportunityData } from '../analyses/opportunity';
import { opportunityPrintDocument, type CitedMatrix } from '../analyses/opportunity-print';
import type { FieldValue } from '../contracts/entities';
import { escapeXml } from '../documents/xml';
import { formatDateFr } from '../domain/dates';
import { plural } from '../domain/text';
import { isWeatherLevel, weatherText } from '../reports/weather';
import { runsheetFacts, runsheetTables } from '../runsheets/print';
import { toSheet, toStep, type SheetRow, type StepRow } from '../runsheets/rows';
import { SURVEY_MODE_LABELS, SURVEY_STATE_LABELS, type SurveyMode, type SurveyQuestion, type SurveyState } from '../surveys/model';
import { conditionText } from '../surveys/conditions';
import { surveyMinutesText } from '../surveys/minutes-text';
import { answersByQuestion, summarize, SurveySummarySchema } from '../surveys/results';
import type { DossierRow, DossierTable } from './dossier-elements';

export interface DossierTrackingInput {
  /** Jour de l'export (AAAA-MM-JJ). */
  day: string;
  analyses: readonly DossierRow[];
  reports: readonly DossierRow[];
  communications: readonly DossierRow[];
  surveys: readonly DossierRow[];
  responses: readonly DossierRow[];
  /** D-790 ; `now` : instant de l'export, pour les étapes encore ouvertes. */
  runsheets: readonly DossierRow[];
  steps: readonly DossierRow[];
  now: number;
}

export interface DossierEntry {
  heading: string;
  facts: string[];
  texts: string[];
  tables: DossierTable[];
}

export interface DossierTracking {
  analyses: DossierEntry[];
  reports: DossierEntry[];
  communications: DossierEntry[];
  surveys: DossierEntry[];
  runsheets: DossierEntry[];
  /** Points d'avancement et sondages à la corbeille, comptés seulement. */
  trashed: number;
}

const UNREADABLE = 'Contenu illisible ici ; il est dans dossier.json.';

const str = (v: string | number | null | undefined): string => (v === null || v === undefined ? '' : String(v));
const day = (v: string | number | null | undefined): string => (str(v) ? formatDateFr(str(v).slice(0, 10)) || str(v) : '');
const by = (column: string) => (a: DossierRow, b: DossierRow) => str(a[column]).localeCompare(str(b[column])) || str(a.created_at).localeCompare(str(b.created_at));
const list = (heading: string, lines: readonly string[]): DossierTable[] => (lines.length > 0 ? [{ heading, columns: ['Texte'], rows: lines.map((l) => [l]) }] : []);

/** Contenu écrit par `write`, ou la phrase d'un contenu illisible : une ligne abîmée n'empêche jamais l'export. */
function readable(entry: Omit<DossierEntry, 'texts' | 'tables'>, write: () => Partial<Pick<DossierEntry, 'facts' | 'texts' | 'tables'>>): DossierEntry {
  try {
    return { ...entry, texts: [], tables: [], ...write() };
  } catch {
    return { ...entry, texts: [UNREADABLE], tables: [] };
  }
}

function matrixTables(data: DecisionMatrixData): DossierTable[] {
  if (data.criteria.length === 0 && data.options.length === 0) return [];
  const result = new Map(scoreDecisionMatrix(data).rows.map((r) => [r.id, r]));
  const criteria: DossierTable = { heading: 'Critères', columns: ['Critère', 'Poids', 'Sens'], rows: data.criteria.map((c) => [c.label, String(c.weight), MATRIX_DIRECTION_LABELS[c.direction]]) };
  const options: DossierTable = {
    heading: 'Options',
    columns: ['Option', ...data.criteria.map((c) => c.label), 'Score', 'Rang'],
    rows: data.options.map((o) => {
      const r = result.get(o.id);
      const score = r?.score ?? null;
      return [o.label, ...data.criteria.map((c) => str(o.scores[c.id])), score === null ? 'incomplet' : `${String(Math.round(score * 10) / 10).replace('.', ',')} %`, r?.rank ? `${r.rank}${r.tied ? ' (à égalité)' : ''}` : ''];
    }),
  };
  return [criteria, options];
}

function analysisContent(kind: AnalysisKind, raw: unknown, matrix: (id: string | null) => CitedMatrix): Partial<Pick<DossierEntry, 'texts' | 'tables'>> {
  const verdict = parseAnalysisData(kind, raw);
  if (!verdict.ok) return { texts: [UNREADABLE] };
  switch (kind) {
    case 'swot': {
      const d = verdict.data as SwotData;
      return { tables: SWOT_BOXES.flatMap((b) => list(SWOT_BOX_LABELS[b], d[b])) };
    }
    case 'pareto': {
      const d = verdict.data as ParetoData;
      const total = d.categories.reduce((n, c) => n + c.count, 0);
      const rows = [...d.categories].sort((a, b) => b.count - a.count).map((c) => [c.label, String(c.count), total > 0 ? `${String(Math.round((c.count / total) * 1000) / 10).replace('.', ',')} %` : '']);
      return {
        texts: d.source ? [`Comptage du ${day(d.source.countedAt)} : ${d.source.typeLabel}, par « ${d.source.fieldLabel} »${d.source.partial ? ' (comptage partiel)' : ''}.`] : [],
        tables: rows.length > 0 ? [{ heading: 'Catégories', columns: ['Catégorie', 'Nombre', 'Part'], rows }] : [],
      };
    }
    case 'ishikawa': {
      const d = verdict.data as IshikawaData;
      return { texts: d.effect ? [`Effet étudié : ${d.effect}`] : [], tables: d.families.flatMap((f) => list(f.label, f.causes)) };
    }
    case 'decision_matrix': {
      const tables = matrixTables(verdict.data as DecisionMatrixData);
      return { texts: tables.length > 0 ? [MATRIX_AID_NOTE] : [], tables };
    }
    case 'opportunity': {
      const d = verdict.data as OpportunityData;
      const printed = opportunityPrintDocument({ title: '', archived: false, data: d, projectName: '', projectCode: null, matrix: matrix(d.matrixId), footer: '' });
      return { tables: (printed.tables ?? []).map((t) => ({ heading: t.heading ?? '', columns: t.columns, rows: t.rows })) };
    }
  }
}

function citedMatrix(rows: readonly DossierRow[], id: string | null): CitedMatrix {
  if (id === null) return { status: 'none' };
  const row = rows.find((r) => r.id === id && r.kind === 'decision_matrix');
  if (!row) return { status: 'missing' };
  if (row.archived_at !== null) return { status: 'archived', title: str(row.title) };
  const verdict = parseAnalysisData('decision_matrix', JSON.parse(str(row.data)));
  return verdict.ok ? { status: 'ok', title: str(row.title), data: verdict.data as DecisionMatrixData } : { status: 'missing' };
}

function surveyEntry(row: DossierRow, input: DossierTrackingInput): DossierEntry {
  const mode = str(row.mode) as SurveyMode;
  const state = str(row.state) as SurveyState;
  const heading = str(row.title);
  const facts = [SURVEY_MODE_LABELS[mode] ?? '', SURVEY_STATE_LABELS[state] ?? '', row.closed_at ? `clos le ${day(row.closed_at)}` : ''].filter((f) => f !== '');
  return readable({ heading, facts }, () => {
    const questions = JSON.parse(str(row.questions)) as SurveyQuestion[];
    const asked = list('Questions', questions.map((q) => [q.field.label, conditionText(questions, q)].filter(Boolean).join(', posée ')));
    const intro = str(row.intro).trim() ? [str(row.intro)] : [];
    const head = { title: heading, closedOn: row.closed_at ? str(row.closed_at).slice(0, 10) : null, asOf: input.day };
    if (state === 'draft') return { texts: intro, tables: asked };
    if (mode === 'anonymous') {
      const kept = row.results ? SurveySummarySchema.safeParse(JSON.parse(str(row.results))) : null;
      return { texts: kept?.success ? [...intro, surveyMinutesText({ ...head, mode, summary: kept.data })] : [...intro, 'Aucun résultat dans cette archive.'], tables: asked };
    }
    const responses = input.responses
      .filter((r) => r.survey_id === row.id)
      .sort(by('created_at'))
      .map((r) => ({ respondentName: str(r.respondent_name), answers: JSON.parse(str(r.answers)) as Record<string, FieldValue> }));
    const summary = summarize(questions, answersByQuestion(questions, responses.map((r) => r.answers)), responses.length);
    return { texts: [...intro, surveyMinutesText({ ...head, mode: 'named', summary, questions, responses })], tables: asked };
  });
}

function runsheetEntry(row: DossierRow, input: DossierTrackingInput): DossierEntry {
  const steps = input.steps.filter((s) => s.runsheet_id === row.id).map((s) => toStep(s as unknown as StepRow));
  const sheet = toSheet(row as unknown as SheetRow, steps);
  return readable({ heading: sheet.title, facts: [] }, () => ({ facts: runsheetFacts(sheet, input.now), texts: sheet.notes ? [sheet.notes] : [], tables: runsheetTables(sheet, input.now) }));
}

export function dossierTracking(input: DossierTrackingInput): DossierTracking {
  const living = (rows: readonly DossierRow[]) => rows.filter((r) => (r.deleted_at ?? null) === null);
  const reports = living(input.reports);
  const surveys = living(input.surveys);
  const archived = (r: DossierRow) => (r.archived_at ? ['Archivée'] : []);
  return {
    analyses: [...input.analyses].sort(by('created_at')).map((r) => {
      const kind = str(r.kind);
      const facts = [isAnalysisKind(kind) ? ANALYSIS_KIND_LABELS[kind] : 'Analyse', `modifiée le ${day(r.updated_at)} par ${str(r.updated_by)}`, ...archived(r)];
      return readable({ heading: str(r.title), facts }, () => (isAnalysisKind(kind) ? analysisContent(kind, JSON.parse(str(r.data)), (id) => citedMatrix(input.analyses, id)) : { texts: [UNREADABLE] }));
    }),
    reports: [...reports].sort(by('report_date')).map((r) => ({
      heading: `Point du ${day(r.report_date)}`,
      facts: [isWeatherLevel(r.weather) ? weatherText(r.weather) : '', `par ${str(r.updated_by)}`].filter((f) => f !== ''),
      texts: str(r.weather_note).trim() ? [str(r.weather_note)] : [],
      tables: [],
    })),
    communications: [...input.communications].sort(by('created_at')).map((r) => ({
      heading: str(r.title),
      facts: [`Objet : ${str(r.subject) || 'aucun'}`, `modifiée le ${day(r.updated_at)} par ${str(r.updated_by)}`, ...archived(r)],
      texts: str(r.body).trim() ? [str(r.body)] : [],
      tables: [],
    })),
    surveys: [...surveys].sort(by('created_at')).map((r) => surveyEntry(r, input)),
    runsheets: [...input.runsheets].sort(by('start_at')).map((r) => runsheetEntry(r, input)),
    trashed: input.reports.length - reports.length + (input.surveys.length - surveys.length),
  };
}

const e = escapeXml;

function section(id: string, title: string, entries: readonly DossierEntry[], note?: string): string[] {
  if (entries.length === 0) return [];
  const out = [`<h2 id="${id}">${e(title)}</h2>`];
  for (const x of entries) {
    out.push(`<h3>${e(x.heading)}</h3>`, `<p>${e(x.facts.join(' · '))}</p>`);
    for (const t of x.texts) out.push(`<p class="texte">${e(t)}</p>`);
    for (const t of x.tables) {
      out.push(`<h4>${e(t.heading)}</h4>`, `<table><thead><tr>${t.columns.map((h) => `<th scope="col">${e(h)}</th>`).join('')}</tr></thead><tbody>`);
      for (const r of t.rows) out.push(`<tr>${r.map((v) => `<td>${e(v)}</td>`).join('')}</tr>`);
      out.push('</tbody></table>');
    }
  }
  if (note) out.push(`<p>${e(note)}</p>`);
  return out;
}

/** Parties de suivi de l'index ; une partie sans contenu n'est pas écrite. Tout texte est échappé. */
export function dossierTrackingHtml(t: DossierTracking): string {
  const out = [
    ...section('avancement', 'Points d’avancement', t.reports, 'Les éléments et les mesures gardés avec chaque point sont dans dossier.json.'),
    ...section('analyses', 'Analyses', t.analyses),
    ...section('communications', 'Communications', t.communications),
    ...section('sondages', 'Sondages', t.surveys),
    ...section('deroules', 'Déroulés heure par heure', t.runsheets),
  ];
  if (t.trashed > 0) out.push(`<p>${e(`${plural(t.trashed, 'point d’avancement ou sondage à la corbeille n’est pas montré', 'points d’avancement ou sondages à la corbeille ne sont pas montrés')} ici.`)}</p>`);
  return out.join('\n');
}
