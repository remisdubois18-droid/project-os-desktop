/**
 * Demandes, programmes et arbitrages du portefeuille (audit du 2026-12-11 : FUN-02 / US-030, FUN-03 / US-031, FUN-08 / US-033 ;
 * contrat : `src/core/contracts/api/portfolio-demand.ts`).
 *
 * - Demandes : saisies, qualifiées (notes sur les critères de priorité de l'espace, score recalculé à la lecture par
 *   `weighted-score`, jamais stocké), décidées par la personne (justification obligatoire, décision gardée telle quelle par
 *   la base), puis rattachées au projet créé pour elles (`convertRequest`, dans le lot de `projects.create`).
 * - Programmes : regroupements de projets ; un projet a au plus un programme et une direction (`portfolio_project_class`).
 * - Arbitrages : enregistrés une fois pour toutes (la base refuse toute modification), avec les priorités du moment et,
 *   si elle est jointe, la simulation de charge, figées dans `inputs`.
 *
 * Tout est propre à l'espace : rien ne voyage avec le fichier d'un projet. Chaque écriture est tracée à l'historique
 * (`record`) ; celles qui touchent un projet sont aussi inscrites à l'historique de ce projet.
 */
import type { ApiParams } from '../../../core/contracts/api';
import type {
  ArbitrationInputs,
  ArbitrationPriorityRow,
  ArbitrationSelection,
  PortfolioArbitration,
  PortfolioProgram,
  PortfolioPrograms,
  PortfolioRequest,
  PortfolioRequests,
  ProjectClassification,
  RequestDecision,
  RequestOutcome,
  RequestStatus,
  RequestUrgency,
} from '../../../core/contracts/api/portfolio-demand';
import { ABSENT_PROJECT, REQUEST_STATUS_LABELS } from '../../../core/contracts/api/portfolio-demand';
import type { WorkloadScenarioRequest } from '../../../core/contracts/api/portfolio';
import { PosError } from '../../../core/contracts/errors';
import { weightedScores } from '../../../core/domain/weighted-score';
import { isIsoDate } from '../../../core/domain/dates';
import { foldText } from '../../../core/domain/text';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import { uncountedCriteria } from '../../../core/portfolio/sharing';
import { arbitrationRef, requestRef } from '../../../core/portfolio/shared-rows';
import { portfolioPriorities, readCriteria, SCORE_EVENT_SUMMARY, SCORE_OPTIONS, teamCriteriaOf } from './priorities';
import type { PortfolioService } from './service';

/* ------------------------------------------------------------------ Règles affichées */

export const REQUEST_RULES: readonly string[] = [
  'Une demande se note sur les mêmes critères que les projets (vue « Priorités » du Portefeuille) : le score est une aide, jamais une décision.',
  'Score : somme des poids × valeurs des notes, divisée par la somme des poids, en pour cent ; une note manque sur un critère actif : pas de score.',
  'Chaque décision demande une justification et reste visible, même si la demande est reprise ensuite.',
  'Une réponse est en retard quand la date promise est passée et que rien n’est décidé ; reporter une demande est une décision.',
  'Une demande acceptée devient un projet : le lien entre la demande et le projet est gardé.',
];

/* ------------------------------------------------------------------ Lignes */

interface RequestRow {
  id: string;
  ref: string;
  title: string;
  requester: string;
  direction: string;
  sponsor: string;
  need: string;
  expected_result: string;
  constraints: string;
  desired_date: string | null;
  urgency: RequestUrgency;
  estimate: string;
  cost: number | null;
  currency: string;
  load_days: number | null;
  owner: string;
  answer_due: string | null;
  program_id: string | null;
  status: RequestStatus;
  project_id: string | null;
  converted_at: string | null;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
  rev: number;
}

interface ProgramRow {
  id: string;
  name: string;
  description: string;
  sponsor: string;
  owner: string;
  starts_on: string | null;
  ends_on: string | null;
  envelope: number | null;
  currency: string;
  rev: number;
  archived_at: string | null;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
}

interface ArbitrationRow {
  id: string;
  ref: string;
  title: string;
  decided_on: string;
  decision: string;
  rationale: string;
  inputs: string;
  created_at: string;
  created_by: string;
}

const EDITABLE: ReadonlySet<RequestStatus> = new Set(['new', 'qualifying', 'postponed']);
const DECIDABLE: ReadonlySet<RequestStatus> = new Set(['new', 'qualifying', 'postponed']);
const REOPENABLE: ReadonlySet<RequestStatus> = new Set(['accepted', 'simple', 'rejected', 'postponed']);

/** Devise d'une demande où l'on n'en a pas choisi, comme celle du budget d'un projet. */
const DEFAULT_CURRENCY = '€';

const nextSeq = (s: WorkspaceSession, table: 'portfolio_requests' | 'portfolio_arbitrations') => {
  // Un numéro démesuré, reçu d'un autre ordinateur, n'arrête pas la suite.
  let seq = (s.db.get<{ n: number | null }>(`SELECT MAX(seq) AS n FROM ${table} WHERE seq < 1000000`)?.n ?? 0) + 1;
  while (s.db.get(`SELECT 1 AS x FROM ${table} WHERE seq = ?`, seq)) seq++;
  return seq;
};

