/**
 * Priorités du portefeuille (BAO-17, D-259 ; UC-21) : critères communs à l'espace, notes par projet et par critère, score
 * pondéré et rang proposé. **Le score est une aide, jamais une décision prise par le logiciel** : aucune méthode de ce
 * fichier n'écrit ailleurs que dans `portfolio_criteria` et `portfolio_scores` (ni statut, ni étape, ni date, ni priorité
 * d'un élément) ; le score n'est jamais stocké, il est recalculé à la lecture par `core/domain/weighted-score.ts`.
 *
 * Lecture (`portfolio.priorities`) : projets vus par la règle de la synthèse (`PortfolioService.seenForPlanning`, aucun
 * refus inscrit) ; notes et score de chaque projet (marque `card` retirée, D-428 lot 3).
 * Écritures :
 * - `saveCriterion`, `archiveCriterion` : ressource de l'espace (comme les critères du portefeuille), tracées par
 *   `record({ projectId: null, … })` avec auteur, heure, avant et après ; un critère n'est jamais supprimé (« mis de
 *   côté », puis « Remettre ») ; aucun critère n'est créé d'office (R-06, Q1) ;
 * - `setScore` : `assertWritable` du projet (projet clos ou archivé : refus dit ; projet que ce poste a prêté ou donné : accord de la personne, sinon refus) ; événement à l'historique du projet **sans
 *   note ni critère** (« Note de priorité modifiée », Q2) ; retirer une note supprime la ligne.
 * Réplication : identifiant créé par `session.newEntityId()` (imposé au rejeu), rang d'affichage passé par l'appel, heure
 * et auteur de la session ; aucune valeur relue dont le sens changerait au rejeu. Même valeur qu'en place : rien d'écrit.
 */
import type { PortfolioCriterion, PortfolioCriterionDirection, PortfolioPriorities, PortfolioPriorityRow, PortfolioScoreSet } from '../../../core/contracts/api/portfolio';
import { PosError } from '../../../core/contracts/errors';
import { weightedScores, type WeightedScoreOptions } from '../../../core/domain/weighted-score';
import { foldText } from '../../../core/domain/text';
import { NO_TEAM_CRITERIA, TEAM_CRITERIA_SERVICE, uncountedCriteria, type TeamCriteria, type TeamCriteriaOf } from '../../../core/portfolio/sharing';
import type { WorkspaceSession } from '../../workspace/session';
import type { PortfolioService } from './service';

/** Bornes des notes et des poids (proposition appliquée, réversible : fiche BAO-17, « Données de l'étape 2 »). */
export const PRIORITY_BOUNDS = { score: { min: 1, max: 5 }, weight: { min: 1, max: 10 } } as const;
/** Nombre maximal de critères actifs [H]. */
export const MAX_ACTIVE_CRITERIA = 20;
/** Paramètres du score (titulaire : `weighted-score.ts`) : note manquante → score incomplet, égalités partagées. */
export const SCORE_OPTIONS: WeightedScoreOptions = { scoreBounds: PRIORITY_BOUNDS.score, weightBounds: PRIORITY_BOUNDS.weight, missing: 'incomplete', ties: { mode: 'competition', epsilon: 1e-9 } };
/** Résumé de l'événement de `setScore` : ni note ni critère (Q2). */
export const SCORE_EVENT_SUMMARY = 'Note de priorité modifiée';

/** Règle de la valeur d'une note, écrite à partir des bornes (jamais à la main). */
export const valueRuleText = (b: { min: number; max: number }): string => `Valeur d’une note : (note − ${b.min}) / ${b.max - b.min} ; pour un critère « plus haut = moins bien » : 1 − cette valeur.`;

export const PRIORITY_RULES: readonly string[] = [
  'Aide à la décision : ce classement ne change rien aux projets (ni statut, ni étape, ni date, ni priorité d’un élément).',
  valueRuleText(PRIORITY_BOUNDS.score),
  'Score : somme des poids × valeurs, divisée par la somme des poids, en pour cent du score maximal. Un critère mis de côté ne compte pas.',
  'Une note manque sur un critère actif : « Score incomplet », sans score ni rang (jamais 0).',
  'Rang proposé : du plus haut score au plus bas ; deux scores égaux partagent le rang (« ex aequo »).',
];

const TEAM_RULE = 'Le critère d’un collègue compte dans un projet gardé pour vous une fois noté. Un critère à vous seul compte de même dans un projet partagé.';
export const teamCriteriaOf = (s: WorkspaceSession): TeamCriteria | null => s.service<TeamCriteriaOf>(TEAM_CRITERIA_SERVICE, () => NO_TEAM_CRITERIA)();

interface CriterionRow {
  id: string;
  name: string;
  weight: number;
  direction: PortfolioCriterionDirection;
  position: number;
  archived_at: string | null;
  archived_by: string | null;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
}

const toCriterion = (r: CriterionRow): PortfolioCriterion => ({
  id: r.id,
  name: r.name,
  weight: Number(r.weight),
  direction: r.direction,
  position: Number(r.position),
  archivedAt: r.archived_at,
  archivedBy: r.archived_by,
  createdAt: r.created_at,
  createdBy: r.created_by,
  updatedAt: r.updated_at,
  updatedBy: r.updated_by,
});

