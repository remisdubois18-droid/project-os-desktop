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
 *
 * Revue du pré-câblage P3-6 (`docs/chantiers/controle/revues/2026-09-29-precablage-P3-6.md`) : aucune justification par
 * défaut (une transition qui exige un commentaire exige une note) ; **application par politique** (`applyByPolicy`,
 * RC-01, RC-04) distincte d'une validation humaine (mode, politique, opération, compte ; jamais pour une proposition
 * d'IA ni vers un état terminé ; événement `policy_applied`) ; source lisible écrite par le module qui ouvre l'opération de service.
 */
import { CAPABILITY_PRECISIONS, resolveTarget, type CallTarget, type TargetLookup } from '../../../core/access';
import { sensitiveOperationLabel } from '../../../core/contracts/sensitive-operations';
import { PosError } from '../../../core/contracts/errors';
import type { FieldValues, Item, Proposal, ProposalDecisionMode, ProposalExpected, ProposalKind, ProposalStatus, Provenance } from '../../../core/contracts/entities';
import { jsonEqual } from '../../../core/domain/canonical';
import { applyFormulas } from '../../../core/domain/expressions';
import { applyFieldPatch, initialFieldValues } from '../../../core/domain/fields';
import { findState, findType, findWorkflow } from '../../../core/domain/method-model';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import type { ServiceWriteAction, ServiceWriteInput, ServiceWriteTarget } from '../types';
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
  | (ProposalSource & { kind: 'transition'; itemId: string; baseRev: number; to: string });

/* ------------------------------------------------------------------ Rattachement à une réunion (tranche uc08-E2) */

/**
 * Tranche `uc08-E2` (sécurité en lecture ; UC-08 M1, M3, UC-30, R-21, 10A ; fiche `uc08-visibilite` v14 §3, C-18 (i)) :
 * un lien `produced_by` d'un objet vers une réunion ouvre la lecture de l'objet aux invités de la réunion (port
 * `meetingGuests`, `guestsOf`). Trois contrôles le réservent à qui peut proposer depuis la réunion — règle 1 (genre
 * réservé à la création par l'API) et règle 2 (retrait) dans `handlers.ts`, règle 3 (source d'une proposition) ici.
 *
 * Communs aux trois règles :
 * - **ils ne font que resserrer** : la décision ordinaire de la méthode (dispatcher, ou décision des écritures de service)
 *   reste faite et inchangée ; un contrôle d'E2 ne peut que refuser en plus ;
 * - **à l'origine et au point, jamais au rejeu d'une opération reçue** (« le point fait foi », MC34-M-3 ; même règle
 *   que `checkedHere` de `recordings/shares.ts`) : un poste applique ce que le point a accepté, même si son propre état
 *   des droits diffère ou si le point ne connaît pas E2 ;
 * - **décision « à blanc »** (`checkServiceWrite`, sans rien écrire ni tracer) pour le compte de l'appel, sur une cible
 *   résolue par le noyau, jamais sur `sourceKind` ; **opération qui la porte** (règles 2 et 3) : l'opération de service
 *   en cours telle quelle s'il y en a une (assistant de `providers.run`…), sinon une opération formée pour le compte de
 *   l'appel, de nature `'meeting'` comme `meetings.addAgendaPoint` (nature absente de `ServiceOperationKind`, point
 *   ouvert du contrat de la coordination ; la décision ne s'en sert que pour le libellé de son message, jamais rendu
 *   ici) ; en mode individuel la décision à blanc est toujours accordée : comportement inchangé.
 *
 * **Critère « est une réunion »** : le type de l'objet porte le trait `meeting` dans la méthode de **son** projet.
 * **Limite écrite** (mineur 1 de la relecture de la v14) : ce n'est pas exactement ce qui ouvre la lecture — `guestsOf`
 * lit les participants (`meeting_participants`) de tout `to_id` d'un lien `produced_by`, sans regarder le trait. Après
 * une migration de méthode qui retire le trait d'un type conservé (EC-22 : signalé, jamais bloquant ; les éléments et
 * leurs données restent), une ancienne réunion garde ses participants et ouvre encore la lecture à ses invités, mais E2
 * la traite comme un autre élément : la règle 3 n'y demande que « Lire un objet », la règle 2 aucune décision de plus.
 * Aligner le critère sur le port `meetingGuests` demanderait que le service des propositions atteigne ce port (session
 * ou `modules/types.ts`, hors des fichiers de la tranche) ; case relevée dans `acces-rattachement-reunion.test.ts`.
 */
