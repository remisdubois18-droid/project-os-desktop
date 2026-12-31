/** Objectifs du portefeuille (D-578) : enregistrement seul. L'état d'un objectif se calcule à la lecture (`core/portfolio/goals.ts`). */
import { ABSENT_PROJECT } from '../../../core/contracts/api/portfolio-demand';
import { GOAL_MEASURES_MAX, GOALS_MAX, type GoalFields, type GoalGain, type GoalMeasure, type PortfolioGoal } from '../../../core/contracts/api/portfolio-goals';
import { PosError } from '../../../core/contracts/errors';
import { isIsoDate, formatDateFr } from '../../../core/domain/dates';
import { pushTo } from '../../../core/domain/grouping';
import { gainText, goalValue, isFactValue } from '../../../core/portfolio/goals';
import type { WorkspaceSession } from '../../workspace/session';
import { assertProgram } from './demand';

interface GoalRow {
  id: string;
  program_id: string | null;
  title: string;
  owner: string;
  kind: 'number' | 'fact';
  source: 'measures' | 'projects';
  unit: string;
  gain_planned: number | null;
  gain_unit: string;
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

const toGoal = (r: GoalRow, projectIds: string[], measures: GoalMeasure[], gains: GoalGain[]): PortfolioGoal => ({
  id: r.id,
  programId: r.program_id,
  title: r.title,
  owner: r.owner,
  kind: r.kind,
  source: r.source,
  unit: r.unit,
  start: r.start_value,
  target: r.target_value,
  startsOn: r.starts_on,
  dueOn: r.due_on,
  projectIds,
  measures,
  gainPlanned: r.gain_planned,
  gainUnit: r.gain_unit,
  gains,
  archivedAt: r.archived_at,
  updatedAt: r.updated_at,
  updatedBy: r.updated_by,
  rev: Number(r.rev),
});

const projectsOf = (s: WorkspaceSession, id: string) => s.db.all<{ project_id: string }>('SELECT project_id FROM portfolio_goal_projects WHERE goal_id = ? ORDER BY project_id', id).map((x) => x.project_id);
const measuresOf = (s: WorkspaceSession, id: string) => s.db.all<GoalMeasure>('SELECT measured_on AS "on", value, note FROM portfolio_goal_measures WHERE goal_id = ? ORDER BY measured_on', id);
const gainsOf = (s: WorkspaceSession, id: string) => s.db.all<GoalGain>('SELECT gained_on AS "on", amount, note FROM portfolio_goal_gains WHERE goal_id = ? ORDER BY gained_on', id);
const goalOf = (s: WorkspaceSession, id: string) => toGoal(goalRow(s, id), projectsOf(s, id), measuresOf(s, id), gainsOf(s, id));

export function listGoals(s: WorkspaceSession): PortfolioGoal[] {
  const by = <T extends { goal_id: string }>(rows: T[]) => {
    const map = new Map<string, T[]>();
    for (const r of rows) pushTo(map, r.goal_id, r);
    return map;
  };
  const projects = by(s.db.all<{ goal_id: string; project_id: string }>('SELECT goal_id, project_id FROM portfolio_goal_projects ORDER BY project_id'));
  const measures = by(s.db.all<GoalMeasure & { goal_id: string }>('SELECT goal_id, measured_on AS "on", value, note FROM portfolio_goal_measures ORDER BY measured_on'));
  const gains = by(s.db.all<GoalGain & { goal_id: string }>('SELECT goal_id, gained_on AS "on", amount, note FROM portfolio_goal_gains ORDER BY gained_on'));
  return s.db
    .all<GoalRow>('SELECT * FROM portfolio_goals ORDER BY created_at, id')
    .map((r) => toGoal(r, (projects.get(r.id) ?? []).map((x) => x.project_id), (measures.get(r.id) ?? []).map(({ on, value, note }) => ({ on, value, note })), (gains.get(r.id) ?? []).map(({ on, amount, note }) => ({ on, amount, note }))));
}

const SOURCE_WORDS = { measures: 'Mesures saisies', projects: 'Avancement des projets' } as const;

/** Noms des projets cités, pour le Journal. Dans une équipe, un autre administrateur a pu citer un projet que cet ordinateur n'a pas (D-1170). */
export const citedNames = (s: WorkspaceSession, ids: readonly string[]): string =>
  ids.map((id) => s.db.get<{ name: string }>('SELECT name FROM projects WHERE id = ?', id)?.name ?? ABSENT_PROJECT).sort((a, b) => a.localeCompare(b, 'fr')).join(', ');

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
    const asked = p.source ?? before?.source ?? 'measures';
    // La part faite des projets va de 0 à 100 % ; un fait se constate : ni unité, ni valeurs à régler.
    const source = p.kind === 'fact' ? 'measures' : asked;
    const [unit, start, target] = source === 'projects' ? ['%', 0, 100] : p.kind === 'fact' ? ['', 0, 1] : [p.unit, p.start, p.target];
    if (source === 'projects' && p.projectIds.length === 0) throw new PosError('VALIDATION', 'Choisissez au moins un projet : c’est lui qui fait avancer l’objectif.');
    const gainUnit = p.gainUnit ?? before?.gainUnit ?? '€';
    const gainPlanned = p.gainPlanned === undefined ? (before?.gainPlanned ?? null) : p.gainPlanned;
    if (before && before.gains.length > 0 && gainUnit !== before.gainUnit) throw new PosError('VALIDATION', 'Des gains sont déjà notés dans cette unité : retirez-les avant de la changer.');
    // Un collègue a pu mesurer pendant qu'un autre passait l'objectif au suivi de ses projets : revenir à un nombre retrouve ses mesures (D-1170).
    const back = before?.source === 'projects' && source === 'measures' && p.kind === 'number';
    // De même pour un objectif passé à « oui ou non » : une mesure qui n'est ni l'un ni l'autre permet de revenir au nombre.
    const count = p.kind === 'number' && source === 'measures' && !!before?.measures.some((m) => before.kind === 'fact' && !isFactValue(m.value));
    if (before && ((before.kind !== p.kind && !count) || (before.source !== source && !back)) && before.measures.length > 0) throw new PosError('VALIDATION', 'Cet objectif a déjà des mesures : retirez-les avant de changer la façon de le mesurer.');
    const at = s.now();
    const by = s.actor.name;
    const values = [p.programId, p.title, p.owner, p.kind, source, unit, start, target, p.startsOn, p.dueOn, gainPlanned, gainUnit];
    if (!before) {
      const n = s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM portfolio_goals WHERE archived_at IS NULL')!.n;
      if (n >= GOALS_MAX) throw new PosError('VALIDATION', `Au plus ${GOALS_MAX} objectifs : mettez-en d’abord un de côté.`);
      const id = s.newEntityId();
      s.db.run(
        `INSERT INTO portfolio_goals (id, program_id, title, owner, kind, source, unit, start_value, target_value, starts_on, due_on, gain_planned, gain_unit, archived_at, created_at, created_by, updated_at, updated_by, rev)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, 1)`,
        id, ...values, at, by, at, by,
      );
      setProjects(s, id, p.projectIds);
      s.record({ projectId: null, entityKind: 'portfolio_goal', entityId: id, action: 'portfolio.goal_created', data: { summary: `Objectif « ${p.title} » créé` } });
      return goalOf(s, id);
    }
    s.db.run(
      `UPDATE portfolio_goals SET program_id = ?, title = ?, owner = ?, kind = ?, source = ?, unit = ?, start_value = ?, target_value = ?, starts_on = ?, due_on = ?, gain_planned = ?, gain_unit = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?`,
      ...values, at, by, before.id,
    );
    setProjects(s, before.id, p.projectIds);
    const programName = (id: string | null) => (id === null ? null : (s.db.get<{ name: string }>('SELECT name FROM portfolio_programs WHERE id = ?', id)?.name ?? null));
    const changes = [
      { field: 'title', before: before.title, after: p.title },
      { field: 'target', before: goalValue(before, before.target), after: goalValue({ kind: p.kind, unit }, target) },
      { field: 'dueOn', before: before.dueOn, after: p.dueOn },
      { field: 'owner', before: before.owner, after: p.owner },
      { field: 'startsOn', before: before.startsOn, after: p.startsOn },
      { field: 'start', before: goalValue(before, before.start), after: goalValue({ kind: p.kind, unit }, start) },
      { field: 'goalSource', before: SOURCE_WORDS[before.source], after: SOURCE_WORDS[source] },
      { field: 'gainPlanned', before: before.gainPlanned === null ? null : gainText(before.gainPlanned, before.gainUnit), after: gainPlanned === null ? null : gainText(gainPlanned, gainUnit) },
      { field: 'program', before: programName(before.programId), after: programName(p.programId) },
      { field: 'projects', before: citedNames(s, before.projectIds), after: citedNames(s, p.projectIds) },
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
    if (before.source === 'projects') throw new PosError('VALIDATION', 'Cet objectif avance avec ses projets : il ne se mesure pas à la main.');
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

/** D-1061 : gain constaté à une date. Une seule ligne par jour, comme pour une mesure : la noter de nouveau la corrige. */
export function recordGain(s: WorkspaceSession, p: { id: string; on: string; amount: number | null; note?: string | undefined }): PortfolioGoal {
  return s.tx(() => {
    checkDate('Date du gain', p.on);
    const before = goalOf(s, p.id);
    if (before.archivedAt !== null) throw new PosError('FORBIDDEN', 'Cet objectif est mis de côté : remettez-le pour noter un gain.');
    const old = before.gains.find((g) => g.on === p.on);
    if (p.amount === null && !old) return before;
    if (!old && before.gains.length >= GOAL_MEASURES_MAX) throw new PosError('VALIDATION', `Au plus ${GOAL_MEASURES_MAX} gains pour un objectif.`);
    if (p.amount === null) s.db.run('DELETE FROM portfolio_goal_gains WHERE goal_id = ? AND gained_on = ?', p.id, p.on);
    else
      s.db.run(
        `INSERT INTO portfolio_goal_gains (goal_id, gained_on, amount, note) VALUES (?, ?, ?, ?)
         ON CONFLICT (goal_id, gained_on) DO UPDATE SET amount = excluded.amount, note = excluded.note`,
        p.id, p.on, p.amount, p.note ?? old?.note ?? '',
      );
    s.db.run('UPDATE portfolio_goals SET updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', s.now(), s.actor.name, p.id);
    s.record({
      projectId: null,
      entityKind: 'portfolio_goal',
      entityId: p.id,
      action: 'portfolio.goal_gain',
      changes: [{ field: 'gain', before: old ? gainText(old.amount, before.gainUnit) : null, after: p.amount === null ? null : gainText(p.amount, before.gainUnit) }],
      data: { summary: `Objectif « ${before.title} » : gain du ${formatDateFr(p.on)} ${p.amount === null ? 'retiré' : 'noté'}` },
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
