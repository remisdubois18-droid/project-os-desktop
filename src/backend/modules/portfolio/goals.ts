/** Objectifs du portefeuille (D-578) : enregistrement seul. L'état d'un objectif se calcule à la lecture (`core/portfolio/goals.ts`). */
import { GOAL_MEASURES_MAX, GOALS_MAX, type GoalFields, type GoalMeasure, type PortfolioGoal } from '../../../core/contracts/api/portfolio-goals';
import { PosError } from '../../../core/contracts/errors';
import { isIsoDate, formatDateFr } from '../../../core/domain/dates';
import { goalValue } from '../../../core/portfolio/goals';
import type { WorkspaceSession } from '../../workspace/session';
import { assertProgram } from './demand';

interface GoalRow {
  id: string;
  program_id: string | null;
  title: string;
  owner: string;
  kind: 'number' | 'fact';
  unit: string;
  start_value: number;
  target_value: number;
  starts_on: string | null;
  due_on: string | null;
  archived_at: string | null;
  updated_at: string;
  updated_by: string;
  rev: number;
}

function goalRow(s: WorkspaceSession, id: string): GoalRow {
  const row = s.db.get<GoalRow>('SELECT * FROM portfolio_goals WHERE id = ?', id);
  if (!row) throw new PosError('NOT_FOUND', 'Objectif introuvable.', { id });
  return row;
}

const toGoal = (r: GoalRow, projectIds: string[], measures: GoalMeasure[]): PortfolioGoal => ({
  id: r.id,
  programId: r.program_id,
  title: r.title,
  owner: r.owner,
  kind: r.kind,
  unit: r.unit,
  start: r.start_value,
  target: r.target_value,
  startsOn: r.starts_on,
  dueOn: r.due_on,
  projectIds,
  measures,
  archivedAt: r.archived_at,
  updatedAt: r.updated_at,
  updatedBy: r.updated_by,
  rev: Number(r.rev),
});

const projectsOf = (s: WorkspaceSession, id: string) => s.db.all<{ project_id: string }>('SELECT project_id FROM portfolio_goal_projects WHERE goal_id = ? ORDER BY project_id', id).map((x) => x.project_id);
const measuresOf = (s: WorkspaceSession, id: string) => s.db.all<GoalMeasure>('SELECT measured_on AS "on", value, note FROM portfolio_goal_measures WHERE goal_id = ? ORDER BY measured_on', id);
const goalOf = (s: WorkspaceSession, id: string) => toGoal(goalRow(s, id), projectsOf(s, id), measuresOf(s, id));

export function listGoals(s: WorkspaceSession): PortfolioGoal[] {
  const by = <T extends { goal_id: string }>(rows: T[]) => {
    const map = new Map<string, T[]>();
    for (const r of rows) map.set(r.goal_id, [...(map.get(r.goal_id) ?? []), r]);
    return map;
  };
  const projects = by(s.db.all<{ goal_id: string; project_id: string }>('SELECT goal_id, project_id FROM portfolio_goal_projects ORDER BY project_id'));
  const measures = by(s.db.all<GoalMeasure & { goal_id: string }>('SELECT goal_id, measured_on AS "on", value, note FROM portfolio_goal_measures ORDER BY measured_on'));
  return s.db
    .all<GoalRow>('SELECT * FROM portfolio_goals ORDER BY created_at, id')
    .map((r) => toGoal(r, (projects.get(r.id) ?? []).map((x) => x.project_id), (measures.get(r.id) ?? []).map(({ on, value, note }) => ({ on, value, note }))));
}

const checkDate = (label: string, value: string | null) => {
  if (value !== null && !isIsoDate(value)) throw new PosError('VALIDATION', `${label} : cette date n’existe pas.`);
};

function setProjects(s: WorkspaceSession, id: string, projectIds: readonly string[]): void {
  s.db.run('DELETE FROM portfolio_goal_projects WHERE goal_id = ?', id);
  for (const p of projectIds) s.db.run('INSERT INTO portfolio_goal_projects (goal_id, project_id) VALUES (?, ?)', id, p);
}