export const PRODUCED_BY_LINK_KIND = 'produced_by';

/** Message unique de la règle 3 : même refus pour une source inconnue et une source non accessible (aucun oracle). */
export const UNCITABLE_SOURCE_MESSAGE = 'La source indiquée n’existe pas ou ce compte ne peut pas y rattacher une proposition.';

/** Contrôles d'E2 : à l'origine et au point ; jamais au rejeu d'une opération reçue (le point fait foi). */
export function attachmentCheckedHere(s: WorkspaceSession): boolean {
  const info = s.callInfo();
  return !(info.replayed && info.replaySource === 'received');
}

/**
 * Objet désigné par un identifiant fourni par le client (source d'une proposition, `to_id` d'un lien) : `found` s'il est
 * dans la table des éléments (supprimé logiquement compris) ; `meeting` vrai si son type porte le trait `meeting` dans
 * la méthode de son projet ; `target` : cible de la décision à blanc (cible non résolue `{ projectId: null, objectId }`
 * pour un identifiant absent, comme `meetings.addAgendaPoint` : seule une permission sur tout l'espace la couvre).
 *
 * Ligne **brute**, mêmes colonnes que `lookup.item` du module `access` (finition de la relecture d'E2) : jamais
 * `ItemService.get`, qui confronte les valeurs enregistrées à la méthode et lèverait `WORKSPACE_INVALID` **avant** la
 * décision sur une ligne corrompue (la règle 2 bloquerait alors le retrait pour tous, administrateur compris, et la
 * règle 3 répondrait autrement que par le refus commun). Champs illisibles : cible sans sujet — une permission à
 * condition ne la couvre pas (refus prudent), une permission sans condition décide comme pour toute autre cible ; la
 * ligne corrompue est signalée ensuite par le service ordinaire, après la décision.
 */
export function designatedObject(s: WorkspaceSession, objectId: string): { found: boolean; meeting: boolean; target: ServiceWriteTarget } {
  const row = s.db.get<{ project_id: string; type_key: string; title: string; state: string | null; fields: string }>(
    'SELECT project_id, type_key, title, state, fields FROM items WHERE id = ?',
    objectId,
  );
  if (!row) return { found: false, meeting: false, target: { projectId: null, objectId } };
  let fields: FieldValues | null = null;
  try {
    const parsed: unknown = JSON.parse(row.fields);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) fields = parsed as FieldValues;
  } catch {
    fields = null;
  }
  const def = s.projects.methodOf(s.projects.get(row.project_id));
  return {
    found: true,
    meeting: !!findType(def, row.type_key)?.traits.includes('meeting'),
    target: {
      projectId: row.project_id,
      typeKey: row.type_key,
      objectId,
      ...(fields ? { subject: { title: row.title, state: row.state, fields } } : {}),
    },
  };
}

/**
 * Décision à blanc de `method` sur `target` pour le compte de l'appel (opération décrite plus haut) ; vrai si accordée.
 * Lecture seule : ni écriture, ni trace de refus.
 */
export function decidedForCaller(s: WorkspaceSession, action: ServiceWriteAction, method: string, target: ServiceWriteTarget, label: string): boolean {
  const info = s.callInfo();
  const actor = s.actor;
  const operation: ServiceWriteInput['operation'] = info.service ?? {
    kind: 'meeting' as string as ServiceWriteInput['operation']['kind'],
    operationId: info.operationId ?? target.objectId ?? 'rattachement',
    accountId: actor.id,
    accountName: actor.name,
    label,
  };
  return s.checkServiceWrite({ operation, action, method, target }).allowed;
}

/* ------------------------------------------------------------------ Acceptation (tranche uc08-ACCEPT) */

/** Modifications apportées à l'acceptation (titre, champs). */
export type AcceptanceOverrides = { title?: string | undefined; fields?: FieldValues | undefined } | undefined;

