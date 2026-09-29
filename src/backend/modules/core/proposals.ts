/**
 * Propositions soumises à validation humaine (D-08, UC-33, UC-35).
 * Une proposition n'entre dans les registres officiels qu'au moment où un humain l'accepte ;
 * l'objet créé garde la trace de la proposition, de sa source et de l'auteur de la validation.
 *
 * Pré-câblage P3-6 (D2-8 ; besoins de N, ADR-N9) : une proposition peut aussi **modifier** un objet existant (titre,
 * champs) ou le faire **changer d'état**. Elle porte la révision lue par son auteur et les valeurs attendues avant (lues
 * par le noyau) ; à l'acceptation, l'écriture passe par les services ordinaires (règles, workflow, champs obligatoires,
 * projet en écriture) avec la révision de base : si l'objet a changé depuis, la proposition est **périmée** et refusée
 * (aucune fusion, aucun écrasement).
 */
import { PosError } from '../../../core/contracts/errors';
import type { FieldValues, Item, Proposal, ProposalExpected, ProposalKind, ProposalStatus, Provenance } from '../../../core/contracts/entities';
import { jsonEqual } from '../../../core/domain/canonical';
import { applyFieldPatch, initialFieldValues } from '../../../core/domain/fields';
import { findType, findWorkflow } from '../../../core/domain/method-model';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import type { ServiceWriteTarget } from '../types';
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
  kind: ProposalKind;
  target_item_id: string | null;
  base_rev: number | null;
  expected: string | null;
  to_state: string | null;
}

/** Paramètres de création (contrat `proposals.create`, union des trois natures). */
interface ProposalSource {
  projectId: string;
  sourceKind: string;
  sourceId?: string | null | undefined;
  sourceExcerpt?: string | null | undefined;
}
export type ProposalCreateParams =
  | (ProposalSource & { kind?: 'create' | undefined; targetTypeKey: string; payload: { title: string; fields?: FieldValues | undefined } })
  | (ProposalSource & { kind: 'update'; itemId: string; baseRev: number; payload: { title?: string | undefined; fields?: FieldValues | undefined } })
  | (ProposalSource & { kind: 'transition'; itemId: string; baseRev: number; to: string });

const STALE_MESSAGE = 'Proposition périmée : l’objet a changé depuis la proposition. Rien n’a été modifié ; rejetez-la ou demandez une nouvelle proposition.';

const toProposal = (r: ProposalRow, stale = false): Proposal => ({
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
  kind: r.kind ?? 'create',
  targetItemId: r.target_item_id ?? null,
  baseRev: r.base_rev === null || r.base_rev === undefined ? null : Number(r.base_rev),
  expected: r.expected ? parseJson<ProposalExpected | null>(r.expected, null) : null,
  toState: r.to_state ?? null,
  stale,
});

export class ProposalService {
  constructor(private readonly s: WorkspaceSession) {}

  get(id: string): Proposal {
    const row = this.s.db.get<ProposalRow>('SELECT * FROM proposals WHERE id = ?', id);
    if (!row) throw notFound('Proposition', id);
    return this.read(row);
  }

  /** Ligne → proposition, avec le calcul de péremption (objet visé changé ou supprimé depuis la proposition). */
  private read(row: ProposalRow): Proposal {
    if (row.kind === 'create' || row.kind === undefined || row.status !== 'pending' || !row.target_item_id) return toProposal(row);
    const target = this.s.db.get<{ rev: number; deleted_at: string | null }>('SELECT rev, deleted_at FROM items WHERE id = ?', row.target_item_id);
    return toProposal(row, !target || target.deleted_at !== null || Number(target.rev) !== Number(row.base_rev));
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
      .filter((r) => !params.status || params.status.includes(r.status))
      .map((r) => this.read(r));
  }