const DIRECTION_WORD: Record<PortfolioCriterionDirection, string> = { higher_better: 'plus haut = mieux', higher_worse: 'plus haut = moins bien' };

export function readCriteria(s: WorkspaceSession): PortfolioCriterion[] {
  return s.db.all<CriterionRow>('SELECT * FROM portfolio_criteria ORDER BY (archived_at IS NOT NULL), position, created_at, id').map(toCriterion);
}

function criterionRow(s: WorkspaceSession, id: string): CriterionRow {
  const row = s.db.get<CriterionRow>('SELECT * FROM portfolio_criteria WHERE id = ?', id);
  if (!row) throw new PosError('NOT_FOUND', 'Critère de priorité introuvable.');
  return row;
}

function activeCount(s: WorkspaceSession): number {
  return s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM portfolio_criteria WHERE archived_at IS NULL')?.n ?? 0;
}

function assertUniqueName(s: WorkspaceSession, name: string, exceptId: string | null): void {
  const folded = foldText(name);
  const clash = s.db.all<{ id: string; name: string }>('SELECT id, name FROM portfolio_criteria WHERE archived_at IS NULL').some((r) => r.id !== exceptId && foldText(r.name) === folded);
  if (clash) throw new PosError('VALIDATION', `Un critère actif porte déjà le nom « ${name} ».`);
}

/* ------------------------------------------------------------------ Lecture */

export function portfolioPriorities(s: WorkspaceSession, svc: PortfolioService, includeClosed: boolean): PortfolioPriorities {
  const all = readCriteria(s);
  const active = all.filter((c) => c.archivedAt === null);
  // Projets vus (règle de la synthèse) ; les clôturés et archivés sont comptés comme écartés tant que la case n'est pas cochée.
  const seenAll = svc.seenForPlanning(true);
  const seen = includeClosed ? seenAll : seenAll.filter((x) => x.project.status === 'active');
  const readable = seen.map((x) => x.project.id);
  const notes = new Map<string, Record<string, number>>();
  for (const id of readable) notes.set(id, {});
  if (readable.length > 0) {
    // Une requête par lot de projets lus (sous la borne des variables SQLite).
    for (let i = 0; i < readable.length; i += 400) {
      const chunk = readable.slice(i, i + 400);
      for (const r of s.db.all<{ project_id: string; criterion_id: string; score: number }>(
        `SELECT project_id, criterion_id, score FROM portfolio_scores WHERE project_id IN (${chunk.map(() => '?').join(', ')})`,
        ...chunk,
      ))
        notes.get(r.project_id)![r.criterion_id] = Number(r.score);
    }
  }
  const team = teamCriteriaOf(s);
  const without = uncountedCriteria('project', active, team, notes);
  const computed = weightedScores(
    {
      criteria: active.map((c) => ({ key: c.id, weight: c.weight, direction: c.direction })),
      rows: readable.map((id) => ({ key: id, scores: notes.get(id)!, without: without(id) })),
    },
    SCORE_OPTIONS,
  );
  const byProject = new Map(computed.rows.map((r) => [r.key, r]));
  const rows: PortfolioPriorityRow[] = seen.map(({ project }) => {
    const base = { projectId: project.id, code: project.code, name: project.name, status: project.status };
    // `weightedScores` rend une ligne par projet vu.
    const r = byProject.get(project.id)!;
    return {
      ...base,
      state: r.status === 'no_weight' ? 'no_criteria' : r.status,
      scores: notes.get(project.id)!,
      score: r.score,
      rated: r.rated,
      total: r.total,
      rank: r.rank,
      tied: r.tied,
      detail: r.detail.map((d) => ({ criterionId: d.criterion, score: d.score, value: d.value, contribution: d.contribution })),
    };
  });
  return {
    includeClosed,
    criteria: all,
    rows,
    bounds: { score: { ...PRIORITY_BOUNDS.score }, weight: { ...PRIORITY_BOUNDS.weight } },
    maxActiveCriteria: MAX_ACTIVE_CRITERIA,
    excluded: { count: seenAll.length - seen.length },
    rules: [...PRIORITY_RULES, ...(team ? [TEAM_RULE] : [])],
  };
}

/* ------------------------------------------------------------------ Écritures de l'espace */

