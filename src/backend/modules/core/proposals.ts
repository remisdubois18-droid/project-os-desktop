/**
 * Propositions soumises à validation humaine (D-08, UC-33, UC-35).
 * Une proposition n'entre dans les registres officiels qu'au moment où un humain l'accepte ;
 * l'objet créé garde la trace de la proposition, de sa source et de l'auteur de la validation.
 *
 * Pré-câblage P3-6 (D2-8 ; besoins de N, ADR-N9) : une proposition peut aussi **modifier** un objet existant (titre,
 * champs) ou le faire **changer d'état**. Elle porte la révision lue par son auteur et les valeurs attendues avant (lues
 * par le noyau). Elle est **périmée** et refusée si une valeur qu'elle remplace a changé depuis, ou si l'objet est supprimé
 * (D-584) : aucune fusion, aucun écrasement. Un changement étranger à la proposition ne la périme pas. À l'acceptation,
 * l'écriture passe par les services ordinaires (règles, workflow, champs obligatoires, projet en écriture) avec la révision
 * relue dans la même transaction.
 *
 * Revue du pré-câblage P3-6 (`docs/chantiers/controle/revues/2026-09-29-precablage-P3-6.md`) : aucune justification par
 * défaut (une transition qui exige un commentaire exige une note) ; **application par politique** (`applyByPolicy`,
 * RC-01, RC-04) distincte d'une validation humaine (mode, politique, opération, auteur ; jamais pour une proposition
 * d'IA ni vers un état terminé ; événement `policy_applied`) ; source lisible écrite par le module qui ouvre l'opération de service.
 */
import { sensitiveOperationLabel } from '../../../core/contracts/sensitive-operations';
import { PosError } from '../../../core/contracts/errors';
import type { FieldValue, FieldValues, Item, Proposal, ProposalDecisionMode, ProposalExpected, ProposalKind, ProposalStatus, ProposedLink, Provenance } from '../../../core/contracts/entities';
import { jsonEqual } from '../../../core/domain/canonical';
import { applyFieldPatch, initialFieldValues, isEmpty } from '../../../core/domain/fields';
import { findState, findType, findWorkflow } from '../../../core/domain/method-model';
import { typeForItem } from '../../../core/procurement/credit-notes';
import { parseJson, readJson } from '../../util/json';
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
  kind: ProposalKind;
  target_item_id: string | null;
  base_rev: number | null;
  expected: string | null;
  to_state: string | null;
  decision_mode: ProposalDecisionMode;
  decision_ref: string | null;
  decision_operation: string | null;
  source_label: string | null;
}

/** Paramètres de création (contrat `proposals.create`, union des trois natures). */
interface ProposalSource {
  projectId: string;
  sourceKind: string;
  sourceId?: string | null | undefined;
  sourceExcerpt?: string | null | undefined;
}
export type ProposalCreateParams =
  | (ProposalSource & {
      kind?: 'create' | undefined;
      /**
       * Identifiant imposé à la création (EC-54 : celui du brouillon, porté par les paramètres de
       * `recordingShares.publishProposals`, identique sur tous les postes) ; sinon créé par `newEntityId()` et imposé
       * au rejeu par `createdIds`.
       */
      id?: string | undefined;
      targetTypeKey: string;
      payload: { title: string; fields?: FieldValues | undefined };
    })
  | (ProposalSource & { kind: 'update'; itemId: string; baseRev: number; payload: { title?: string | undefined; fields?: FieldValues | undefined } })
  /** Lien ajouté à `itemId` (D-1355) : réservé aux modules, absent du contrat d'appel. */
  | (ProposalSource & { kind: 'update'; itemId: string; baseRev: number; link: ProposedLink })
  | (ProposalSource & { kind: 'transition'; itemId: string; baseRev: number; to: string });

/** Genre du lien posé de l'élément créé vers la source de la proposition (réunion, document…). */
export const PRODUCED_BY_LINK_KIND = 'produced_by';

export const STALE_MESSAGE = 'Proposition périmée : ce qu’elle change a été modifié depuis, ou l’élément a été supprimé. Rien n’a été modifié ; rejetez-la ou demandez une nouvelle proposition.';
const LINK_STALE_MESSAGE = 'Ce lien ne peut pas être ajouté : il existe déjà, il formerait une boucle, ou l’un des deux éléments a été supprimé. Rien n’a été modifié ; rejetez la proposition.';

export const staleMessage = (p: Pick<Proposal, 'payload'>): string => (p.payload.link ? LINK_STALE_MESSAGE : STALE_MESSAGE);

