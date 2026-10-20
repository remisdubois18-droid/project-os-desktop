/**
 * Citations d'éléments par une réunion (tranche FRR `fuites-reunion-reponses`, UC-08 M1-d ; fiche `uc08-visibilite`
 * v17 §2.3 ; décisions du propriétaire du 18 octobre 2026, D-UC08-7 (1) et D-UC08-8 (b)).
 *
 * **La réunion montre ce qu'elle a écrit ; elle ne lit pas l'élément.** Le texte consigné par la réunion est rendu tel
 * quel ; ce qui vient de l'élément lui-même (champs, état actuel, révision, « périmée », valeurs avant) est retiré tant
 * que le compte ne lit pas l'élément ; les champs proposés pour un élément illisible aussi. Identifiant et référence d'un
 * élément dont le titre est rendu le sont aussi ; l'ouverture reste refusée par `items.get`.
 *
 * Fonctions **pures**, une par information (une seule règle sur chaque canal) : la décision « le compte lit-il
 * l'élément ? » et la lecture de l'événement `created` sont faites par l'appelant (`access/service.ts`, lectures par
 * lots), jamais ici.
 * - `proposalFor` (i2, i3, i6) : proposition d'une réunion ;
 * - `producedFor` (i1) : entrée réduite d'un objet créé par la réunion, de forme `Item` (modèle `itemFromCopy`,
 *   `core/items.ts`) ;
 * - `meetingCreations` (i1 restreint) : objets que la réunion a créés, seuls à pouvoir être rendus réduits ;
 * - `reducedCreations` (i1) : entrées réduites de ces objets pour un compte, **une seule règle** pour `produced[]` et
 *   `resultItem` ; elle ne prend ni l'état actuel de l'objet ni sa suppression : leur présence n'en dépend pas ;
 * - `creationRecordOf` : titre consigné, lu dans l'événement `created` de l'objet (immuable : historique en ajout seul).
 */
import type { MeetingProposal } from '../../../core/contracts/api/meetings';
import type { Item, Proposal, Provenance } from '../../../core/contracts/entities';

/**
 * Ce que l'événement `created` d'un objet consigne (`ItemService.create`) : référence, type, titre retenu à la création
 * et provenance. Source unique du titre d'un objet créé par la réunion (C-15) — jamais le titre actuel de l'objet (il
 * dirait un renommage), ni le titre proposé (l'acceptation peut le modifier).
 */
export interface CreationRecord {
  id: string;
  projectId: string;
  typeKey: string;
  ref: string;
  title: string;
  /** Proposition dont l'acceptation a créé l'objet (provenance consignée), sinon `null`. */
  proposalId: string | null;
  origin: Provenance;
}

/** Ligne de l'événement `created` d'un objet (`events`, `entity_kind = 'item'`). */
export interface CreationEventRow {
  entity_id: string;
  project_id: string | null;
  data: string | null;
}

/**
 * Titre consigné d'un objet, lu dans son événement `created`. Données illisibles ou incomplètes : `null` (refus
 * prudent : l'objet n'est pas rendu).
 */