  create(params: ProposalCreateParams): Proposal {
    return this.s.tx(() => {
      const project = this.s.projects.get(params.projectId);
      this.s.projects.assertWritable(project);
      const def = this.s.projects.methodOf(project);
      if (params.sourceId) {
        const source = this.s.items.get(params.sourceId);
        if (source.projectId !== project.id) throw new PosError('VALIDATION', 'La source doit appartenir au projet.');
      }
      let kind: ProposalKind = 'create';
      let typeKey: string;
      let payload: { title: string; fields: FieldValues };
      let target: Item | null = null;
      let expected: ProposalExpected | null = null;
      let toState: string | null = null;
      if (params.kind === 'update' || params.kind === 'transition') {
        kind = params.kind;
        target = this.targetOf(project.id, params.itemId, params.baseRev);
        const type = findType(def, target.typeKey);
        if (!type) throw new PosError('VALIDATION', `Le type « ${target.typeKey} » n’existe plus dans la méthode du projet.`);
        typeKey = type.key;
        if (params.kind === 'update') {
          const title = params.payload.title?.trim();
          const patch = params.payload.fields ?? {};
          const patched = applyFieldPatch(type.fields, target.fields, patch);
          if (patched.issues.length) throw new PosError('VALIDATION', 'La proposition contient des valeurs invalides.', patched.issues);
          const changedKeys = Object.keys(patch).filter((k) => !jsonEqual(patched.values[k] ?? null, target!.fields[k] ?? null));
          const titleChanged = title !== undefined && title !== target.title;
          if (!titleChanged && changedKeys.length === 0) throw new PosError('VALIDATION', 'La proposition ne change rien à l’objet.');
          expected = {
            ...(titleChanged ? { title: target.title } : {}),
            fields: Object.fromEntries(changedKeys.map((k) => [k, target!.fields[k] ?? null])),
          };
          payload = { title: titleChanged ? title! : target.title, fields: Object.fromEntries(changedKeys.map((k) => [k, patched.values[k] ?? null])) };
        } else {
          const workflow = findWorkflow(def, type.key);
          if (!workflow) throw new PosError('VALIDATION', `Le type « ${type.label} » n’a pas de workflow.`);
          if (!this.s.items.availableTransitions(target.id).some((t) => t.to === params.to)) {
            throw new PosError('VALIDATION', `Aucune transition de « ${target.state ?? '—'} » vers « ${params.to} » dans le workflow de « ${type.label} ».`);
          }
          expected = { state: target.state };
          toState = params.to;
          payload = { title: target.title, fields: {} };
        }
      } else {
        const type = findType(def, params.targetTypeKey);
        if (!type) throw new PosError('VALIDATION', `Le type « ${params.targetTypeKey} » n’existe pas dans la méthode du projet.`);
        typeKey = type.key;
        const { values, issues } = initialFieldValues(type.fields, params.payload.fields ?? {});
        if (issues.length) throw new PosError('VALIDATION', 'La proposition contient des valeurs invalides.', issues);
        payload = { title: params.payload.title.trim(), fields: values };
      }
      this.s.authorizeServiceWrite('propose', 'proposals.create', {
        projectId: project.id,
        typeKey,
        ...(target ? { objectId: target.id } : params.sourceId ? { objectId: params.sourceId } : {}),
        subject: { title: payload.title, state: toState, fields: payload.fields },
      });
      const id = this.s.newEntityId();
      this.s.db.run(
        `INSERT INTO proposals (id, project_id, source_kind, source_id, source_excerpt, target_type_key, payload, status, created_at, created_by, kind, target_item_id, base_rev, expected, to_state)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?)`,
        id,
        project.id,
        params.sourceKind,
        params.sourceId ?? null,
        params.sourceExcerpt ?? null,
        typeKey,
        JSON.stringify(payload),
        this.s.now(),
        this.s.actor.name,
        kind,
        target?.id ?? null,
        target ? target.rev : null,
        expected ? JSON.stringify(expected) : null,
        toState,
      );
      this.s.record({
        projectId: project.id,
        entityKind: 'proposal',
        entityId: id,
        action: 'created',
        data: {
          sourceKind: params.sourceKind,
          sourceId: params.sourceId ?? null,
          targetTypeKey: typeKey,
          title: payload.title,
          ...(kind !== 'create' ? { kind, itemId: target!.id, ref: target!.ref, baseRev: target!.rev, ...(toState ? { to: toState } : {}) } : {}),
        },
      });
      return this.get(id);
    });
  }