function requireRev(current: number, expected: number): void {
  if (current !== expected) throw new PosError('CONFLICT', 'Cette demande a été modifiée entre-temps. Rechargez-la puis recommencez.', { currentRev: current, expectedRev: expected });
}

/* ------------------------------------------------------------------ Demandes : lecture */

function requestRow(s: WorkspaceSession, id: string): RequestRow {
  const row = s.db.get<RequestRow>('SELECT * FROM portfolio_requests WHERE id = ?', id);
  if (!row) throw new PosError('NOT_FOUND', 'Demande introuvable.', { id });
  return row;
}

function decisionsOf(s: WorkspaceSession, ids: readonly string[]): Map<string, RequestDecision[]> {
  const out = new Map<string, RequestDecision[]>(ids.map((id) => [id, []]));
  for (let i = 0; i < ids.length; i += 400) {
    const chunk = ids.slice(i, i + 400);
    for (const r of s.db.all<{ id: string; request_id: string; outcome: RequestOutcome; note: string; decided_at: string; decided_by: string }>(
      `SELECT * FROM portfolio_request_decisions WHERE request_id IN (${chunk.map(() => '?').join(', ')}) ORDER BY decided_at, rowid`,
      ...chunk,
    ))
      out.get(r.request_id)!.push({ id: r.id, outcome: r.outcome, note: r.note, decidedAt: r.decided_at, decidedBy: r.decided_by });
  }
  return out;
}

function scoresOf(s: WorkspaceSession, ids: readonly string[]): Map<string, Record<string, number>> {
  const out = new Map<string, Record<string, number>>(ids.map((id) => [id, {}]));
  for (let i = 0; i < ids.length; i += 400) {
    const chunk = ids.slice(i, i + 400);
    for (const r of s.db.all<{ request_id: string; criterion_id: string; score: number }>(
      `SELECT request_id, criterion_id, score FROM portfolio_request_scores WHERE request_id IN (${chunk.map(() => '?').join(', ')})`,
      ...chunk,
    ))
      out.get(r.request_id)![r.criterion_id] = Number(r.score);
  }
  return out;
}