/** Refus unique de l'acceptation, par voie : aucun titre, aucune référence, aucune valeur (aucun oracle). */
export const ACCEPTANCE_REFUSED = {
  meeting:
    'Acceptation refusée : accepter cette proposition demande « Accepter une proposition » ou de pouvoir faire soi-même l’écriture qu’elle porte (créer, modifier ou changer l’état de l’élément), et de pouvoir lire cet élément. Demandez ces permissions à une personne qui gère les droits de l’espace.',
  core: 'Acceptation refusée : accepter cette proposition demande « Accepter une proposition » sur l’élément tel qu’il est et tel qu’il sera écrit, et de pouvoir le lire. Demandez ces permissions à une personne qui gère les droits de l’espace.',
} as const;

/**
 * Recherches de la règle de cible `proposal` du catalogue (`resolveTarget`) pour une proposition déjà lue : mêmes lignes
 * que `lookup` du module `access` (élément brut par `designatedObject` ; champs illisibles : élément sans sujet, donc
 * cible non typée du projet, refus prudent pour une permission de type ou à règle).
 */
function acceptanceLookup(s: WorkspaceSession, p: Proposal): TargetLookup {
  return {
    item: (id) => {
      const t = designatedObject(s, id).target;
      return t.projectId && t.typeKey && t.subject ? { projectId: t.projectId, typeKey: t.typeKey, subject: t.subject } : null;
    },
    isProject: (id) => !!s.db.get('SELECT 1 AS x FROM projects WHERE id = ?', id),
    projectOfEntity: () => null,
    proposal: (id) =>
      id === p.id
        ? { projectId: p.projectId, kind: p.kind, targetItemId: p.targetItemId, targetTypeKey: p.targetTypeKey, title: p.payload.title ?? '', fields: p.payload.fields ?? {} }
        : null,
  };
}

function writeTarget(t: CallTarget): ServiceWriteTarget {
  if (t.projectId === null) return t.unresolved || t.objectId ? { projectId: null, objectId: (t.unresolved ?? t.objectId)! } : { projectId: null };
  return { projectId: t.projectId, ...(t.typeKey ? { typeKey: t.typeKey } : {}), ...(t.objectId ? { objectId: t.objectId } : {}), ...(t.subject ? { subject: t.subject } : {}) };
}

/**
 * Élément visé tel qu'il est (`current`, absent pour une création) et tel qu'il serait écrit (`next`) avec les valeurs
 * retenues : proposition et modifications de l'acceptation ; création : état initial du workflow et champs calculés ;
 * modification : valeurs après modification (titre seulement s'il est proposé ou retenu, comme `decide`) ; transition :
 * l'élément tel qu'il est (`next === current`, voir plus bas). Élément visé introuvable : cible non résolue (seule une
 * permission sur tout l'espace la couvre).
 */
function acceptanceStates(s: WorkspaceSession, p: Proposal, overrides: AcceptanceOverrides): { current: ServiceWriteTarget | null; next: ServiceWriteTarget } {
  if (p.kind === 'create') {
    const def = s.projects.methodOf(s.projects.get(p.projectId));
    const type = findType(def, p.targetTypeKey);
    const title = overrides?.title?.trim() || p.payload.title;
    const given = { ...p.payload.fields, ...(overrides?.fields ?? {}) };
    const fields = type ? applyFormulas(type.fields, initialFieldValues(type.fields, given).values, title) : given;
    const state = type ? (findWorkflow(def, type.key)?.initial ?? null) : null;
    return { current: null, next: { projectId: p.projectId, typeKey: p.targetTypeKey, subject: { title, state, fields } } };
  }
  // Ligne brute (`designatedObject`) : jamais `ItemService.get`, qui répondrait autrement (introuvable, ligne corrompue)
  // avant la décision.
  const current: ServiceWriteTarget = p.targetItemId ? designatedObject(s, p.targetItemId).target : { projectId: null, objectId: p.id };
  // Transition (choix de la session, finition `uc08-ACCEPT-f`, n-2) : décidée sur l'élément **tel qu'il est**, comme
  // l'appel direct `items.transition` (dispatcher, cible `item`) ; décider aussi sur l'état visé empêcherait un compte
  // sous la règle « état = à faire » de faire avancer la moindre action.
  if (p.kind === 'transition') return { current, next: current };
  let next: ServiceWriteTarget = current;
  if (current.subject && current.projectId && current.typeKey) {
    const type = findType(s.projects.methodOf(s.projects.get(current.projectId)), current.typeKey);
    const title = overrides?.title?.trim() || (p.expected?.title !== undefined ? p.payload.title : current.subject.title);
    const patch = { ...p.payload.fields, ...(overrides?.fields ?? {}) };
    const fields = type ? applyFormulas(type.fields, applyFieldPatch(type.fields, current.subject.fields, patch).values, title) : { ...current.subject.fields, ...patch };
    next = { ...current, subject: { title, state: current.subject.state, fields } };
  }
  return { current, next };
}