/** Ce que la péremption lit de l'objet visé. */
interface TargetRow {
  title: string;
  state: string | null;
  fields: string;
  deleted_at: string | null;
}

const sameValue = (a: FieldValue | undefined, b: FieldValue | undefined): boolean => (isEmpty(a) && isEmpty(b)) || jsonEqual(a ?? null, b ?? null);

/**
 * Péremption d'une proposition de modification ou de transition (D-584) : une des valeurs qu'elle remplace n'est plus celle lue à la
 * proposition, ou l'objet est supprimé. Valeurs d'avant illisibles ou incomplètes : périmée, faute de pouvoir le vérifier.
 */
function isStale(p: Proposal, target: TargetRow | undefined): boolean {
  if (!target || target.deleted_at !== null) return true;
  const { expected } = p;
  if (typeof expected !== 'object' || expected === null || Array.isArray(expected)) return true;
  if (p.kind === 'transition') return expected.state === undefined || expected.state !== target.state;
  const before = expected.fields;
  if (typeof before !== 'object' || before === null || Array.isArray(before)) return true;
  if (expected.title !== undefined && expected.title !== target.title) return true;
  const keys = Object.keys(p.payload.fields);
  if (expected.title === undefined && keys.length === 0) return true;
  const now = (readJson(target.fields) ?? {}) as FieldValues;
  return keys.some((k) => !(k in before) || !sameValue(before[k], now[k]));
}

const toProposal = (r: ProposalRow): Proposal => ({
  id: r.id,
  projectId: r.project_id,
  sourceKind: r.source_kind,
  sourceId: r.source_id,
  sourceExcerpt: r.source_excerpt,
  targetTypeKey: r.target_type_key,
  payload: parseJson<Proposal['payload']>(r.payload, { title: '', fields: {} }),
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
  stale: false,
  decisionMode: r.decision_mode ?? 'human',
  decisionRef: r.decision_ref ?? null,
  decisionOperationId: r.decision_operation ?? null,
  sourceLabel: r.source_label ?? null,
});

/**
 * Propositions gardées sur ce poste, hors du projet, jusqu'à la décision de la personne (D-1141). Tenues par un autre module ; elles se lisent et se
 * jugent comme les autres.
 */
export interface WaitingProposals {
  list(params: { projectId: string; status?: ProposalStatus[] | undefined; sourceKind?: string | undefined; sourceId?: string | undefined }): Proposal[];
  /** Fait entrer la proposition dans le projet et rend son identifiant ; `null` : elle n'est pas d'ici. Dans la transaction de l'acceptation. */
  enter(id: string): string | null;
  /** `null` : elle n'est pas d'ici. */
  reject(id: string, note: string | null): Proposal | null;
}

export class ProposalService {
  waiting: WaitingProposals | null = null;

  constructor(private readonly s: WorkspaceSession) {}

