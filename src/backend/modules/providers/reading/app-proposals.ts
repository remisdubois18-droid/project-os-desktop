/**
 * Propositions déposées par l'application Claude ou ChatGPT (D-1141 ; UC-41). Elles restent dans une table de ce poste, jamais dans le projet : ni son
 * fichier, ni son dossier, ni l'équipe ne les reçoivent. Un texte lu dans un projet partagé ne peut donc pas en faire sortir un autre par ce chemin.
 * Seule l'acceptation par la personne la fait entrer dans le projet, avec les contrôles ordinaires.
 */
import type { Proposal } from '../../../../core/contracts/entities';
import { PosError } from '../../../../core/contracts/errors';
import { jsonEqual } from '../../../../core/domain/canonical';
import { newId } from '../../../../core/domain/ids';
import { READER_LABELS, type ReaderApp } from '../../../../core/providers/reading/tools';
import { parseJson } from '../../../util/json';
import type { WorkspaceSession } from '../../../workspace/session';
import { STALE_MESSAGE, type ProposalCreateParams, type WaitingProposals } from '../../core/proposals';

/** Propositions en attente par projet (jugé par l'appelant avant tout dépôt), et refus gardés pour être relus. */
export const WAITING_MAX = 500;
const REJECTED_KEPT = 100;

interface Row {
  id: string;
  project_id: string;
  app: ReaderApp;
  status: 'pending' | 'rejected';
  proposal: string;
}

/** Ce qui fait que deux propositions demandent la même chose. */
const asked = (p: Proposal) => [p.kind, p.targetTypeKey, p.targetItemId, p.payload, p.toState];

export class AppProposals implements WaitingProposals {
  constructor(private readonly s: WorkspaceSession) {}

  #as(row: Row): Proposal | null {
    const kept = parseJson<Proposal | null>(row.proposal, null);
    if (!kept) return null;
    const p: Proposal = { ...kept, id: row.id, projectId: row.project_id, status: row.status, onlyHere: true };
    return { ...p, stale: row.status === 'pending' && this.s.proposals.staleNow(p) };
  }
  #row(id: string): Row | undefined {
    return this.s.db.get<Row>('SELECT id, project_id, app, status, proposal FROM provider_reading_proposals WHERE id = ?', id);
  }

  list(p: Parameters<WaitingProposals['list']>[0]): Proposal[] {
    if (p.sourceId !== undefined || (p.sourceKind !== undefined && p.sourceKind !== 'ai')) return [];
    return this.s.db
      .all<Row>('SELECT id, project_id, app, status, proposal FROM provider_reading_proposals WHERE project_id = ? ORDER BY at, rowid', p.projectId)
      .filter((r) => !p.status || p.status.includes(r.status))
      .flatMap((r) => this.#as(r) ?? []);
  }

  waiting(projectId: string): number {
    return this.waitingByProject().find((w) => w.projectId === projectId)?.count ?? 0;
  }
  waitingByProject(): { projectId: string; count: number }[] {
    return this.s.db
      .all<{ id: string; n: number }>("SELECT project_id AS id, COUNT(*) AS n FROM provider_reading_proposals WHERE status = 'pending' GROUP BY project_id")
      .map((r) => ({ projectId: r.id, count: Number(r.n) }));
  }

  /**
   * Garde une proposition. Le noyau la contrôle et la met en forme comme s'il l'enregistrait, puis tout est annulé (`rehearse`) : rien n'est écrit dans le
   * projet. Une demande déjà en attente n'est pas gardée deux fois.
   */
  deposit(app: ReaderApp, params: ProposalCreateParams): void {
    this.s.tx(() => {
      const made = this.s.rehearse(() => this.#create(app, params));
      const waiting = this.list({ projectId: params.projectId, status: ['pending'] });
      if (waiting.some((p) => jsonEqual(asked(p), asked(made)))) return;
      const id = newId();
      this.s.db.run(
        "INSERT INTO provider_reading_proposals (id, project_id, item_id, app, at, status, proposal) VALUES (?, ?, ?, ?, ?, 'pending', ?)",
        id,
        params.projectId,
        made.targetItemId,
        app,
        made.createdAt,
        JSON.stringify(made),
      );
      this.s.notify({ entityKind: 'proposal', entityId: id, projectId: params.projectId, action: 'created' });
    });
  }

  #create(app: ReaderApp, params: ProposalCreateParams): Proposal {
    const { id, name } = this.s.actor;
    return this.s.runServiceOperation({ kind: 'assistant', operationId: newId(), accountId: id, accountName: name, label: `Application ${READER_LABELS[app]}` }, () => this.s.proposals.create(params));
  }

  enter(id: string): string | null {
    const row = this.#row(id);
    if (!row) return null;
    const p = this.#as(row);
    if (!p || row.status !== 'pending') throw new PosError('CONFLICT', 'Cette proposition a déjà été traitée.');
    if (p.stale) throw new PosError('CONFLICT', STALE_MESSAGE, { proposalId: id });
    const source = { projectId: p.projectId, sourceKind: p.sourceKind, sourceId: null, sourceExcerpt: p.sourceExcerpt };
    let params: ProposalCreateParams;
    if (p.kind === 'create') params = { ...source, targetTypeKey: p.targetTypeKey, payload: p.payload };
    else {
      const { id: itemId, rev: baseRev } = this.s.items.get(p.targetItemId!);
      params =
        p.kind === 'transition'
          ? { ...source, kind: 'transition', itemId, baseRev, to: p.toState! }
          : { ...source, kind: 'update', itemId, baseRev, payload: { ...(p.expected?.title === undefined ? {} : { title: p.payload.title }), fields: p.payload.fields } };
    }
    const entered = this.#create(row.app, params).id;
    this.s.db.run('DELETE FROM provider_reading_proposals WHERE id = ?', id);
    return entered;
  }

  reject(id: string, note: string | null): Proposal | null {
    const row = this.#row(id);
    if (!row) return null;
    const p = this.#as(row);
    if (row.status !== 'pending') throw new PosError('CONFLICT', 'Cette proposition a déjà été traitée.');
    // Une ligne illisible n'est jamais montrée : elle part.
    if (!p) {
      this.s.db.run('DELETE FROM provider_reading_proposals WHERE id = ?', id);
      return null;
    }
    const decided: Proposal = { ...p, status: 'rejected', stale: false, decidedAt: this.s.now(), decidedBy: this.s.actor.name, decisionNote: note };
    this.s.db.run("UPDATE provider_reading_proposals SET status = 'rejected', proposal = ? WHERE id = ?", JSON.stringify(decided), id);
    this.s.db.run(
      "DELETE FROM provider_reading_proposals WHERE id IN (SELECT id FROM provider_reading_proposals WHERE project_id = ? AND status = 'rejected' ORDER BY at DESC, id DESC LIMIT -1 OFFSET ?)",
      row.project_id,
      REJECTED_KEPT,
    );
    this.s.notify({ entityKind: 'proposal', entityId: id, projectId: row.project_id, action: 'rejected' });
    return decided;
  }
}