/**
 * Tranche `uc08-ACCEPT` (UC-08 ; REV-RE-1, REV-DR-8, UC08-E1-LIRE ; plan de reprise du 2026-10-20, §a ; relecture
 * hostile de `91c19b20`). Décision à blanc, pour le compte de l'appel (`decidedForCaller` : décision ordinaire, permissions
 * dérivées comprises pour la lecture, toujours accordée en mode individuel), **avant toute écriture** ; jamais refaite au
 * rejeu d'une opération reçue (le point fait foi), faite à l'origine et au point. Accordée si :
 * - « Lire un objet » (`items.get`) est accordé sur l'élément tel qu'il est (modification, transition) **et** tel qu'il
 *   serait écrit (valeurs retenues ; création comprise : REV-DR-8, « Modifier comprend Voir ») ; une transition est
 *   décidée, partout, sur l'élément tel qu'il est seulement (comme `items.transition` en appel direct) ;
 * - **et** l'une des branches (REV-RE-1 : « Valider » ou « Modifier ») :
 *   - « Valider » : la décision de `proposals.accept` sur sa cible du catalogue (règle de cible du catalogue elle-même,
 *     `resolveTarget` : élément visé, ou projet, type et valeurs proposées d'une création) **et** sur la même cible avec
 *     l'élément tel qu'il serait écrit (valeurs retenues, modifications de l'acceptation comprises) ;
 *   - « écriture » (voie `meeting` seulement ; la voie du noyau est déjà décidée sur « Accepter une proposition » par le
 *     dispatcher) : `items.create` sur l'élément à créer ; `items.update` sur l'élément tel qu'il est **et** tel qu'il
 *     serait ; `items.transition` sur l'élément tel qu'il est.
 * Refus : `FORBIDDEN`, un message unique par voie (`ACCEPTANCE_REFUSED`), `reason: 'proposal_acceptance'`.
 */
export function assertAcceptance(s: WorkspaceSession, p: Proposal, overrides: AcceptanceOverrides, path: 'meeting' | 'core'): void {
  if (!attachmentCheckedHere(s)) return;
  const label = `Acceptation d’une proposition (${p.id})`;
  const allowed = (action: ServiceWriteAction, method: string, target: ServiceWriteTarget) => decidedForCaller(s, action, method, target, label);
  const { current, next } = acceptanceStates(s, p, overrides);
  const states = current ? (next === current ? [current] : [current, next]) : [next];
  const catalog = writeTarget(resolveTarget(CAPABILITY_PRECISIONS['proposals.accept']!.target, { id: p.id }, acceptanceLookup(s, p)));
  const written: ServiceWriteTarget = catalog.subject && next.subject ? { ...catalog, subject: next.subject } : catalog;
  const reads = () => states.every((t) => allowed('update', 'items.get', t));
  const validates = () => allowed('decide', 'proposals.accept', catalog) && allowed('decide', 'proposals.accept', written);
  const writes = () =>
    path === 'meeting' &&
    (p.kind === 'create'
      ? allowed('create', 'items.create', next)
      : states.every((t) => (p.kind === 'transition' ? allowed('transition', 'items.transition', t) : allowed('update', 'items.update', t))));
  if (reads() && (validates() || writes())) return;
  throw new PosError('FORBIDDEN', ACCEPTANCE_REFUSED[path], { reason: 'proposal_acceptance' });
}

