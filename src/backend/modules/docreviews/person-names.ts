/**
 * Relecteurs dont le visa est attendu (D-328) : ils suivent le renommage et la fusion d'une personne, et empêchent son retrait. Un visa donné, un
 * circuit clos ou retiré gardent le nom du jour.
 *
 * Dans un projet partagé avec une équipe, le nom d'un relecteur se fixe à l'ouverture du circuit (`rights/tables.ts`) : rien n'y est réécrit, et la
 * lecture dit le nom d'aujourd'hui (`expectedName`).
 */
import type { CircuitState, VisaVerdict } from '../../../core/doc-reviews';
import { sameName } from '../../../core/domain/workcal-resolve';
import type { PersonNameHolder, ProjectFilter } from '../../../core/people/fields';
import type { WorkspaceSession } from '../../workspace/session';
import { peopleNames } from '../core/person-names';

/** Nom d'aujourd'hui d'un relecteur attendu ; un visa donné ou un circuit terminé garde le sien. */
export function expectedName(s: WorkspaceSession): (circuit: { state: CircuitState }, reviewer: { reviewer_name: string; verdict: VisaVerdict | null }) => string {
  const people = peopleNames(s);
  return (circuit, r) => (circuit.state === 'open' && r.verdict === null ? people.canonical(r.reviewer_name) : r.reviewer_name);
}

interface AwaitedRow {
  id: string;
  circuit_id: string;
  project_id: string;
  document_id: string;
  version: number;
  reviewer_name: string;
}

export class ReviewerNames implements PersonNameHolder {
  readonly what = ['visa attendu', 'visas attendus'] as const;
  constructor(private readonly s: WorkspaceSession) {}

  private awaited(): AwaitedRow[] {
    return this.s.db.all<AwaitedRow>(
      `SELECT r.id, r.circuit_id, r.project_id, c.document_id, c.version, r.reviewer_name FROM doc_review_reviewers r
       JOIN doc_review_circuits c ON c.id = r.circuit_id JOIN items i ON i.id = c.document_id
       WHERE c.state = 'open' AND r.verdict IS NULL AND i.deleted_at IS NULL ORDER BY r.circuit_id, r.position, r.id`,
    );
  }

  usage(name: string): number {
    const today = expectedName(this.s);
    return this.awaited().filter((r) => sameName(today({ state: 'open' }, { ...r, verdict: null }), name) && !this.s.handedBack(r.project_id)).length;
  }

  replace(from: string, to: string, correlationId: string, within?: ProjectFilter): number {
    let n = 0;
    for (const r of this.awaited()) {
      if (!sameName(r.reviewer_name, from) || r.reviewer_name === to) continue;
      if (this.s.handedBack(r.project_id) || this.s.teamRightsOf?.(this.s, r.project_id) || within?.(r.project_id) === false) continue;
      this.s.projects.assertLentConfirmed({ id: r.project_id });
      const twin = this.s.db.all<{ id: string; reviewer_name: string }>('SELECT id, reviewer_name FROM doc_review_reviewers WHERE circuit_id = ? AND id <> ?', r.circuit_id, r.id).some((o) => sameName(o.reviewer_name, to));
      // Fusion de deux relecteurs du même circuit : une même personne n'y donne qu'un visa.
      if (twin) this.s.db.run('DELETE FROM doc_review_reviewers WHERE id = ?', r.id);
      else this.s.db.run('UPDATE doc_review_reviewers SET reviewer_name = ? WHERE id = ?', to, r.id);
      const doc = this.s.db.get<{ ref: string; title: string }>('SELECT ref, title FROM items WHERE id = ?', r.document_id)!;
      this.s.record({
        projectId: r.project_id,
        entityKind: 'document_review',
        entityId: r.document_id,
        action: 'docReview.reviewerRenamed',
        data: { ...doc, summary: `Visa attendu : « ${from} » renommée « ${to} »`, circuitId: r.circuit_id, version: Number(r.version) },
        correlationId,
      });
      n += 1;
    }
    return n;
  }
}
