/**
 * Personnes choisies dans les demandes, les programmes et les objectifs du portefeuille (D-328) : elles suivent le renommage et la fusion, et
 * comptent avant le retrait d'une fiche. Le demandeur et le commanditaire d'une demande s'écrivent librement : ils suivent le nom, sans
 * empêcher un retrait. Une demande devenue un projet ne se modifie plus : elle suit le nom, sans compter.
 */
import { sameName } from '../../../core/domain/workcal-resolve';
import type { PersonNameHolder, PersonNameHolders } from '../../../core/people/fields';
import type { WorkspaceSession } from '../../workspace/session';

interface Holding {
  what: readonly [string, string];
  table: string;
  kind: string;
  action: string;
  /** Colonnes de nom ; celles de `chosen` se remplissent dans la liste des personnes. */
  columns: readonly string[];
  chosen: readonly string[];
  /** Lignes qui ne se modifient plus. */
  closed?: (row: Record<string, unknown>) => boolean;
  summary: (row: Record<string, unknown>) => string;
}

const HOLDINGS: readonly Holding[] = [
  {
    what: ['demande du portefeuille', 'demandes du portefeuille'],
    table: 'portfolio_requests',
    kind: 'portfolio_request',
    action: 'portfolio.request_updated',
    columns: ['requester', 'sponsor', 'owner'],
    chosen: ['owner'],
    closed: (r) => r.status === 'converted',
    summary: (r) => `Demande ${String(r.ref)} modifiée`,
  },
  {
    what: ['programme', 'programmes'],
    table: 'portfolio_programs',
    kind: 'portfolio_program',
    action: 'portfolio.program_saved',
    columns: ['sponsor', 'owner'],
    chosen: ['sponsor', 'owner'],
    summary: (r) => `Programme « ${String(r.name)} » modifié`,
  },
  {
    what: ['objectif', 'objectifs'],
    table: 'portfolio_goals',
    kind: 'portfolio_goal',
    action: 'portfolio.goal_updated',
    columns: ['owner'],
    chosen: ['owner'],
    summary: (r) => `Objectif « ${String(r.title)} » modifié`,
  },
];

class PortfolioPersonNames implements PersonNameHolder {
  readonly ofWorkspace = true;
  readonly what: readonly [string, string];
  constructor(
    private readonly s: WorkspaceSession,
    private readonly h: Holding,
  ) {
    this.what = h.what;
  }

  private rows(): Record<string, unknown>[] {
    return this.s.db.all<Record<string, unknown>>(`SELECT * FROM ${this.h.table} ORDER BY id`);
  }

  usage(name: string): number {
    return this.rows().filter((r) => !this.h.closed?.(r) && this.h.chosen.some((c) => sameName(String(r[c]), name))).length;
  }

  /** Le portefeuille est à l'Espace de travail : aucun projet partagé ne le tient. */
  replace(from: string, to: string, correlationId: string): number {
    let n = 0;
    for (const r of this.rows()) {
      const changes = this.h.columns.filter((c) => sameName(String(r[c]), from) && r[c] !== to).map((c) => ({ field: c, before: r[c], after: to }));
      if (changes.length === 0) continue;
      this.s.db.run(`UPDATE ${this.h.table} SET ${changes.map((c) => `${c.field} = ?`).join(', ')}, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?`, ...changes.map((c) => c.after), this.s.now(), this.s.actor.name, r.id);
      this.s.record({ projectId: null, entityKind: this.h.kind, entityId: String(r.id), action: this.h.action, changes, data: { summary: this.h.summary(r) }, correlationId });
      n += 1;
    }
    return n;
  }
}

export function addPortfolioNames(holders: PersonNameHolders, s: WorkspaceSession): void {
  for (const h of HOLDINGS) holders.add(h.kind, new PortfolioPersonNames(s, h));
}