const STALE_MESSAGE = 'Proposition périmée : l’élément a changé depuis la proposition. Rien n’a été modifié ; rejetez-la ou demandez une nouvelle proposition.';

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
  decisionMode: r.decision_mode ?? 'human',
  decisionRef: r.decision_ref ?? null,
  decisionOperationId: r.decision_operation ?? null,
  sourceLabel: r.source_label ?? null,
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
      // Fuite n° 11 (EQUIPE-DROITS 1a, CH-264) : projet introuvable décidé comme un projet non lu pendant une opération de service.
      const project = this.s.projects.getForWrite(params.projectId, 'propose', 'proposals.create');
      this.s.projects.assertWritable(project);
      const def = this.s.projects.methodOf(project);
      if (params.sourceId) {
        // Règle 3 d'E2 : avant « introuvable » et « La source doit appartenir au projet. », qui diraient l'existence ou
        // le projet d'une source que le compte ne peut pas citer.
        this.assertCitableSource(project.id, params.sourceId);
        const source = this.s.items.get(params.sourceId);
        if (source.projectId !== project.id) throw new PosError('VALIDATION', 'La source doit appartenir au projet.');
      }
      let kind: ProposalKind = 'create';
      let typeKey: string;
      let payload: { title: string; fields: FieldValues };
      let target: Item | null = null;
      let expected: ProposalExpected | null = null;
      let toState: string | null = null;
      let subject: { title: string; state: string | null; fields: FieldValues };
      if (params.kind === 'update' || params.kind === 'transition') {
        kind = params.kind;
        target = this.targetOf(project.id, params.itemId, params.baseRev);
        const type = findType(def, target.typeKey);
        if (!type) throw new PosError('VALIDATION', `Le type « ${target.typeKey} » n’existe plus dans la méthode du projet.`);
        typeKey = type.key;
        if (params.kind === 'update') {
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
          const patched = applyFieldPatch(type.fields, target.fields, patch);
          if (patched.issues.length) throw new PosError('VALIDATION', 'La proposition contient des valeurs invalides.', patched.issues);
          const changedKeys = Object.keys(patch).filter((k) => !jsonEqual(patched.values[k] ?? null, target!.fields[k] ?? null));
          const titleChanged = title !== undefined && title !== target.title;
          if (!titleChanged && changedKeys.length === 0) throw new PosError('VALIDATION', 'La proposition ne change rien à l’élément.');
          expected = {
            ...(titleChanged ? { title: target.title } : {}),
            fields: Object.fromEntries(changedKeys.map((k) => [k, target!.fields[k] ?? null])),
          };
          payload = { title: titleChanged ? title! : target.title, fields: Object.fromEntries(changedKeys.map((k) => [k, patched.values[k] ?? null])) };
          subject = { title: payload.title, state: target.state, fields: patched.values };
        } else {
          const workflow = findWorkflow(def, type.key);
          if (!workflow) throw new PosError('VALIDATION', `Le type « ${type.label} » n’a pas de statuts.`);
          if (!this.s.items.availableTransitions(target.id).some((t) => t.to === params.to)) {
            throw new PosError('VALIDATION', `Aucune transition de « ${target.state ?? '—'} » vers « ${params.to} » dans les statuts du type « ${type.label} ».`);
          }
          expected = { state: target.state };
          toState = params.to;
          payload = { title: target.title, fields: {} };
          subject = { title: target.title, state: toState, fields: target.fields };
        }
      } else {
        const type = findType(def, params.targetTypeKey);
        if (!type) throw new PosError('VALIDATION', `Le type « ${params.targetTypeKey} » n’existe pas dans la méthode du projet.`);
        typeKey = type.key;
        const { values, issues } = initialFieldValues(type.fields, params.payload.fields ?? {});
        if (issues.length) throw new PosError('VALIDATION', 'La proposition contient des valeurs invalides.', issues);
        payload = { title: params.payload.title.trim(), fields: values };
        subject = { title: payload.title, state: null, fields: values };
      }
      this.s.authorizeServiceWrite('propose', 'proposals.create', {
        projectId: project.id,
        typeKey,
        ...(target ? { objectId: target.id } : params.sourceId ? { objectId: params.sourceId } : {}),
        subject,
        proposalKind: kind,
      });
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

  /**
   * Règle 3 d'E2 : la source d'une proposition (`sourceId`, quel que soit `sourceKind`) est contrôlée par le noyau, car
   * l'acceptation d'une création pose un lien `produced_by` vers elle (`decide`). Source dont le type porte le trait
   * `meeting` : décision à blanc de « Créer une proposition depuis une réunion » (`meetings.createProposal`) sur elle ;
   * autre source : décision à blanc de « Lire un objet » (`items.get`, permissions dérivées comprises) ; source absente :
   * `items.get` sur la cible non résolue. Refus : `FORBIDDEN` (refus d'une seule proposition pour `providers.run`),
   * **un seul message** pour une source inconnue et une source non accessible, sans titre ni référence, détails sans
   * capacité (elle dirait si la source est une réunion). Jamais au rejeu d'une opération reçue ; en mode individuel,
   * toujours accordée. Réemployée par E2-b (refus avant l'envoi d'un appel direct à l'assistant).
   */
  assertCitableSource(projectId: string, sourceId: string): void {
    if (!attachmentCheckedHere(this.s)) return;
    const source = designatedObject(this.s, sourceId);
    const method = source.meeting ? 'meetings.createProposal' : 'items.get';
    if (decidedForCaller(this.s, 'propose', method, source.target, `Source d’une proposition du projet ${projectId}`)) return;
    throw new PosError('FORBIDDEN', UNCITABLE_SOURCE_MESSAGE, { reason: 'proposal_source' });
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

  /** Cible de la décision d'une proposition (P3-2, revue P31-13) : projet, type visé, objet visé s'il y en a un. */
  private decisionTarget(p: Proposal): ServiceWriteTarget {
    return { projectId: p.projectId, typeKey: p.targetTypeKey, ...(p.targetItemId ? { objectId: p.targetItemId } : {}), proposalKind: p.kind };
  }

  /**
   * Validation par une personne (D-08) : l'acteur courant accepte, avec ou sans modification. Tranche `uc08-ACCEPT` :
   * décision de l'acceptation (`assertAcceptance`, voie du noyau) avant toute écriture — « Accepter une proposition »
   * aussi sur l'élément tel qu'il sera écrit (valeurs retenues), et lecture de l'élément. `acceptanceDecided` : réservé
   * au module Réunions, qui vient de prendre cette décision pour sa voie (jamais passé par l'API : le gestionnaire
   * `proposals.accept` ne transmet que les paramètres).
   */
  accept(
    params: { id: string; overrides?: { title?: string | undefined; fields?: FieldValues | undefined } | undefined; note?: string | undefined },
    options?: { acceptanceDecided?: boolean },
  ): { proposal: Proposal; item: Item } {
    this.assertHumanDecision();
    return this.s.tx(() => {
      const p = this.get(params.id);
      if (!options?.acceptanceDecided) assertAcceptance(this.s, p, params.overrides, 'core');
      return this.decide(p, { mode: 'human', decidedBy: this.s.actor.name, note: params.note?.trim() || null, overrides: params.overrides });
    });
  }

  /**
   * Une décision humaine n'est jamais prise dans une opération de service (connecteur, import, extension, assistant) :
   * elle y serait tracée comme la validation du compte du poste (revue de levée LP36-1). Une politique passe par
   * `applyByPolicy`.
   */
  private assertHumanDecision(): void {
    if (this.s.callInfo().service) {
      throw new PosError('FORBIDDEN', 'Une proposition ne s’accepte ni ne se rejette dans une opération de service : validation par une personne, ou application par une politique.');
    }
  }

  /**
   * **Application par politique** (RC-01, RC-04 ; revue P3-6, P36-5) : une politique de l'espace applique la proposition
   * sans confirmation ligne à ligne. Réservée au module qui l'exécute (aucune méthode d'API), **dans une opération de
   * service** (`session.runServiceOperation`, compte qui a configuré ou lancé l'opération) ; la décision d'accès des
   * écritures de service s'applique à l'objet visé. Refusée pour une proposition d'IA (D-08 : toujours validée par une
   * personne), pour une proposition d'une autre source que l'opération (LP36-3), pour une transition vers un état
   * terminé (catégorie sensible « Décision arrivant dans un état terminé », toujours confirmée) et pour une transition
   * dont le workflow exige un commentaire (LP36-2) ; jamais de justification par défaut. Tracée comme telle : mode
   * `policy`, politique, opération, compte ; événement `policy_applied` ; provenance `policy` d'un objet créé.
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
          throw new PosError('CONFLICT', 'Confirmation d’une personne requise : ce changement d’état exige un commentaire.', { proposalId: p.id, reason: 'comment_required' });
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
    this.s.authorizeServiceWrite('decide', 'proposals.accept', this.decisionTarget(p));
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
      // Lien posé par le service (règle 1 d'E2 : réservé au noyau). Limite écrite (fiche §2.8) : une proposition déjà en
      // attente avec une source posée avant E2, ou reçue d'un point ancien, crée encore le lien à son acceptation.
      if (p.sourceId) this.s.links.create({ projectId: p.projectId, fromId: item.id, toId: p.sourceId, kind: PRODUCED_BY_LINK_KIND });
    } else {
      // Périmée (objet changé ou supprimé depuis la proposition) : refus, rien n'est écrasé. La lecture et l'écriture sont
      // dans la même transaction synchrone : aucune course possible entre les deux.
      if (p.stale || p.targetItemId === null || p.baseRev === null) throw new PosError('CONFLICT', STALE_MESSAGE, { proposalId: p.id });
      if (p.kind === 'update') {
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
          rev: p.baseRev,
          ...(title !== undefined ? { title } : {}),
          ...(Object.keys(fields).length ? { fields } : {}),
          correlationId: p.id,
        });
      } else {
        if (d.overrides) throw new PosError('VALIDATION', 'Une proposition de transition s’accepte sans modification.');
        // Aucune justification par défaut (P36-3) : une transition qui exige un commentaire exige une note.
        item = this.s.items.transition({ id: p.targetItemId, rev: p.baseRev, to: p.toState!, ...(d.note ? { comment: d.note } : {}), correlationId: p.id });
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

  /**
   * K-15, MC16-K-5, MC17-R-5 (chantier R) : enregistre, telle que le point l'a prise, la décision d'une proposition que ce
   * poste ne peut pas rejouer (proposition périmée ici), avec sa ligne d'historique écrite par `session.record()`
   * (heure et auteur du point, `recordedAs` ; écouteurs avertis). Aucun contenu n'est appliqué (ni objet créé ni
   * modifié). Une décision locale contraire est **remplacée** (la décision de l'équipe fait foi) et l'état local d'avant
   * est rendu (`previous`) pour que K le présente. Idempotent sur l'opération du point (`decision_operation`) : un
   * second appel avec la même opération ne change rien (`changed: false`). Décision du point **de même statut** qu'une
   * décision locale déjà prise (autre opération, MC18-R-2, règle de la coordination, choix réversible) : rien n'est
   * remplacé (objet résultat, auteur, date et note locaux gardés, aucune ligne d'historique) ; seule l'opération du point
   * est inscrite (`decision_operation`), et seulement si la proposition n'en porte aucune et que la décision locale ne
   * vient pas d'une politique (MC19-R-2) ; `changed: false`. Appelée par la synchronisation de K (`alignReceivedDecision`,
   * `src/backend/modules/sync/service.ts`) dans son opération de réception, où la transaction suit le même crochet de
   * capture que les écritures de réception de K (aucun renvoi au point) (MC19-R-5).
   */
  recordReplicatedDecision(params: ReplicatedDecision): ReplicatedDecisionResult {
    return this.s.tx(() => {
      const row = this.s.db.get<ProposalRow>('SELECT * FROM proposals WHERE id = ?', params.id);
      if (!row) throw notFound('Proposition', params.id);
      const previous = snapshotDecision(row);
      if (row.decision_operation === params.pointOperationId && row.status === params.status) {
        return { proposal: this.get(row.id), previous, changed: false };
      }
      if (row.status === params.status) {
        // MC19-R-2 : une opération déjà portée (du point, ou d'une politique) ou une décision de politique n'est jamais
        // écrasée (les écritures d'une exécution d'extension se comptent par `decision_operation`).
        if (row.decision_operation === null && row.decision_mode !== 'policy') {
          this.s.db.run('UPDATE proposals SET decision_operation = ? WHERE id = ?', params.pointOperationId, row.id);
        }
        return { proposal: this.get(row.id), previous, changed: false };
      }
      const mode: ProposalDecisionMode = params.decisionMode ?? 'human';
      const note = params.note?.trim() || null;
      const result = params.status === 'accepted' ? (params.resultItemId ?? null) : null;
      this.s.db.run(
        `UPDATE proposals SET status = ?, decided_at = ?, decided_by = ?, decision_note = ?, result_item_id = ?, decision_mode = ?, decision_ref = ?, decision_operation = ? WHERE id = ?`,
        params.status,
        params.decidedAt,
        params.decidedBy.name,
        note,
        result,
        mode,
        mode === 'policy' ? (params.decisionRef ?? null) : null,
        params.pointOperationId,
        row.id,
      );
      this.s.record({
        projectId: row.project_id,
        entityKind: 'proposal',
        entityId: row.id,
        // Action cohérente avec `accept` et `reject` du noyau (`policy_applied` pour une politique).
        action: params.status === 'rejected' ? 'rejected' : mode === 'policy' ? 'policy_applied' : 'accepted',
        data: {
          note,
          receivedFromPoint: true,
          syncOperation: params.pointOperationId,
          ...(previous.status !== 'pending' && previous.status !== params.status ? { replaced: previous.status } : {}),
          ...(mode === 'policy' ? { mode: 'policy', policy: params.decisionRef ?? null } : {}),
        },
        correlationId: row.id,
        recordedAs: { at: params.decidedAt, actorId: params.decidedBy.accountId, actorName: `${params.decidedBy.name} — décision reçue du point` },
      });
      return { proposal: this.get(row.id), previous, changed: true };
    });
  }

  /**
   * Remise « en attente » d'une proposition décidée sur ce poste, avant le rejeu d'une acceptation du point (chemin de K :
   * rejetée ici, acceptée au point). Idempotente : une proposition déjà en attente est rendue telle quelle. Tracée
   * (heure et auteur du point). Rend l'état d'avant.
   */
  resetReplicatedDecision(params: { id: string; pointOperationId: string; decidedBy: { accountId: string | null; name: string }; at: string }): ReplicatedDecisionResult {
    return this.s.tx(() => {
      const row = this.s.db.get<ProposalRow>('SELECT * FROM proposals WHERE id = ?', params.id);
      if (!row) throw notFound('Proposition', params.id);
      const previous = snapshotDecision(row);
      if (row.status === 'pending') return { proposal: this.get(row.id), previous, changed: false };
      this.s.db.run(
        `UPDATE proposals SET status = 'pending', decided_at = NULL, decided_by = NULL, decision_note = NULL, result_item_id = NULL, decision_mode = 'human', decision_ref = NULL, decision_operation = NULL WHERE id = ?`,
        row.id,
      );
      this.s.record({
        projectId: row.project_id,
        entityKind: 'proposal',
        entityId: row.id,
        action: 'reset_from_point',
        data: { receivedFromPoint: true, syncOperation: params.pointOperationId, replaced: previous.status },
        correlationId: row.id,
        recordedAs: { at: params.at, actorId: params.decidedBy.accountId, actorName: `${params.decidedBy.name} — décision reçue du point` },
      });
      return { proposal: this.get(row.id), previous, changed: true };
    });
  }
}