  /** Objet visé par une modification ou une transition : du projet, non supprimé, à la révision lue par l'auteur. */
  private targetOf(projectId: string, itemId: string, baseRev: number): Item {
    const item = this.s.items.get(itemId);
    if (item.projectId !== projectId) throw new PosError('VALIDATION', 'L’objet visé doit appartenir au projet.');
    if (item.deletedAt) throw new PosError('VALIDATION', 'L’objet visé est supprimé.');
    if (item.rev !== baseRev) {
      throw new PosError('CONFLICT', 'L’objet a été modifié depuis sa lecture : relisez-le avant de proposer.', { currentRev: item.rev, expectedRev: baseRev });
    }
    return item;
  }

  /** Cible de la décision d'une proposition (P3-2, revue P31-13) : projet, type visé, objet visé s'il y en a un. */
  private decisionTarget(p: Proposal): ServiceWriteTarget {
    return { projectId: p.projectId, typeKey: p.targetTypeKey, ...(p.targetItemId ? { objectId: p.targetItemId } : {}) };
  }

  accept(params: { id: string; overrides?: { title?: string | undefined; fields?: FieldValues | undefined } | undefined; note?: string | undefined }): { proposal: Proposal; item: Item } {
    return this.s.tx(() => {
      const p = this.get(params.id);
      if (p.status !== 'pending') throw new PosError('CONFLICT', 'Cette proposition a déjà été traitée.');
      this.s.authorizeServiceWrite('decide', 'proposals.accept', this.decisionTarget(p));
      const now = this.s.now();
      let item: Item;
      let modified = false;
      if (p.kind === 'create') {
        const title = params.overrides?.title?.trim() || p.payload.title;
        const fields = { ...p.payload.fields, ...(params.overrides?.fields ?? {}) };
        modified = title !== p.payload.title || !jsonEqual(fields, p.payload.fields);
        const origin: Provenance = {
          kind: 'proposal',
          proposalId: p.id,
          sourceKind: p.sourceKind,
          sourceId: p.sourceId,
          validatedBy: this.s.actor.name,
          validatedAt: now,
          modified,
        };
        item = this.s.items.create({ projectId: p.projectId, typeKey: p.targetTypeKey, title, fields, origin, correlationId: p.id });
        if (p.sourceId) this.s.links.create({ projectId: p.projectId, fromId: item.id, toId: p.sourceId, kind: 'produced_by' });
      } else {
        if (p.stale || p.targetItemId === null || p.baseRev === null) throw new PosError('CONFLICT', STALE_MESSAGE, { proposalId: p.id });
        try {
          if (p.kind === 'update') {
            if (params.overrides?.fields && Object.keys(params.overrides.fields).some((k) => !(k in p.payload.fields))) {
              throw new PosError('VALIDATION', 'L’acceptation avec modification ne peut porter que sur les champs de la proposition.');
            }
            const titleProposed = p.expected?.title !== undefined;
            const title = params.overrides?.title?.trim() || (titleProposed ? p.payload.title : undefined);
            const fields = { ...p.payload.fields, ...(params.overrides?.fields ?? {}) };
            modified = (params.overrides?.title !== undefined && params.overrides.title.trim() !== p.payload.title) || !jsonEqual(fields, p.payload.fields);
            item = this.s.items.update({
              id: p.targetItemId,
              rev: p.baseRev,
              ...(title !== undefined ? { title } : {}),
              ...(Object.keys(fields).length ? { fields } : {}),
              correlationId: p.id,
            });
          } else {
            if (params.overrides) throw new PosError('VALIDATION', 'Une proposition de transition s’accepte sans modification.');
            item = this.s.items.transition({
              id: p.targetItemId,
              rev: p.baseRev,
              to: p.toState!,
              comment: params.note?.trim() || `Proposition acceptée (${p.sourceKind})`,
              correlationId: p.id,
            });
          }
        } catch (e) {
          // Révision changée entre la lecture et l'écriture : même refus qu'une proposition déjà périmée.
          if (PosError.is(e) && e.code === 'CONFLICT' && (e.details as { expectedRev?: number } | undefined)?.expectedRev !== undefined) {
            throw new PosError('CONFLICT', STALE_MESSAGE, { proposalId: p.id });
          }
          throw e;
        }
      }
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
        data: { itemId: item.id, ref: item.ref, modified, note: params.note?.trim() || null, ...(p.kind !== 'create' ? { kind: p.kind } : {}) },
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
      this.s.authorizeServiceWrite('decide', 'proposals.reject', this.decisionTarget(p));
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