/** Nom de ces projets, pour ceux qui sont sur cet ordinateur. */
function projectNames(s: WorkspaceSession, ids: readonly string[]): Map<string, string> {
  const rows = s.db.all<{ id: string; name: string }>('SELECT id, name FROM projects WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify(ids));
  return new Map(rows.map((r) => [r.id, r.name]));
}

function toRequests(s: WorkspaceSession, rows: readonly RequestRow[]): PortfolioRequest[] {
  const ids = rows.map((r) => r.id);
  const scores = scoresOf(s, ids);
  const decisions = decisionsOf(s, ids);
  const active = readCriteria(s).filter((c) => c.archivedAt === null);
  const without = uncountedCriteria('request', active, teamCriteriaOf(s), scores);
  const computed = weightedScores(
    { criteria: active.map((c) => ({ key: c.id, weight: c.weight, direction: c.direction })), rows: ids.map((id) => ({ key: id, scores: scores.get(id)!, without: without(id) })) },
    SCORE_OPTIONS,
  );
  const byId = new Map(computed.rows.map((r) => [r.key, r]));
  const here = projectNames(s, rows.flatMap((r) => r.project_id ?? []));
  return rows.map((r) => {
    const w = byId.get(r.id);
    return {
      id: r.id,
      ref: r.ref,
      title: r.title,
      requester: r.requester,
      direction: r.direction,
      sponsor: r.sponsor,
      need: r.need,
      expectedResult: r.expected_result,
      constraints: r.constraints,
      desiredDate: r.desired_date,
      urgency: r.urgency,
      estimate: r.estimate,
      cost: r.cost,
      currency: r.currency,
      loadDays: r.load_days,
      owner: r.owner,
      answerBy: r.answer_due,
      programId: r.program_id,
      status: r.status,
      projectId: r.project_id,
      projectHere: r.project_id !== null && here.has(r.project_id),
      convertedAt: r.converted_at,
      scores: scores.get(r.id)!,
      score: w?.score ?? null,
      rated: w?.rated ?? 0,
      total: w?.total ?? active.length,
      decisions: decisions.get(r.id)!,
      createdAt: r.created_at,
      createdBy: r.created_by,
      updatedAt: r.updated_at,
      updatedBy: r.updated_by,
      rev: Number(r.rev),
    };
  });
}

export function getRequest(s: WorkspaceSession, id: string): PortfolioRequest {
  return toRequests(s, [requestRow(s, id)])[0]!;
}

export function listRequests(s: WorkspaceSession): PortfolioRequests {
  const rows = s.db.all<RequestRow>('SELECT * FROM portfolio_requests ORDER BY seq DESC');
  return { requests: toRequests(s, rows), criteria: readCriteria(s), rules: [...REQUEST_RULES] };
}

/* ------------------------------------------------------------------ Demandes : écritures */

type RequestInput = {
  title?: string | undefined;
  requester?: string | undefined;
  direction?: string | undefined;
  sponsor?: string | undefined;
  need?: string | undefined;
  expectedResult?: string | undefined;
  constraints?: string | undefined;
  desiredDate?: string | null | undefined;
  urgency?: RequestUrgency | undefined;
  estimate?: string | undefined;
  cost?: number | null | undefined;
  currency?: string | undefined;
  loadDays?: number | null | undefined;
  owner?: string | undefined;
  answerBy?: string | null | undefined;
  programId?: string | null | undefined;
};

/** Correspondance champ du contrat → colonne. */
const REQUEST_COLUMNS: Record<Exclude<keyof RequestInput, never>, keyof RequestRow> = {
  title: 'title',
  requester: 'requester',
  direction: 'direction',
  sponsor: 'sponsor',
  need: 'need',
  expectedResult: 'expected_result',
  constraints: 'constraints',
  desiredDate: 'desired_date',
  urgency: 'urgency',
  estimate: 'estimate',
  cost: 'cost',
  currency: 'currency',
  loadDays: 'load_days',
  owner: 'owner',
  answerBy: 'answer_due',
  programId: 'program_id',
};

export function assertProgram(s: WorkspaceSession, programId: string | null | undefined, allowArchived: boolean): void {
  if (programId === null || programId === undefined) return;
  const row = programRow(s, programId);
  if (!allowArchived && row.archived_at !== null) throw new PosError('VALIDATION', `Le programme « ${row.name} » est mis de côté : remettez-le pour y rattacher.`);
}

export function createRequest(s: WorkspaceSession, p: RequestInput & { title: string }): PortfolioRequest {
  return s.tx(() => {
    assertProgram(s, p.programId, false);
    const id = s.newEntityId();
    const seq = nextSeq(s, 'portfolio_requests');
    const ref = requestRef(seq);
    const at = s.now();
    const by = s.actor.name;
    s.db.run(
      `INSERT INTO portfolio_requests (id, ref, seq, title, requester, direction, sponsor, need, expected_result, constraints, desired_date, urgency, estimate, cost, currency, load_days, owner, answer_due, program_id,
         status, project_id, converted_at, created_at, created_by, updated_at, updated_by, rev)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', NULL, NULL, ?, ?, ?, ?, 1)`,
      id,
      ref,
      seq,
      p.title,
      p.requester ?? '',
      p.direction ?? '',
      p.sponsor ?? '',
      p.need ?? '',
      p.expectedResult ?? '',
      p.constraints ?? '',
      p.desiredDate ?? null,
      p.urgency ?? 'normal',
      p.estimate ?? '',
      p.cost ?? null,
      p.currency ?? DEFAULT_CURRENCY,
      p.loadDays ?? null,
      p.owner ?? '',
      p.answerBy ?? null,
      p.programId ?? null,
      at,
      by,
      at,
      by,
    );
    s.record({ projectId: null, entityKind: 'portfolio_request', entityId: id, action: 'portfolio.request_created', data: { summary: `Demande ${ref} « ${p.title} » reçue` } });
    return getRequest(s, id);
  });
}

export function updateRequest(s: WorkspaceSession, p: RequestInput & { id: string; rev: number }): PortfolioRequest {
  return s.tx(() => {
    const before = requestRow(s, p.id);
    requireRev(Number(before.rev), p.rev);
    if (!EDITABLE.has(before.status)) throw new PosError('FORBIDDEN', `Demande ${REQUEST_STATUS_LABELS[before.status].toLowerCase()} : reprenez-la en qualification pour la modifier.`);
    if (p.programId !== undefined && p.programId !== before.program_id) assertProgram(s, p.programId, false);
    const changes: { field: string; before: unknown; after: unknown }[] = [];
    const sets: string[] = [];
    const values: unknown[] = [];
    for (const [key, column] of Object.entries(REQUEST_COLUMNS) as [keyof RequestInput, keyof RequestRow][]) {
      const next = p[key];
      if (next === undefined || next === before[column]) continue;
      changes.push({ field: key, before: before[column], after: next });
      sets.push(`${column} = ?`);
      values.push(next);
    }
    if (changes.length === 0) return getRequest(s, p.id);
    s.db.run(`UPDATE portfolio_requests SET ${sets.join(', ')}, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?`, ...values, s.now(), s.actor.name, p.id);
    s.record({ projectId: null, entityKind: 'portfolio_request', entityId: p.id, action: 'portfolio.request_updated', changes, data: { summary: `Demande ${before.ref} modifiée` } });
    return getRequest(s, p.id);
  });
}

export function setRequestScore(s: WorkspaceSession, id: string, criterionId: string, score: number | null): PortfolioRequest {
  return s.tx(() => {
    const before = requestRow(s, id);
    if (!EDITABLE.has(before.status)) throw new PosError('FORBIDDEN', `Demande ${REQUEST_STATUS_LABELS[before.status].toLowerCase()} : reprenez-la en qualification pour la noter.`);
    const criterion = readCriteria(s).find((c) => c.id === criterionId);
    if (!criterion) throw new PosError('NOT_FOUND', 'Critère de priorité introuvable.');
    if (score !== null && criterion.archivedAt !== null) throw new PosError('VALIDATION', `Le critère « ${criterion.name} » est mis de côté : remettez-le pour noter.`);
    const prev = s.db.get<{ score: number }>('SELECT score FROM portfolio_request_scores WHERE request_id = ? AND criterion_id = ?', id, criterionId);
    const prevScore = prev ? Number(prev.score) : null;
    if (prevScore === score) return getRequest(s, id);
    const at = s.now();
    if (score === null) s.db.run('DELETE FROM portfolio_request_scores WHERE request_id = ? AND criterion_id = ?', id, criterionId);
    else
      s.db.run(
        `INSERT INTO portfolio_request_scores (request_id, criterion_id, score, updated_at, updated_by) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (request_id, criterion_id) DO UPDATE SET score = excluded.score, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
        id,
        criterionId,
        score,
        at,
        s.actor.name,
      );
    // Noter une demande reçue, c'est commencer sa qualification.
    const status = before.status === 'new' ? 'qualifying' : before.status;
    s.db.run('UPDATE portfolio_requests SET status = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', status, at, s.actor.name, id);
    s.record({
      projectId: null,
      entityKind: 'portfolio_request',
      entityId: id,
      action: 'portfolio.request_scored',
      changes: [{ field: `score.${criterion.name}`, before: prevScore, after: score }, ...(status !== before.status ? [{ field: 'status', before: before.status, after: status }] : [])],
      data: { summary: `Demande ${before.ref} : note « ${criterion.name} » ${score === null ? 'retirée' : `à ${score}`}` },
    });
    return getRequest(s, id);
  });
}

export function decideRequest(s: WorkspaceSession, p: { id: string; rev: number; outcome: RequestOutcome; note: string }): PortfolioRequest {
  return s.tx(() => {
    const before = requestRow(s, p.id);
    requireRev(Number(before.rev), p.rev);
    if (!DECIDABLE.has(before.status)) throw new PosError('FORBIDDEN', `Demande déjà ${REQUEST_STATUS_LABELS[before.status].toLowerCase()} : reprenez-la en qualification pour décider à nouveau.`);
    if (p.outcome === before.status) throw new PosError('VALIDATION', `La demande est déjà ${REQUEST_STATUS_LABELS[before.status].toLowerCase()}.`);
    const at = s.now();
    const by = s.actor.name;
    const decisionId = s.newEntityId();
    s.db.run('INSERT INTO portfolio_request_decisions (id, request_id, outcome, note, decided_at, decided_by) VALUES (?, ?, ?, ?, ?, ?)', decisionId, p.id, p.outcome, p.note, at, by);
    s.db.run('UPDATE portfolio_requests SET status = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', p.outcome, at, by, p.id);
    s.record({
      projectId: null,
      entityKind: 'portfolio_request',
      entityId: p.id,
      action: 'portfolio.request_decided',
      changes: [{ field: 'status', before: before.status, after: p.outcome }],
      data: { summary: `Demande ${before.ref} : ${REQUEST_STATUS_LABELS[p.outcome].toLowerCase()}`, decisionId, note: p.note },
    });
    return getRequest(s, p.id);
  });
}

export function startQualification(s: WorkspaceSession, id: string, rev: number): PortfolioRequest {
  return s.tx(() => {
    const before = requestRow(s, id);
    requireRev(Number(before.rev), rev);
    if (before.status !== 'new') throw new PosError('FORBIDDEN', `Seule une demande reçue passe en qualification (celle-ci est ${REQUEST_STATUS_LABELS[before.status].toLowerCase()}).`);
    s.db.run(`UPDATE portfolio_requests SET status = 'qualifying', updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?`, s.now(), s.actor.name, id);
    s.record({
      projectId: null,
      entityKind: 'portfolio_request',
      entityId: id,
      action: 'portfolio.request_qualifying',
      changes: [{ field: 'status', before: before.status, after: 'qualifying' }],
      data: { summary: `Demande ${before.ref} en qualification` },
    });
    return getRequest(s, id);
  });
}

export function reopenRequest(s: WorkspaceSession, id: string, rev: number): PortfolioRequest {
  return s.tx(() => {
    const before = requestRow(s, id);
    requireRev(Number(before.rev), rev);
    if (before.status === 'converted') throw new PosError('FORBIDDEN', 'Cette demande est devenue un projet : elle ne se reprend pas.');
    if (!REOPENABLE.has(before.status)) return getRequest(s, id);
    s.db.run(`UPDATE portfolio_requests SET status = 'qualifying', updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?`, s.now(), s.actor.name, id);
    s.record({
      projectId: null,
      entityKind: 'portfolio_request',
      entityId: id,
      action: 'portfolio.request_reopened',
      changes: [{ field: 'status', before: before.status, after: 'qualifying' }],
      data: { summary: `Demande ${before.ref} reprise en qualification` },
    });
    return getRequest(s, id);
  });
}

export function convertRequest(s: WorkspaceSession, p: { id: string; rev: number; projectId: string }): PortfolioRequest {
  return s.tx(() => {
    const before = requestRow(s, p.id);
    requireRev(Number(before.rev), p.rev);
    if (before.status !== 'accepted') throw new PosError('FORBIDDEN', `Seule une demande acceptée devient un projet (celle-ci est ${REQUEST_STATUS_LABELS[before.status].toLowerCase()}).`);
    const project = s.projects.get(p.projectId);
    s.projects.assertWritable(project);
    const taken = s.db.get<{ ref: string }>('SELECT ref FROM portfolio_requests WHERE project_id = ?', project.id);
    if (taken) throw new PosError('CONFLICT', `Ce projet est déjà issu de la demande ${taken.ref}.`);
    const at = s.now();
    const by = s.actor.name;
    s.db.run(`UPDATE portfolio_requests SET status = 'converted', project_id = ?, converted_at = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?`, project.id, at, at, by, p.id);
    // Le projet reçoit le programme et la direction de la demande, s'il n'est pas déjà classé.
    const classed = s.db.get<{ project_id: string }>('SELECT project_id FROM portfolio_project_class WHERE project_id = ?', project.id);
    const direction = before.direction.trim() || null;
    if (!classed && (before.program_id !== null || direction !== null)) {
      s.db.run('INSERT INTO portfolio_project_class (project_id, program_id, direction, updated_at, updated_by) VALUES (?, ?, ?, ?, ?)', project.id, before.program_id, direction, at, by);
    }
    s.record({
      projectId: null,
      entityKind: 'portfolio_request',
      entityId: p.id,
      action: 'portfolio.request_converted',
      changes: [
        { field: 'status', before: before.status, after: 'converted' },
        { field: 'projectId', before: null, after: project.id },
      ],
      data: { summary: `Demande ${before.ref} devenue le projet « ${project.name} »` },
    });
    // Ses notes le suivent, sur les mêmes critères ; une note déjà donnée au projet reste la sienne.
    const scored = s.db.run(
      `INSERT INTO portfolio_scores (project_id, criterion_id, score, updated_at, updated_by)
       SELECT ?, criterion_id, score, ?, ? FROM portfolio_request_scores WHERE request_id = ?
       ON CONFLICT (project_id, criterion_id) DO NOTHING`,
      project.id, at, by, p.id,
    ).changes;
    if (scored > 0) s.record({ projectId: project.id, entityKind: 'portfolio_priority', entityId: project.id, action: 'portfolio.score_set', data: { summary: SCORE_EVENT_SUMMARY } });
    s.record({
      projectId: project.id,
      entityKind: 'project',
      entityId: project.id,
      action: 'portfolio.project_from_request',
      data: { summary: `Projet issu de la demande ${before.ref} « ${before.title} »`, requestId: p.id },
    });
    return getRequest(s, p.id);
  });
}

/** Demande dont un projet est issu (onglet du projet, fiche du portefeuille). */
export function requestOfProject(s: WorkspaceSession, projectId: string): PortfolioRequest | null {
  const row = s.db.get<RequestRow>('SELECT * FROM portfolio_requests WHERE project_id = ?', projectId);
  return row ? toRequests(s, [row])[0]! : null;
}

/* ------------------------------------------------------------------ Programmes */

function programRow(s: WorkspaceSession, id: string): ProgramRow {
  const row = s.db.get<ProgramRow>('SELECT * FROM portfolio_programs WHERE id = ?', id);
  if (!row) throw new PosError('NOT_FOUND', 'Programme introuvable.', { id });
  return row;
}

function toProgram(r: ProgramRow, projectIds: string[]): PortfolioProgram {
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    sponsor: r.sponsor,
    owner: r.owner,
    startsOn: r.starts_on,
    endsOn: r.ends_on,
    envelope: r.envelope,
    currency: r.currency,
    rev: Number(r.rev),
    archivedAt: r.archived_at,
    projectIds,
    createdAt: r.created_at,
    createdBy: r.created_by,
    updatedAt: r.updated_at,
    updatedBy: r.updated_by,
  };
}

function assertUniqueProgramName(s: WorkspaceSession, name: string, exceptId: string | null): void {
  const folded = foldText(name);
  const clash = s.db.all<{ id: string; name: string }>('SELECT id, name FROM portfolio_programs WHERE archived_at IS NULL').some((r) => r.id !== exceptId && foldText(r.name) === folded);
  if (clash) throw new PosError('VALIDATION', `Un programme actif porte déjà le nom « ${name} ».`);
}

function checkProgramDates(from: string | null, to: string | null): void {
  for (const d of [from, to]) if (d !== null && !isIsoDate(d)) throw new PosError('VALIDATION', 'Dates du programme : cette date n’existe pas.');
  if (from && to && from > to) throw new PosError('VALIDATION', 'La fin du programme vient avant son début.');
}

function readClassifications(s: WorkspaceSession): ProjectClassification[] {
  return s.db
    .all<{ project_id: string; program_id: string | null; direction: string | null }>('SELECT project_id, program_id, direction FROM portfolio_project_class ORDER BY project_id')
    .map((r) => ({ projectId: r.project_id, programId: r.program_id, direction: r.direction }));
}

function programOf(s: WorkspaceSession, id: string): PortfolioProgram {
  const ids = s.db.all<{ project_id: string }>('SELECT project_id FROM portfolio_project_class WHERE program_id = ? ORDER BY project_id', id).map((r) => r.project_id);
  return toProgram(programRow(s, id), ids);
}

export function listPrograms(s: WorkspaceSession): PortfolioPrograms {
  const classes = readClassifications(s);
  const programs = s.db.all<ProgramRow>('SELECT * FROM portfolio_programs ORDER BY (archived_at IS NOT NULL), name COLLATE NOCASE, id').map((r) =>
    toProgram(
      r,
      classes.filter((c) => c.programId === r.id).map((c) => c.projectId),
    ),
  );
  const names = [
    ...classes.map((c) => c.direction),
    ...s.db.all<{ direction: string }>(`SELECT DISTINCT direction FROM portfolio_requests WHERE direction <> ''`).map((r) => r.direction),
  ].filter((d): d is string => !!d && d.trim() !== '');
  const byFold = new Map<string, string>();
  for (const d of names) if (!byFold.has(foldText(d))) byFold.set(foldText(d), d);
  const directions = [...byFold.values()].sort((a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' }));
  return { programs, classifications: classes, directions };
}

/** Colonnes d'un programme et le champ du contrat qui les remplit. */
const PROGRAM_COLUMNS = { name: 'name', description: 'description', sponsor: 'sponsor', owner: 'owner', startsOn: 'starts_on', endsOn: 'ends_on', envelope: 'envelope', currency: 'currency' } as const;
type ProgramField = keyof typeof PROGRAM_COLUMNS;
const PROGRAM_FIELDS = Object.keys(PROGRAM_COLUMNS) as ProgramField[];
const NEW_PROGRAM: Record<ProgramField, string | number | null> = { name: '', description: '', sponsor: '', owner: '', startsOn: null, endsOn: null, envelope: null, currency: '€' };

export function saveProgram(s: WorkspaceSession, p: ApiParams<'portfolio.saveProgram'>): PortfolioProgram {
  return s.tx(() => {
    const at = s.now();
    const by = s.actor.name;
    if (p.id !== undefined) {
      const before = programRow(s, p.id);
      if (p.rev !== undefined && p.rev !== Number(before.rev)) throw new PosError('CONFLICT', 'Ce programme a été modifié entre-temps. Rechargez-le puis recommencez.', { currentRev: Number(before.rev), expectedRev: p.rev });
      const changes = PROGRAM_FIELDS.map((field) => ({ field, before: before[PROGRAM_COLUMNS[field]], after: p[field] === undefined ? before[PROGRAM_COLUMNS[field]] : p[field] })).filter((c) => c.before !== c.after);
      if (changes.length === 0) return programOf(s, before.id);
      checkProgramDates(p.startsOn === undefined ? before.starts_on : p.startsOn, p.endsOn === undefined ? before.ends_on : p.endsOn);
      if (before.archived_at === null && p.name !== before.name) assertUniqueProgramName(s, p.name, before.id);
      s.db.run(
        `UPDATE portfolio_programs SET ${changes.map((c) => `${PROGRAM_COLUMNS[c.field]} = ?`).join(', ')}, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?`,
        ...changes.map((c) => c.after),
        at,
        by,
        before.id,
      );
      s.record({ projectId: null, entityKind: 'portfolio_program', entityId: before.id, action: 'portfolio.program_saved', changes, data: { summary: `Programme « ${p.name} » modifié` } });
      return programOf(s, before.id);
    }
    assertUniqueProgramName(s, p.name, null);
    const id = s.newEntityId();
    checkProgramDates(p.startsOn ?? null, p.endsOn ?? null);
    s.db.run(
      `INSERT INTO portfolio_programs (id, ${PROGRAM_FIELDS.map((f) => PROGRAM_COLUMNS[f]).join(', ')}, archived_at, archived_by, created_at, created_by, updated_at, updated_by) VALUES (?, ${PROGRAM_FIELDS.map(() => '?').join(', ')}, NULL, NULL, ?, ?, ?, ?)`,
      id,
      ...PROGRAM_FIELDS.map((f) => p[f] ?? NEW_PROGRAM[f]),
      at,
      by,
      at,
      by,
    );
    s.record({ projectId: null, entityKind: 'portfolio_program', entityId: id, action: 'portfolio.program_created', data: { summary: `Programme « ${p.name} » créé` } });
    return programOf(s, id);
  });
}

export function archiveProgram(s: WorkspaceSession, id: string, archived: boolean): PortfolioProgram {
  return s.tx(() => {
    const before = programRow(s, id);
    if ((before.archived_at !== null) === archived) return programOf(s, id);
    if (!archived) assertUniqueProgramName(s, before.name, before.id);
    const at = s.now();
    const by = s.actor.name;
    s.db.run('UPDATE portfolio_programs SET archived_at = ?, archived_by = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', archived ? at : null, archived ? by : null, at, by, id);
    s.record({
      projectId: null,
      entityKind: 'portfolio_program',
      entityId: id,
      action: archived ? 'portfolio.program_archived' : 'portfolio.program_restored',
      changes: [{ field: 'archived', before: !archived, after: archived }],
      data: { summary: archived ? `Programme « ${before.name} » mis de côté` : `Programme « ${before.name} » remis` },
    });
    return programOf(s, id);
  });
}

export function classifyProject(s: WorkspaceSession, p: { projectId: string; programId: string | null; direction: string | null }): ProjectClassification {
  return s.tx(() => {
    const project = s.projects.get(p.projectId);
    // Le classement s'inscrit à l'historique du projet : un projet prêté ou donné demande l'accord de la personne (F3B).
    s.projects.assertLentConfirmed(project);
    const direction = p.direction?.trim() || null;
    const before = s.db.get<{ program_id: string | null; direction: string | null }>('SELECT program_id, direction FROM portfolio_project_class WHERE project_id = ?', project.id);
    const prev = { programId: before?.program_id ?? null, direction: before?.direction ?? null };
    if (prev.programId === p.programId && prev.direction === direction) return { projectId: project.id, ...prev };
    if (p.programId !== prev.programId) assertProgram(s, p.programId, false);
    if (p.programId === null && direction === null) s.db.run('DELETE FROM portfolio_project_class WHERE project_id = ?', project.id);
    else
      s.db.run(
        `INSERT INTO portfolio_project_class (project_id, program_id, direction, updated_at, updated_by) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (project_id) DO UPDATE SET program_id = excluded.program_id, direction = excluded.direction, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
        project.id,
        p.programId,
        direction,
        s.now(),
        s.actor.name,
      );
    const name = (id: string | null) => (id ? programRow(s, id).name : null);
    const changes = [
      { field: 'program', before: name(prev.programId), after: name(p.programId) },
      { field: 'direction', before: prev.direction, after: direction },
    ].filter((c) => c.before !== c.after);
    s.record({ projectId: project.id, entityKind: 'project', entityId: project.id, action: 'portfolio.project_classified', changes, data: { summary: 'Programme ou direction du projet modifié' } });
    return { projectId: project.id, programId: p.programId, direction };
  });
}

/** Programme et direction de chaque projet classé (synthèse du portefeuille). */
export function classificationMap(s: WorkspaceSession): Map<string, { program: { id: string; name: string } | null; direction: string | null }> {
  const rows = s.db.all<{ project_id: string; program_id: string | null; program_name: string | null; direction: string | null }>(
    `SELECT c.project_id, c.program_id, p.name AS program_name, c.direction FROM portfolio_project_class c LEFT JOIN portfolio_programs p ON p.id = c.program_id`,
  );
  return new Map(rows.map((r) => [r.project_id, { program: r.program_id ? { id: r.program_id, name: r.program_name ?? '' } : null, direction: r.direction }]));
}

/* ------------------------------------------------------------------ Arbitrages */

function toArbitration(s: WorkspaceSession, r: ArbitrationRow): PortfolioArbitration {
  const inputs = parseJson<ArbitrationInputs>(r.inputs, { at: r.created_at, criteria: [], priorities: [], workload: null });
  const cited = s.db.all<{ project_id: string; note: string }>('SELECT project_id, note FROM portfolio_arbitration_projects WHERE arbitration_id = ? ORDER BY position', r.id);
  const names = projectNames(s, cited.map((x) => x.project_id));
  // Un projet absent d'ici garde le nom relevé le jour de l'arbitrage.
  const then = (id: string) => inputs.priorities.find((p) => p.projectId === id)?.name ?? inputs.selection?.outcome.rows.find((x) => x.kind === 'project' && x.id === id)?.name;
  return {
    id: r.id,
    ref: r.ref,
    title: r.title,
    decidedOn: r.decided_on,
    decision: r.decision,
    rationale: r.rationale,
    projects: cited.map((x) => ({ projectId: x.project_id, name: names.get(x.project_id) ?? then(x.project_id) ?? ABSENT_PROJECT, note: x.note, here: names.has(x.project_id) })),
    inputs,
    createdAt: r.created_at,
    createdBy: r.created_by,
  };
}

export function listArbitrations(s: WorkspaceSession, projectId?: string): PortfolioArbitration[] {
  const rows = projectId
    ? s.db.all<ArbitrationRow>(
        `SELECT a.* FROM portfolio_arbitrations a WHERE EXISTS (SELECT 1 FROM portfolio_arbitration_projects x WHERE x.arbitration_id = a.id AND x.project_id = ?) ORDER BY a.decided_on DESC, a.seq DESC`,
        projectId,
      )
    : s.db.all<ArbitrationRow>('SELECT * FROM portfolio_arbitrations ORDER BY decided_on DESC, seq DESC');
  return rows.map((r) => toArbitration(s, r));
}

/** Données d'entrée figées : critères actifs, priorités des projets actifs (avec programme et direction), simulation de charge jointe. */
function snapshotInputs(
  s: WorkspaceSession,
  svc: PortfolioService,
  workload: { period: 'week' | 'month'; includeClosed?: boolean | undefined; scenario: WorkloadScenarioRequest } | undefined,
  includeClosed: boolean,
  selection: ArbitrationSelection | null,
): ArbitrationInputs {
  const prio = portfolioPriorities(s, svc, includeClosed);
  const classes = classificationMap(s);
  const priorities: ArbitrationPriorityRow[] = prio.rows.map((r) => {
    const c = classes.get(r.projectId);
    return { projectId: r.projectId, code: r.code, name: r.name, program: c?.program?.name ?? null, direction: c?.direction ?? null, score: r.score, rank: r.rank, scores: r.scores };
  });
  // La simulation jointe est recalculée avec les mêmes réglages que l'écran qui l'a montrée (projets clos compris ou non).
  const scenario = workload ? (svc.workload(workload.period, workload.includeClosed === true, workload.scenario).scenario ?? null) : null;
  if (workload && !scenario) throw new PosError('VALIDATION', 'La simulation de charge ne peut plus être recalculée : rouvrez-la puis recommencez. Rien n’a été enregistré.');
  return {
    at: s.now(),
    criteria: prio.criteria.filter((c) => c.archivedAt === null).map((c) => ({ id: c.id, name: c.name, weight: c.weight, direction: c.direction })),
    priorities,
    workload: workload && scenario ? { period: workload.period, result: scenario } : null,
    ...(selection ? { selection } : {}),
  };
}

export function recordArbitration(
  s: WorkspaceSession,
  svc: PortfolioService,
  p: {
    title: string;
    decidedOn: string;
    decision: string;
    rationale?: string | undefined;
    projects: { projectId: string; note?: string | undefined }[];
    workload?: { period: 'week' | 'month'; includeClosed?: boolean | undefined; scenario: WorkloadScenarioRequest } | undefined;
  },
  /** Essai de choix joint, déjà relevé (`selections.ts`). */
  selection: ArbitrationSelection | null = null,
): PortfolioArbitration {
  // Données d'entrée relevées avant la transaction d'écriture (lecture seule ; les autres appels attendent leur tour, lot compris).
  // Les priorités figées couvrent aussi les projets clos dès qu'un projet cité est clos, ou que la simulation jointe les compte.
  const cited = p.projects.map((x) => s.projects.get(x.projectId));
  const includeClosed = p.workload?.includeClosed === true || cited.some((x) => x.status !== 'active');
  const inputs = snapshotInputs(s, svc, p.workload, includeClosed, selection);
  return s.tx(() => {
    const projects = p.projects.map((x) => ({ project: s.projects.get(x.projectId), note: x.note?.trim() ?? '' }));
    // L'arbitrage s'inscrit à l'historique de chaque projet cité : même garde qu'une écriture de projet prêté ou donné (F3B).
    for (const x of projects) s.projects.assertLentConfirmed(x.project);
    const id = s.newEntityId();
    const seq = nextSeq(s, 'portfolio_arbitrations');
    const ref = arbitrationRef(seq);
    const at = s.now();
    const by = s.actor.name;
    s.db.run(
      `INSERT INTO portfolio_arbitrations (id, ref, seq, title, decided_on, decision, rationale, inputs, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      ref,
      seq,
      p.title,
      p.decidedOn,
      p.decision,
      p.rationale ?? '',
      JSON.stringify(inputs),
      at,
      by,
    );
    projects.forEach((x, i) => s.db.run('INSERT INTO portfolio_arbitration_projects (arbitration_id, project_id, position, note) VALUES (?, ?, ?, ?)', id, x.project.id, i, x.note));
    s.record({ projectId: null, entityKind: 'portfolio_arbitration', entityId: id, action: 'portfolio.arbitration_recorded', data: { summary: `Arbitrage ${ref} « ${p.title} » enregistré` } });
    for (const x of projects)
      s.record({
        projectId: x.project.id,
        entityKind: 'project',
        entityId: x.project.id,
        action: 'portfolio.arbitration_recorded',
        data: { summary: `Arbitrage ${ref} « ${p.title} »${x.note ? ` : ${x.note}` : ''}`, arbitrationId: id },
      });
    return toArbitration(s, s.db.get<ArbitrationRow>('SELECT * FROM portfolio_arbitrations WHERE id = ?', id)!);
  });
}