/** Décision reçue du point (K-15) : voir `ProposalService.recordReplicatedDecision`. */
export interface ReplicatedDecision {
  id: string;
  status: 'accepted' | 'rejected';
  decidedBy: { accountId: string | null; name: string };
  /** Horodatage de l'opération du point (ISO). */
  decidedAt: string;
  /** Opération du point : idempotence, inscrite dans `decision_operation` et dans la ligne d'historique. */
  pointOperationId: string;
  decisionMode?: ProposalDecisionMode;
  decisionRef?: string | null;
  note?: string | null;
  /** Objet visé s'il existe sur ce poste (acceptation), sinon `null`. */
  resultItemId?: string | null;
}

/** État de la décision d'une proposition sur ce poste, avant l'enregistrement de celle du point. */
export interface DecisionSnapshot {
  status: ProposalStatus;
  decidedAt: string | null;
  decidedBy: string | null;
  resultItemId: string | null;
  decisionMode: ProposalDecisionMode;
  decisionOperationId: string | null;
}

export interface ReplicatedDecisionResult {
  proposal: Proposal;
  previous: DecisionSnapshot;
  /** Faux si la décision n'a pas changé : même opération du point déjà enregistrée, même statut déjà décidé ici (seule
   * l'opération du point est alors inscrite), ou déjà en attente. */
  changed: boolean;
}

function snapshotDecision(row: ProposalRow): DecisionSnapshot {
  return {
    status: row.status,
    decidedAt: row.decided_at,
    decidedBy: row.decided_by,
    resultItemId: row.result_item_id,
    decisionMode: row.decision_mode ?? 'human',
    decisionOperationId: row.decision_operation ?? null,
  };
}
