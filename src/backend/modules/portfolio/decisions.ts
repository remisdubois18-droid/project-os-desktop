/**
 * Décisions du portefeuille rendues au registre unique (D-317, crochet `readDecisions`) — D-320.
 *
 * Deux sources, lues telles qu'enregistrées (rien n'est recopié) :
 * - `arbitrage` : chaque arbitrage enregistré, décision prise le jour dit, avec les projets qu'il cite ;
 * - `demande` : chaque suite donnée à une demande (historique en ajout seul). Le projet né de la demande est nommé ; une demande
 *   sans projet ne paraît qu'au registre de l'espace. « Reporter » reste « à prendre » tant que c'est la dernière décision d'une
 *   demande encore reportée ; une fois la demande reprise ou décidée à nouveau, ce report est une décision passée.
 *
 * Reçue d'un autre administrateur de l'équipe (D-543), une ligne peut citer un projet absent de cet ordinateur : elle reste au registre de
 * l'espace, sans nommer ce projet.
 */
import { arbitrationDecisionAnchor, DECISION_SOURCE_ARBITRATION, DECISION_SOURCE_REQUEST, type DecisionEntry, type DecisionOutcome } from '../../../core/decisions';
import type { RequestOutcome } from '../../../core/contracts/api/portfolio-demand';
import { dayOfInstant } from '../../../core/domain/obligations';
import type { WorkspaceSession } from '../../workspace/session';

const REQUEST_DECISION_OUTCOMES: Readonly<Record<RequestOutcome, { outcome: DecisionOutcome; label: string }>> = {
  accepted: { outcome: 'taken', label: 'Acceptée' },
  simple: { outcome: 'taken', label: 'Traitée sans projet' },
  rejected: { outcome: 'refused', label: 'Refusée' },
  postponed: { outcome: 'taken', label: 'Reportée' },
};

interface ArbitrationDecisionRow {
  id: string;
  ref: string;
  title: string;
  decided_on: string;
  decision: string;
  rationale: string;
  created_at: string;
  created_by: string;
}

interface RequestDecisionRow {
  id: string;
  request_id: string;
  outcome: RequestOutcome;
  note: string;
  decided_at: string;
  decided_by: string;
  ref: string;
  title: string;
  status: string;
  project_id: string | null;
  last_id: string;
}

const textOrNull = (v: string): string | null => (v.trim() === '' ? null : v);

export function portfolioDecisions(s: WorkspaceSession, scope: { projectIds: readonly string[]; wholeWorkspace: boolean }): DecisionEntry[] {
  const inScope = new Set(scope.projectIds);
  const entries: DecisionEntry[] = [];
  const here = new Map(s.db.all<{ id: string; trashed: number }>('SELECT id, deleted_at IS NOT NULL AS trashed FROM projects').map((p) => [p.id, p.trashed === 1]));
  /** Le registre écarte une ligne dont aucun projet cité n'est vivant : un projet absent d'ici l'est peut-être ailleurs. */
  const named = (ids: string[]) => (ids.every((id) => here.has(id)) ? ids : ids.filter((id) => here.get(id) === false));

  const cited = new Map<string, string[]>();
  for (const r of s.db.all<{ arbitration_id: string; project_id: string }>('SELECT arbitration_id, project_id FROM portfolio_arbitration_projects ORDER BY arbitration_id, position')) {
    const list = cited.get(r.arbitration_id) ?? [];
    list.push(r.project_id);
    cited.set(r.arbitration_id, list);
  }
  for (const a of s.db.all<ArbitrationDecisionRow>('SELECT id, ref, title, decided_on, decision, rationale, created_at, created_by FROM portfolio_arbitrations')) {
    const projectIds = cited.get(a.id) ?? [];
    if (!scope.wholeWorkspace && !projectIds.some((id) => inScope.has(id))) continue;
    entries.push({
      key: `${DECISION_SOURCE_ARBITRATION}:${a.id}`,
      source: DECISION_SOURCE_ARBITRATION,
      sourceLabel: 'Arbitrage de portefeuille',
      projectIds: named(projectIds),
      date: a.decided_on,
      at: a.created_at,
      ref: a.ref,
      title: `${a.title} — ${a.decision}`,
      outcome: 'taken',
      outcomeLabel: 'Arbitré',
      decidedBy: textOrNull(a.created_by),
      reason: textOrNull(a.rationale),
      reserves: null,
      meetings: [],
      target: { kind: 'section', section: 'portfolio-arbitrations', anchor: arbitrationDecisionAnchor(a.id) },
    });
  }

  const rows = s.db.all<RequestDecisionRow>(
    `SELECT d.id, d.request_id, d.outcome, d.note, d.decided_at, d.decided_by, r.ref, r.title, r.status, r.project_id,
            (SELECT x.id FROM portfolio_request_decisions x WHERE x.request_id = d.request_id ORDER BY x.decided_at DESC, x.rowid DESC LIMIT 1) AS last_id
       FROM portfolio_request_decisions d JOIN portfolio_requests r ON r.id = d.request_id`,
  );
  for (const d of rows) {
    const projectIds = d.project_id ? [d.project_id] : [];
    if (!scope.wholeWorkspace && !projectIds.some((id) => inScope.has(id))) continue;
    const mapped = REQUEST_DECISION_OUTCOMES[d.outcome];
    const stillPostponed = d.outcome === 'postponed' && d.status === 'postponed' && d.last_id === d.id;
    entries.push({
      key: `${DECISION_SOURCE_REQUEST}:${d.id}`,
      source: DECISION_SOURCE_REQUEST,
      sourceLabel: 'Suite donnée à une demande',
      projectIds: named(projectIds),
      date: dayOfInstant(d.decided_at),
      at: d.decided_at,
      ref: d.ref,
      title: d.title,
      outcome: stillPostponed ? 'pending' : mapped.outcome,
      outcomeLabel: mapped.label,
      decidedBy: textOrNull(d.decided_by),
      reason: textOrNull(d.note),
      reserves: null,
      meetings: [],
      target: { kind: 'section', section: 'requests', anchor: d.request_id },
    });
  }
  return entries;
}