export function creationRecordOf(row: CreationEventRow): CreationRecord | null {
  if (!row.project_id || !row.data) return null;
  let data: unknown;
  try {
    data = JSON.parse(row.data);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object') return null;
  const d = data as { ref?: unknown; typeKey?: unknown; title?: unknown; origin?: unknown };
  if (typeof d.ref !== 'string' || typeof d.typeKey !== 'string' || typeof d.title !== 'string') return null;
  const origin = provenanceOf(d.origin);
  if (!origin) return null;
  return { id: row.entity_id, projectId: row.project_id, typeKey: d.typeKey, ref: d.ref, title: d.title, proposalId: origin.kind === 'proposal' ? origin.proposalId : null, origin };
}

/** Provenance consignée, contrôlée champ par champ (rien d'autre n'est repris de l'événement). */
function provenanceOf(value: unknown): Provenance | null {
  if (!value || typeof value !== 'object') return null;
  const o = value as Record<string, unknown>;
  if (o.kind === 'manual') return { kind: 'manual' };
  if (o.kind !== 'proposal') return null;
  if (typeof o.proposalId !== 'string' || typeof o.sourceKind !== 'string' || typeof o.validatedBy !== 'string' || typeof o.validatedAt !== 'string' || typeof o.modified !== 'boolean') return null;
  if (o.sourceId !== null && typeof o.sourceId !== 'string') return null;
  if (o.policy !== undefined && typeof o.policy !== 'string') return null;
  return {
    kind: 'proposal',
    proposalId: o.proposalId,
    sourceKind: o.sourceKind,
    sourceId: o.sourceId as string | null,
    validatedBy: o.validatedBy,
    validatedAt: o.validatedAt,
    modified: o.modified,
    ...(typeof o.policy === 'string' ? { policy: o.policy } : {}),
  };
}

/** Élément dont dépend la lecture d'une proposition : l'objet créé (création), l'objet visé (modification, transition). */
export function citedItemOf(p: Proposal): string | null {
  return p.kind === 'create' ? p.resultItemId : p.targetItemId;
}

/**
 * Proposition d'une réunion pour un compte (§2.3) — `readsItem` : le compte lit l'élément cité (`citedItemOf`).
 * - élément lu : inchangée ;
 * - i3 : création en attente ou rejetée — rendue entière (texte de la réunion, aucun élément n'existe) ;
 * - i2 : création acceptée, objet créé illisible — titre proposé et `resultItemId` rendus, champs proposés retirés ;
 * - i6 : modification ou transition d'un élément illisible — titre de la proposition, `targetItemId` et `resultItemId`
 *   rendus ; champs proposés, valeurs avant (`expected`), état visé, révision lue neutres et `stale` faux (il dirait que
 *   l'élément a changé).
 */
export function proposalFor(p: Proposal, readsItem: boolean): Proposal {
  if (readsItem) return p;
  if (p.kind === 'create') return p.status === 'accepted' ? { ...p, payload: { title: p.payload.title, fields: {} } } : p;
  return { ...p, payload: { title: p.payload.title, fields: {} }, expected: null, toState: null, baseRev: null, stale: false };
}

/**
 * i1 restreint : objets créés par l'acceptation d'une proposition **de création** listée dans la réunion, avec cette
 * proposition. Un objet relié à la réunion par un lien `produced_by` posé autrement (tiers, point ancien) n'y figure
 * pas : rendre son titre ferait de la réunion un oracle de titres (fiche §1.9, rev12).
 */
export function meetingCreations(proposals: readonly MeetingProposal[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const { proposal: p } of proposals) if (p.kind === 'create' && p.status === 'accepted' && p.resultItemId) out.set(p.resultItemId, p.id);
  return out;
}

/**
 * i1 : entrée réduite d'un objet créé par la réunion, que le compte ne lit pas — rendue seulement si l'événement
 * `created` de l'objet consigne sa création par **cette** proposition (`proposalId`) dans ce projet ; sinon `null`.
 * Référence, type, titre consigné et provenance (écrite à l'acceptation) ; état, champs, phase, auteurs, dates et
 * révision neutres ; jamais « supprimé ».
 */
export function producedFor(record: CreationRecord | undefined, created: { id: string; projectId: string; proposalId: string }): Item | null {
  if (!record || record.id !== created.id || record.projectId !== created.projectId || record.proposalId !== created.proposalId) return null;
  return {
    id: record.id,
    projectId: record.projectId,
    typeKey: record.typeKey,
    ref: record.ref,
    title: record.title,
    state: null,
    fields: {},
    phase: null,
    origin: record.origin,
    createdAt: '',
    createdBy: '',
    updatedAt: '',
    updatedBy: '',
    rev: 0,
    deletedAt: null,
  };
}

/**
 * i1 : entrées réduites des objets créés par la réunion que le compte ne lit pas (`readsItem` faux), par objet. Source
 * unique de `produced[]` et de `resultItem` pour ces objets (relecture hostile de FRR, majeur 1) : la présence d'une
 * entrée ne dépend que des propositions de la réunion (création acceptée listée, `resultItemId`), de la lecture de
 * l'objet et de son événement `created` — jamais de sa suppression ni de son état actuel, qu'un compte qui ne lit pas
 * l'objet ne doit pas pouvoir déduire par différence (suppression puis rétablissement : même réponse). Ordre : celui
 * des propositions de la réunion.
 */
export function reducedCreations(proposals: readonly MeetingProposal[], readsItem: (id: string) => boolean, records: ReadonlyMap<string, CreationRecord>): Map<string, Item> {
  const out = new Map<string, Item>();
  for (const { proposal: p } of proposals) {
    if (p.kind !== 'create' || p.status !== 'accepted' || !p.resultItemId || out.has(p.resultItemId) || readsItem(p.resultItemId)) continue;
    const entry = producedFor(records.get(p.resultItemId), { id: p.resultItemId, projectId: p.projectId, proposalId: p.id });
    if (entry) out.set(p.resultItemId, entry);
  }
  return out;
}