export function saveGoal(s: WorkspaceSession, p: GoalFields & { id?: string | undefined; rev?: number | undefined }): PortfolioGoal {
  return s.tx(() => {
    checkDate('Début', p.startsOn);
    checkDate('Échéance', p.dueOn);
    const before = p.id === undefined ? null : goalOf(s, p.id);
    if (before && p.rev !== before.rev) throw new PosError('CONFLICT', 'Cet objectif a été modifié entre-temps. Rechargez-le puis recommencez.', { currentRev: before.rev, expectedRev: p.rev ?? null });
    if (before && before.archivedAt !== null) throw new PosError('FORBIDDEN', 'Cet objectif est mis de côté : remettez-le pour le modifier.');
    if (p.programId !== (before?.programId ?? null)) assertProgram(s, p.programId, false);
    for (const id of p.projectIds) {
      if (before?.projectIds.includes(id)) continue;
      if (s.projects.get(id).deletedAt) throw new PosError('VALIDATION', 'Ce projet est dans la corbeille : restaurez-le pour le citer.');
    }
    // Un fait se constate : ni unité, ni valeurs à régler.
    const [unit, start, target] = p.kind === 'fact' ? ['', 0, 1] : [p.unit, p.start, p.target];
    if (before && before.kind !== p.kind && before.measures.length > 0) throw new PosError('VALIDATION', 'Cet objectif a déjà des mesures : retirez-les avant de changer la façon de le mesurer.');
    const at = s.now();
    const by = s.actor.name;
    const values = [p.programId, p.title, p.owner, p.kind, unit, start, target, p.startsOn, p.dueOn];
    if (!before) {
      const n = s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM portfolio_goals WHERE archived_at IS NULL')!.n;
      if (n >= GOALS_MAX) throw new PosError('VALIDATION', `Au plus ${GOALS_MAX} objectifs : mettez-en d’abord un de côté.`);
      const id = s.newEntityId();
      s.db.run(
        `INSERT INTO portfolio_goals (id, program_id, title, owner, kind, unit, start_value, target_value, starts_on, due_on, archived_at, created_at, created_by, updated_at, updated_by, rev)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, 1)`,
        id, ...values, at, by, at, by,
      );
      setProjects(s, id, p.projectIds);
      s.record({ projectId: null, entityKind: 'portfolio_goal', entityId: id, action: 'portfolio.goal_created', data: { summary: `Objectif « ${p.title} » créé` } });
      return goalOf(s, id);
    }
    s.db.run(
      `UPDATE portfolio_goals SET program_id = ?, title = ?, owner = ?, kind = ?, unit = ?, start_value = ?, target_value = ?, starts_on = ?, due_on = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?`,
      ...values, at, by, before.id,
    );
    setProjects(s, before.id, p.projectIds);
    const programName = (id: string | null) => (id === null ? null : (s.db.get<{ name: string }>('SELECT name FROM portfolio_programs WHERE id = ?', id)?.name ?? null));
    const projectNames = (ids: readonly string[]) => ids.map((x) => s.projects.get(x).name).sort((a, b) => a.localeCompare(b, 'fr')).join(', ');
    const changes = [
      { field: 'title', before: before.title, after: p.title },
      { field: 'target', before: goalValue(before, before.target), after: goalValue({ kind: p.kind, unit }, target) },
      { field: 'dueOn', before: before.dueOn, after: p.dueOn },
      { field: 'owner', before: before.owner, after: p.owner },
      { field: 'startsOn', before: before.startsOn, after: p.startsOn },
      { field: 'start', before: goalValue(before, before.start), after: goalValue({ kind: p.kind, unit }, start) },
      { field: 'program', before: programName(before.programId), after: programName(p.programId) },
      { field: 'projects', before: projectNames(before.projectIds), after: projectNames(p.projectIds) },
    ].filter((c) => c.before !== c.after);
    s.record({ projectId: null, entityKind: 'portfolio_goal', entityId: before.id, action: 'portfolio.goal_updated', changes, data: { summary: `Objectif « ${p.title} » modifié` } });
    return goalOf(s, before.id);
  });
}

export function measureGoal(s: WorkspaceSession, p: { id: string; on: string; value: number | null; note?: string | undefined }): PortfolioGoal {
  return s.tx(() => {
    checkDate('Date de la mesure', p.on);
    const before = goalOf(s, p.id);
    if (before.archivedAt !== null) throw new PosError('FORBIDDEN', 'Cet objectif est mis de côté : remettez-le pour le mesurer.');
    if (before.kind === 'fact' && p.value !== null && p.value !== 0 && p.value !== 1) throw new PosError('VALIDATION', 'Cet objectif se constate par oui ou non.');
    const old = before.measures.find((m) => m.on === p.on);
    if (p.value === null && !old) return before;
    if (!old && before.measures.length >= GOAL_MEASURES_MAX) throw new PosError('VALIDATION', `Au plus ${GOAL_MEASURES_MAX} mesures pour un objectif.`);
    if (p.value === null) s.db.run('DELETE FROM portfolio_goal_measures WHERE goal_id = ? AND measured_on = ?', p.id, p.on);
    else
      s.db.run(
        `INSERT INTO portfolio_goal_measures (goal_id, measured_on, value, note) VALUES (?, ?, ?, ?)
         ON CONFLICT (goal_id, measured_on) DO UPDATE SET value = excluded.value, note = excluded.note`,
        p.id, p.on, p.value, p.note ?? old?.note ?? '',
      );
    s.db.run('UPDATE portfolio_goals SET updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', s.now(), s.actor.name, p.id);
    s.record({
      projectId: null,
      entityKind: 'portfolio_goal',
      entityId: p.id,
      action: 'portfolio.goal_measured',
      changes: [{ field: 'value', before: old ? goalValue(before, old.value) : null, after: p.value === null ? null : goalValue(before, p.value) }],
      data: { summary: `Objectif « ${before.title} » : mesure du ${formatDateFr(p.on)} ${p.value === null ? 'retirée' : 'saisie'}` },
    });
    return goalOf(s, p.id);
  });
}

export function archiveGoal(s: WorkspaceSession, id: string, archived: boolean): PortfolioGoal {
  return s.tx(() => {
    const before = goalRow(s, id);
    if ((before.archived_at !== null) === archived) return goalOf(s, id);
    const at = s.now();
    s.db.run('UPDATE portfolio_goals SET archived_at = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', archived ? at : null, at, s.actor.name, id);
    s.record({ projectId: null, entityKind: 'portfolio_goal', entityId: id, action: archived ? 'portfolio.goal_archived' : 'portfolio.goal_restored', data: { summary: `Objectif « ${before.title} » ${archived ? 'mis de côté' : 'remis'}` } });
    return goalOf(s, id);
  });
}
