/**
 * Propositions soumises à validation humaine (D-08, UC-33, UC-35).
 * Une proposition n'entre dans les registres officiels qu'au moment où un humain l'accepte ;
 * l'objet créé garde la trace de la proposition, de sa source et de l'auteur de la validation.
 */
import { PosError } from '../../../core/contracts/errors';
import type { FieldValues, Item, Proposal, ProposalStatus, Provenance } from '../../../core/contracts/entities';
import { jsonEqual } from '../../../core/domain/canonical';
import { initialFieldValues } from '../../../core/domain/fields';
import { findType } from '../../../core/domain/method-model';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import { notFound } from './errors';

interface ProposalRow {
  id: string;
  project_id: string;
  source_kind: string;
  source_id: string | null;
  source_excerpt: string | null;
  target_type_key: string;
  payload: string;
  status: ProposalStatus;
  created_at: string;
  created_by: string;
  decided_at: string | null;
  decided_by: string | null;
  decision_note: string | null;
  result_item_id: string | null;
}

const toProposal = (r: ProposalRow): Proposal => ({
  id: r.id,
  projectId: r.project_id,
  sourceKind: r.source_kind,
  sourceId: r.source_id,
  sourceExcerpt: r.source_excerpt,
  targetTypeKey: r.target_type_key,
  payload: parseJson<{ title: string; fields: FieldValues }>(r.payload, { title: '', fields: {} }),
  status: r.status,
  createdAt: r.created_at,
  createdBy: r.created_by,
  decidedAt: r.decided_at,
  decidedBy: r.decided_by,
  decisionNote: r.decision_note,
  resultItemId: r.result_item_id,
});

export class ProposalService {
  constructor(private readonly s: WorkspaceSession) {}

  get(id: string): Proposal {
    const row = this.s.db.get<ProposalRow>('SELECT * FROM proposals WHERE id = ?', id);
    if (!row) throw notFound('Proposition', id);
    return toProposal(row);
  }

  list(params: { projectId: string; status?: ProposalStatus[] | undefined; sourceKind?: string | undefined; sourceId?: string | undefined }): Proposal[] {
    return this.s.db
      .all<ProposalRow>(
        `SELECT * FROM proposals WHERE project_id = ? AND (? IS NULL OR source_kind = ?) AND (? IS NULL OR source_id = ?) ORDER BY created_at`,
        params.projectId,
        params.sourceKind ?? null,
        params.sourceKind ?? null,
        params.sourceId ?? null,
        params.sourceId ?? null,
      )
      .map(toProposal)
      .filter((p) => !params.status || params.status.includes(p.status));
  }

  create(params: {
    projectId: string;
    sourceKind: string;
    sourceId?: string | null | undefined;
    sourceExcerpt?: string | null | undefined;
    targetTypeKey: string;
    payload: { title: string; fields?: FieldValues | undefined };
  }): Proposal {
    return this.s.tx(() => {
      const project = this.s.projects.get(params.projectId);
      this.s.projects.assertWritable(project);
      const type = findType(this.s.projects.methodOf(project), params.targetTypeKey);
      if (!type) throw new PosError('VALIDATION', `Le type « ${params.targetTypeKey} » n’existe pas dans la méthode du projet.`);
      if (params.sourceId) {
        const source = this.s.items.get(params.sourceId);
        if (source.projectId !== project.id) throw new PosError('VALIDATION', 'La source doit appartenir au projet.');
      }
      const { values, issues } = initialFieldValues(type.fields, params.payload.fields ?? {});
      if (issues.length) throw new PosError('VALIDATION', 'La proposition contient des valeurs invalides.', issues);
      this.s.authorizeServiceWrite('propose', 'proposals.create', {
        projectId: project.id,
        typeKey: type.key,
        ...(params.sourceId ? { objectId: params.sourceId } : {}),
        subject: { title: params.payload.title.trim(), state: null, fields: values },
      });
      const id = this.s.newEntityId();
      this.s.db.run(
        `INSERT INTO proposals (id, project_id, source_kind, source_id, source_excerpt, target_type_key, payload, status, created_at, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
        id,
        project.id,
        params.sourceKind,
        params.sourceId ?? null,
        params.sourceExcerpt ?? null,
        type.key,
        JSON.stringify({ title: params.payload.title.trim(), fields: values }),
        this.s.now(),
        this.s.actor.name,
      );
      this.s.record({
        projectId: project.id,
        entityKind: 'proposal',
        entityId: id,
        action: 'created',
        data: { sourceKind: params.sourceKind, sourceId: params.sourceId ?? null, targetTypeKey: type.key, title: params.payload.title.trim() },
      });
      return this.get(id);
    });
  }

  accept(params: { id: string; overrides?: { title?: string | undefined; fields?: FieldValues | undefined } | undefined; note?: string | undefined }): { proposal: Proposal; item: Item } {
    return this.s.tx(() => {
      const p = this.get(params.id);
      if (p.status !== 'pending') throw new PosError('CONFLICT', 'Cette proposition a déjà été traitée.');
      const title = params.overrides?.title?.trim() || p.payload.title;
      const fields = { ...p.payload.fields, ...(params.overrides?.fields ?? {}) };
      const modified = title !== p.payload.title || !jsonEqual(fields, p.payload.fields);
      const now = this.s.now();
      const origin: Provenance = {
        kind: 'proposal',
        proposalId: p.id,
        sourceKind: p.sourceKind,
        sourceId: p.sourceId,
        validatedBy: this.s.actor.name,
        validatedAt: now,
        modified,
      };
      const item = this.s.items.create({ projectId: p.projectId, typeKey: p.targetTypeKey, title, fields, origin, correlationId: p.id });
      if (p.sourceId) this.s.links.create({ projectId: p.projectId, fromId: item.id, toId: p.sourceId, kind: 'produced_by' });
      this.s.db.run(
        `UPDATE proposals SET status = 'accepted', decided_at = ?, decided_by = ?, decision_note = ?, result_item_id = ? WHERE id = ?`,
        now,
        this.s.actor.name,
        params.note?.trim() || null,
        item.id,
        p.id,
      );
      this.s.record({
        projectId: p.projectId,
        entityKind: 'proposal',
        entityId: p.id,
        action: 'accepted',
        data: { itemId: item.id, ref: item.ref, modified, note: params.note?.trim() || null },
        correlationId: p.id,
      });
      return { proposal: this.get(p.id), item };
    });
  }

  reject(params: { id: string; note?: string | undefined }): Proposal {
    return this.s.tx(() => {
      const p = this.get(params.id);
      if (p.status !== 'pending') throw new PosError('CONFLICT', 'Cette proposition a déjà été traitée.');
      this.s.projects.assertWritable(this.s.projects.get(p.projectId));
      this.s.db.run(
        `UPDATE proposals SET status = 'rejected', decided_at = ?, decided_by = ?, decision_note = ? WHERE id = ?`,
        this.s.now(),
        this.s.actor.name,
        params.note?.trim() || null,
        p.id,
      );
      this.s.record({ projectId: p.projectId, entityKind: 'proposal', entityId: p.id, action: 'rejected', data: { note: params.note?.trim() || null } });
      return this.get(p.id);
    });
  }
}