export function saveCriterion(
  s: WorkspaceSession,
  p: { id?: string | undefined; name: string; weight: number; direction: PortfolioCriterionDirection; position?: number | undefined },
): PortfolioCriterion {
  const name = p.name.trim();
  return s.tx(() => {
    if (p.id !== undefined) {
      const before = criterionRow(s, p.id);
      const position = p.position ?? Number(before.position);
      const changes = [
        { field: 'name', before: before.name, after: name },
        { field: 'weight', before: Number(before.weight), after: p.weight },
        { field: 'direction', before: before.direction, after: p.direction },
        { field: 'position', before: Number(before.position), after: position },
      ].filter((c) => c.before !== c.after);
      if (changes.length === 0) return toCriterion(before);
      if (before.archived_at === null && name !== before.name) assertUniqueName(s, name, before.id);
      s.db.run(
        'UPDATE portfolio_criteria SET name = ?, weight = ?, direction = ?, position = ?, updated_at = ?, updated_by = ? WHERE id = ?',
        name,
        p.weight,
        p.direction,
        position,
        s.now(),
        s.actor.name,
        before.id,
      );
      s.record({
        projectId: null,
        entityKind: 'portfolio_criterion',
        entityId: before.id,
        action: 'portfolio.criterion_saved',
        changes,
        data: { summary: `Critère de priorité « ${name} » modifié (poids ${p.weight}, ${DIRECTION_WORD[p.direction]})` },
      });
      return toCriterion(criterionRow(s, before.id));
    }
    if (p.position === undefined) throw new PosError('VALIDATION', 'Rang d’affichage du critère obligatoire à la création.');
    if (activeCount(s) >= MAX_ACTIVE_CRITERIA) throw new PosError('VALIDATION', `${MAX_ACTIVE_CRITERIA} critères actifs au plus : mettez-en un de côté avant d’en ajouter un.`);
    assertUniqueName(s, name, null);
    const id = s.newEntityId();
    const at = s.now();
    const by = s.actor.name;
    s.db.run(
      `INSERT INTO portfolio_criteria (id, name, weight, direction, position, archived_at, archived_by, created_at, created_by, updated_at, updated_by)
       VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?)`,
      id,
      name,
      p.weight,
      p.direction,
      p.position,
      at,
      by,
      at,
      by,
    );
    s.record({
      projectId: null,
      entityKind: 'portfolio_criterion',
      entityId: id,
      action: 'portfolio.criterion_created',
      changes: [
        { field: 'name', before: null, after: name },
        { field: 'weight', before: null, after: p.weight },
        { field: 'direction', before: null, after: p.direction },
        { field: 'position', before: null, after: p.position },
      ],
      data: { summary: `Critère de priorité « ${name} » ajouté (poids ${p.weight}, ${DIRECTION_WORD[p.direction]})` },
    });
    return toCriterion(criterionRow(s, id));
  });
}

export function archiveCriterion(s: WorkspaceSession, id: string, archived: boolean): PortfolioCriterion {
  return s.tx(() => {
    const before = criterionRow(s, id);
    if ((before.archived_at !== null) === archived) return toCriterion(before);
    if (!archived) {
      if (activeCount(s) >= MAX_ACTIVE_CRITERIA) throw new PosError('VALIDATION', `${MAX_ACTIVE_CRITERIA} critères actifs au plus : mettez-en un de côté avant d’en remettre un.`);
      assertUniqueName(s, before.name, before.id);
    }
    const at = s.now();
    const by = s.actor.name;
    s.db.run('UPDATE portfolio_criteria SET archived_at = ?, archived_by = ?, updated_at = ?, updated_by = ? WHERE id = ?', archived ? at : null, archived ? by : null, at, by, id);
    s.record({
      projectId: null,
      entityKind: 'portfolio_criterion',
      entityId: id,
      action: archived ? 'portfolio.criterion_archived' : 'portfolio.criterion_restored',
      changes: [{ field: 'archived', before: !archived, after: archived }],
      data: { summary: archived ? `Critère de priorité « ${before.name} » mis de côté` : `Critère de priorité « ${before.name} » remis` },
    });
    return toCriterion(criterionRow(s, id));
  });
}

/* ------------------------------------------------------------------ Écriture d'une note */

export function setScore(s: WorkspaceSession, projectId: string, criterionId: string, score: number | null): PortfolioScoreSet {
  return s.tx(() => {
    const project = s.projects.get(projectId);
    s.projects.assertWritable(project);
    const criterion = criterionRow(s, criterionId);
    if (score !== null && criterion.archived_at !== null) throw new PosError('VALIDATION', `Le critère « ${criterion.name} » est mis de côté : remettez-le pour noter.`);
    const before = s.db.get<{ score: number }>('SELECT score FROM portfolio_scores WHERE project_id = ? AND criterion_id = ?', projectId, criterionId);
    const prev = before ? Number(before.score) : null;
    if (prev === score) return { projectId, criterionId, score };
    if (score === null) {
      s.db.run('DELETE FROM portfolio_scores WHERE project_id = ? AND criterion_id = ?', projectId, criterionId);
    } else {
      s.db.run(
        `INSERT INTO portfolio_scores (project_id, criterion_id, score, updated_at, updated_by) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (project_id, criterion_id) DO UPDATE SET score = excluded.score, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
        projectId,
        criterionId,
        score,
        s.now(),
        s.actor.name,
      );
    }
    // Q2 : l'historique du projet voyage avec son fichier ; l'événement ne porte ni note ni critère.
    s.record({ projectId, entityKind: 'portfolio_priority', entityId: projectId, action: 'portfolio.score_set', data: { summary: SCORE_EVENT_SUMMARY } });
    return { projectId, criterionId, score };
  });
}