  /** Tout ce que la personne peut juger : propositions du projet, et celles gardées sur ce poste. */
  listAll(params: Parameters<ProposalService['list']>[0]): Proposal[] {
    const here = this.waiting?.list(params) ?? [];
    const own = this.list(params);
    return here.length ? [...own, ...here].sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0)) : own;
  }
  /** Vrai si ce que la proposition remplace a changé (`isStale`). */
  staleNow(p: Proposal): boolean {
    if (p.kind === 'create') return false;
    if (p.payload.link) return this.linkStale(p, p.payload.link);
    return isStale(p, this.s.db.get<TargetRow>('SELECT title, state, fields, deleted_at FROM items WHERE id = ?', p.targetItemId));
  }

  /** Lien proposé (D-1355) : un des deux éléments est parti, ils sont déjà reliés ainsi, ou le lien formerait une boucle. */
  private linkStale(p: Proposal, link: ProposedLink): boolean {
    const alive = (id: string | null) => this.s.db.get('SELECT 1 AS x FROM items WHERE id = ? AND project_id = ? AND deleted_at IS NULL', id, p.projectId) !== undefined;
    return !alive(p.targetItemId) || !alive(link.toId) || this.s.links.obstacle(p.targetItemId!, link.toId, link.kind) !== null;
  }

  get(id: string): Proposal {
    const row = this.s.db.get<ProposalRow>('SELECT * FROM proposals WHERE id = ?', id);
    if (!row) throw notFound('Proposition', id);
    return this.read(row);
  }

  /** Ligne → proposition, avec le calcul de péremption (`isStale`). */
  private read(row: ProposalRow): Proposal {
    const p = toProposal(row);
    if (row.kind === 'create' || row.kind === undefined || row.status !== 'pending' || !row.target_item_id) return p;
    if (p.payload.link) return { ...p, stale: this.linkStale(p, p.payload.link) };
    const target = this.s.db.get<TargetRow>('SELECT title, state, fields, deleted_at FROM items WHERE id = ?', row.target_item_id);
    return { ...p, stale: isStale(p, target) };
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
      let payload: Proposal['payload'];
      let target: Item | null = null;
      let expected: ProposalExpected | null = null;
      let toState: string | null = null;
      if (params.kind === 'update' || params.kind === 'transition') {
        kind = params.kind;
        target = this.targetOf(project.id, params.itemId, params.baseRev);
        const type = findType(def, target.typeKey);
        if (!type) throw new PosError('VALIDATION', `Le type « ${target.typeKey} » n’existe plus dans la méthode du projet.`);
        typeKey = type.key;
        if (params.kind === 'update' && 'link' in params) {
          const { toId, kind: linkKind } = params.link;
          const to = this.s.items.get(toId);
          if (to.id === target.id) throw new PosError('VALIDATION', 'Un élément ne peut pas être lié à lui-même.');
          if (to.projectId !== project.id || to.deletedAt) throw new PosError('VALIDATION', 'L’élément à relier doit appartenir au projet et ne pas être supprimé.');
          expected = { fields: {} };
          payload = { title: target.title, fields: {}, link: { toId, kind: linkKind } };
        } else if (params.kind === 'update') {
          const title = params.payload.title?.trim();
          const patch = params.payload.fields ?? {};
          // Un champ calculé ne se propose pas : refus dès la proposition (jamais acceptable ensuite, P36-6).
          const computed = type.fields.filter((f) => f.formula && f.key in patch);
          if (computed.length) {
            throw new PosError(
              'VALIDATION',
              'La proposition modifie un champ calculé.',
              computed.map((f) => ({ path: `payload.fields.${f.key}`, message: `Le champ « ${f.label} » est calculé automatiquement et ne se saisit pas.` })),
            );
          }
          // Le montant d'un avoir s'écrit avec le signe moins (D-1215).
          const patched = applyFieldPatch(typeForItem(def, type, target.fields).fields, target.fields, patch);
          if (patched.issues.length) throw new PosError('VALIDATION', 'La proposition contient des valeurs invalides.', patched.issues);
          // Un choix dépendant vidé par ce changement (D-595) en fait partie : il se voit avant l'accord.
          const changedKeys = [...new Set([...Object.keys(patch), ...Object.keys(target.fields)])].filter((k) => !jsonEqual(patched.values[k] ?? null, target!.fields[k] ?? null));
          const titleChanged = title !== undefined && title !== target.title;
          if (!titleChanged && changedKeys.length === 0) throw new PosError('VALIDATION', 'La proposition ne change rien à l’élément.');
          expected = {
            ...(titleChanged ? { title: target.title } : {}),
            fields: Object.fromEntries(changedKeys.map((k) => [k, target!.fields[k] ?? null])),
          };
          payload = { title: titleChanged ? title! : target.title, fields: Object.fromEntries(changedKeys.map((k) => [k, patched.values[k] ?? null])) };
        } else {
          const workflow = findWorkflow(def, type.key);
          if (!workflow) throw new PosError('VALIDATION', `Le type « ${type.label} » n’a pas de statuts.`);
          if (!this.s.items.availableTransitions(target.id).some((t) => t.to === params.to)) {
            throw new PosError('VALIDATION', `Aucune transition de « ${target.state ?? '—'} » vers « ${params.to} » dans les statuts du type « ${type.label} ».`);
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
      const sourceLabel = this.s.callInfo().service?.label?.trim().slice(0, 500) || null;
      const id = params.kind === 'update' || params.kind === 'transition' ? this.s.newEntityId() : (params.id ?? this.s.newEntityId());
      this.s.db.run(
        `INSERT INTO proposals (id, project_id, source_kind, source_id, source_excerpt, target_type_key, payload, status, created_at, created_by, kind, target_item_id, base_rev, expected, to_state, source_label)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        sourceLabel,
      );
      this.s.record({
        projectId: project.id,
        entityKind: 'proposal',
        entityId: id,
        action: 'created',
        data: {
          sourceKind: params.sourceKind,
          sourceId: params.sourceId ?? null,
          ...(sourceLabel ? { sourceLabel } : {}),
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
    if (item.projectId !== projectId) throw new PosError('VALIDATION', 'L’élément visé doit appartenir au projet.');
    if (item.deletedAt) throw new PosError('VALIDATION', 'L’élément visé est supprimé.');
    if (item.rev !== baseRev) {
      throw new PosError('CONFLICT', 'L’élément a été modifié depuis sa lecture : relisez-le avant de proposer.', { currentRev: item.rev, expectedRev: baseRev });
    }
    return item;
  }


  /** Validation par une personne (D-08) : l'acteur courant accepte, avec ou sans modification. */
  accept(params: { id: string; overrides?: { title?: string | undefined; fields?: FieldValues | undefined } | undefined; note?: string | undefined }): { proposal: Proposal; item: Item } {
    this.assertHumanDecision();
    return this.s.tx(() => {
      const p = this.get(this.waiting?.enter(params.id) ?? params.id);
      return this.decide(p, { mode: 'human', decidedBy: this.s.actor.name, note: params.note?.trim() || null, overrides: params.overrides });
    });
  }

  /**
   * Une décision humaine n'est jamais prise dans une opération de service (connecteur, import, extension, assistant) :
   * elle y serait tracée comme validée par la personne (LP36-1). Une politique passe par `applyByPolicy`.
   */
  private assertHumanDecision(): void {
    if (this.s.callInfo().service) {
      throw new PosError('FORBIDDEN', 'Une proposition ne s’accepte ni ne se rejette dans une opération de service : validation par une personne, ou application par une politique.');
    }
  }

  /**
   * **Application par politique** (RC-01, RC-04), sans confirmation ligne à ligne : réservée au module qui l'exécute, dans une opération de
   * service. Refusée pour une proposition d'IA (D-08), d'une autre source, vers un état terminé, ou si un commentaire est exigé : une
   * personne valide. Tracée comme telle (mode `policy`, événement `policy_applied`).
   */
  applyByPolicy(params: { id: string; policyRef: string; note?: string | undefined }): { proposal: Proposal; item: Item } {
    return this.s.tx(() => {
      const service = this.s.callInfo().service;
      if (!service) throw new PosError('FORBIDDEN', 'Une proposition ne s’applique par politique que dans une opération de service (connecteur, import, extension).');
      const policyRef = params.policyRef.trim();
      if (!policyRef) throw new PosError('VALIDATION', 'La politique appliquée doit être nommée.');
      const p = this.get(params.id);
      if (p.sourceKind === 'ai' || service.kind === 'assistant') {
        throw new PosError('FORBIDDEN', 'Une proposition d’un assistant (IA) est toujours validée par une personne : aucune application par politique.');
      }
      // Une politique n'applique que les propositions de sa propre source (une extension, les siennes) : jamais celles
      // d'une réunion, d'un import ou d'une autre source (revue de levée LP36-3).
      if (p.sourceKind !== service.kind) {
        throw new PosError('FORBIDDEN', `Une politique « ${service.kind} » n’applique pas une proposition de source « ${p.sourceKind} » : validation par une personne.`);
      }
      if (p.kind === 'transition' && p.toState) {
        const def = this.s.projects.methodOf(this.s.projects.get(p.projectId));
        const category = findState(findWorkflow(def, p.targetTypeKey), p.toState)?.category;
        if (category === 'done' || category === 'cancelled') {
          throw new PosError('CONFLICT', `Confirmation d’une personne requise : ${sensitiveOperationLabel('terminal_state_decision')}.`, {
            proposalId: p.id,
            category: 'terminal_state_decision',
          });
        }
        // Une transition dont le workflow exige un commentaire est confirmée par une personne : la justification n'est
        // jamais écrite par le module (choix réversible de la coordination, revue de levée LP36-2).
        if (p.targetItemId && this.s.items.availableTransitions(p.targetItemId).find((t) => t.to === p.toState)?.commentRequired) {
          throw new PosError('CONFLICT', 'Confirmation d’une personne requise : ce changement de statut exige un commentaire.', { proposalId: p.id, reason: 'comment_required' });
        }
      }
      return this.decide(p, {
        mode: 'policy',
        decidedBy: service.accountName,
        note: params.note?.trim() || null,
        overrides: undefined,
        policy: { ref: policyRef, operationId: service.operationId, accountId: service.accountId },
      });
    });
  }

  /** Décision d'acceptation commune (personne ou politique), dans la transaction de l'appelant. */
  private decide(
    p: Proposal,
    d: {
      mode: ProposalDecisionMode;
      decidedBy: string;
      note: string | null;
      overrides: { title?: string | undefined; fields?: FieldValues | undefined } | undefined;
      policy?: { ref: string; operationId: string; accountId: string | null };
    },
  ): { proposal: Proposal; item: Item } {
    if (p.status !== 'pending') throw new PosError('CONFLICT', 'Cette proposition a déjà été traitée.');
    const now = this.s.now();
    let item: Item;
    let modified = false;
    if (p.kind === 'create') {
      const title = d.overrides?.title?.trim() || p.payload.title;
      const fields = { ...p.payload.fields, ...(d.overrides?.fields ?? {}) };
      modified = title !== p.payload.title || !jsonEqual(fields, p.payload.fields);
      const origin: Provenance = {
        kind: 'proposal',
        proposalId: p.id,
        sourceKind: p.sourceKind,
        sourceId: p.sourceId,
        validatedBy: d.decidedBy,
        validatedAt: now,
        modified,
        ...(d.policy ? { policy: d.policy.ref } : {}),
      };
      item = this.s.items.create({ projectId: p.projectId, typeKey: p.targetTypeKey, title, fields, origin, correlationId: p.id });
      // Lien « produit par » vers la source, posé par le service.
      if (p.sourceId) this.s.links.create({ projectId: p.projectId, fromId: item.id, toId: p.sourceId, kind: PRODUCED_BY_LINK_KIND });
    } else {
      // Périmée (`isStale`) : refus, rien n'est écrasé. La lecture de la proposition, celle de la révision du moment et l'écriture
      // sont dans la même transaction synchrone : aucune course possible entre elles.
      if (p.stale || p.targetItemId === null || p.baseRev === null) throw new PosError('CONFLICT', staleMessage(p), { proposalId: p.id });
      const { rev } = this.s.items.get(p.targetItemId);
      // Une politique n'a personne pour relire l'élément : elle n'applique que sur la révision que l'opération a lue.
      if (d.policy && rev !== p.baseRev) {
        throw new PosError('CONFLICT', 'L’élément a changé depuis la proposition : validation par une personne.', { proposalId: p.id });
      }
      if (p.payload.link) {
        if (d.overrides) throw new PosError('VALIDATION', 'Un lien proposé s’accepte sans modification.');
        this.s.links.create({ projectId: p.projectId, fromId: p.targetItemId, toId: p.payload.link.toId, kind: p.payload.link.kind });
        item = this.s.items.get(p.targetItemId);
      } else if (p.kind === 'update') {
        const titleProposed = p.expected?.title !== undefined;
        const overrideTitle = d.overrides?.title?.trim();
        if ((d.overrides?.fields && Object.keys(d.overrides.fields).some((k) => !(k in p.payload.fields))) || (overrideTitle && !titleProposed)) {
          throw new PosError('VALIDATION', 'L’acceptation avec modification ne peut porter que sur le titre ou les champs de la proposition.');
        }
        const title = overrideTitle || (titleProposed ? p.payload.title : undefined);
        const fields = { ...p.payload.fields, ...(d.overrides?.fields ?? {}) };
        modified = (!!overrideTitle && overrideTitle !== p.payload.title) || !jsonEqual(fields, p.payload.fields);
        item = this.s.items.update({
          id: p.targetItemId,
          rev,
          ...(title !== undefined ? { title } : {}),
          ...(Object.keys(fields).length ? { fields } : {}),
          correlationId: p.id,
        });
      } else {
        if (d.overrides) throw new PosError('VALIDATION', 'Une proposition de transition s’accepte sans modification.');
        // Aucune justification par défaut (P36-3) : une transition qui exige un commentaire exige une note.
        item = this.s.items.transition({ id: p.targetItemId, rev, to: p.toState!, ...(d.note ? { comment: d.note } : {}), correlationId: p.id });
      }
    }
    this.s.db.run(
      `UPDATE proposals SET status = 'accepted', decided_at = ?, decided_by = ?, decision_note = ?, result_item_id = ?, decision_mode = ?, decision_ref = ?, decision_operation = ? WHERE id = ?`,
      now,
      d.decidedBy,
      d.note,
      item.id,
      d.mode,
      d.policy?.ref ?? null,
      d.policy?.operationId ?? null,
      p.id,
    );
    this.s.record({
      projectId: p.projectId,
      entityKind: 'proposal',
      entityId: p.id,
      action: d.policy ? 'policy_applied' : 'accepted',
      data: {
        itemId: item.id,
        ref: item.ref,
        modified,
        note: d.note,
        ...(p.kind !== 'create' ? { kind: p.kind } : {}),
        ...(d.policy ? { mode: 'policy', policy: d.policy.ref, operationId: d.policy.operationId, account: { id: d.policy.accountId, name: d.decidedBy } } : {}),
      },
      correlationId: p.id,
    });
    return { proposal: this.get(p.id), item };
  }

  reject(params: { id: string; note?: string | undefined }): Proposal {
    this.assertHumanDecision();
    return this.s.tx(() => {
      const here = this.waiting?.reject(params.id, params.note?.trim() || null);
      if (here) return here;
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
