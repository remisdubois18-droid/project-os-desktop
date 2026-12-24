/**
 * Suivi des livrables (D-574, UC-09) : où en est chaque livrable (à produire, remis, validé), qui le produit, qui le valide, son retard,
 * ses documents et ses réserves ; remises et refus retrouvés dans l'historique. Un type porte l'usage « livrable » ; `modules.deliverables`
 * ajoute la remise et la validation. Fonctions pures.
 */
import type { HistoryEvent, Item, Link } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { dayNumber } from '../domain/dates';
import { displayValue } from '../domain/fields';
import { findState, findType, findWorkflow, roleDate, roleField, stateCategory, typesWithTrait } from '../domain/method-model';
import { checkTransition } from '../domain/workflow';
import { withoutUndoneMoves } from '../domain/undone-moves';
import { actionTypeKeys, firstDraft, linkedDraft, linksByItem, type ItemDraft } from '../raid/treatments';
import { DELIVERABLE_LINK_KIND } from '../documents/deliverable-item';
import { resolveQualityConfig } from '../quality/config';
import { allReserveLines } from '../quality/reserve-lines';
import type { DeliverablesConfig, DeliverableTypeConfig } from './config';

/** Lien « réserve sur un livrable » : de la réserve vers le livrable. */
export const RESERVE_LINK_KIND = 'reserve_on';

export type DeliverableStatus = 'open' | 'submitted' | 'accepted' | 'dropped';
export interface DeliverableRef {
  id: string;
  ref: string;
  title: string;
}

export interface DeliverableRow extends DeliverableRef {
  typeKey: string;
  stateLabel: string;
  status: DeliverableStatus;
  owner: string | null;
  acceptor: string | null;
  criteria: string | null;
  due: string | null;
  /** Jours de retard d'un livrable qui n'est ni validé ni abandonné. */
  late: number;
  documents: DeliverableRef[];
  /** Réserves reliées ; une réserve annulée n'est pas comptée. */
  reserves: (DeliverableRef & { done: boolean })[];
}

export const deliverableConfigOf = (config: DeliverablesConfig | null, typeKey: string): DeliverableTypeConfig | undefined => config?.types.find((t) => t.typeKey === typeKey);

const ORDER: Record<DeliverableStatus, number> = { submitted: 0, open: 1, accepted: 2, dropped: 3 };

/** Livrables du projet : remis d'abord (une réponse est attendue), puis à produire par échéance, puis validés et abandonnés. */
export function deliverableRows(def: MethodDefinition, config: DeliverablesConfig | null, items: readonly Item[], links: readonly Link[], today: string): DeliverableRow[] {
  const types = new Set(typesWithTrait(def, 'deliverable').map((t) => t.key));
  const byId = new Map(items.filter((i) => !i.deletedAt).map((i) => [i.id, i]));
  const refOf = (i: Item): DeliverableRef => ({ id: i.id, ref: i.ref, title: i.title });
  const linksOf = linksByItem(links);
  const linked = (id: string, kind: string): Item[] => {
    const out = new Map<string, Item>();
    for (const l of linksOf(id)) {
      if (l.kind !== kind) continue;
      const other = l.fromId === id ? byId.get(l.toId) : l.toId === id ? byId.get(l.fromId) : undefined;
      if (other && other.id !== id) out.set(other.id, other);
    }
    return [...out.values()];
  };
  const rows: DeliverableRow[] = [];
  for (const item of byId.values()) {
    if (!types.has(item.typeKey)) continue;
    const type = findType(def, item.typeKey)!;
    const cfg = deliverableConfigOf(config, item.typeKey);
    const category = stateCategory(def, item.typeKey, item.state);
    const status: DeliverableStatus = category === 'cancelled' ? 'dropped' : category === 'done' ? 'accepted' : cfg && item.state === cfg.submittedState ? 'submitted' : 'open';
    const text = (key: string | undefined): string | null => {
      const field = type.fields.find((f) => f.key === key);
      return field ? displayValue(field, item.fields[field.key]).trim() || null : null;
    };
    const due = roleDate(type, item.fields, 'due', 'date');
    const running = status === 'open' || status === 'submitted';
    rows.push({
      ...refOf(item),
      typeKey: item.typeKey,
      stateLabel: findState(findWorkflow(def, item.typeKey), item.state)?.label ?? item.state ?? '',
      status,
      owner: text(roleField(type, 'assignee')?.key),
      acceptor: text(cfg?.acceptorField),
      criteria: text(cfg?.criteriaField),
      due,
      late: running && due && due < today ? dayNumber(today) - dayNumber(due) : 0,
      documents: linked(item.id, DELIVERABLE_LINK_KIND).map(refOf),
      reserves: linked(item.id, RESERVE_LINK_KIND)
        .filter((r) => stateCategory(def, r.typeKey, r.state) !== 'cancelled')
        .map((r) => ({ ...refOf(r), done: stateCategory(def, r.typeKey, r.state) === 'done' })),
    });
  }
  return rows.sort((a, b) => ORDER[a.status] - ORDER[b.status] || (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.ref.localeCompare(b.ref, 'fr', { numeric: true }));
}

export interface DeliverableCounts {
  total: number;
  submitted: number;
  late: number;
  accepted: number;
  /** Réserves encore à lever. */
  reserves: number;
}

/** Nombres de tête ; les livrables abandonnés ne comptent pas. */
export function deliverableCounts(rows: readonly DeliverableRow[]): DeliverableCounts {
  const kept = rows.filter((r) => r.status !== 'dropped');
  return {
    total: kept.length,
    submitted: kept.filter((r) => r.status === 'submitted').length,
    late: kept.filter((r) => r.late > 0).length,
    accepted: kept.filter((r) => r.status === 'accepted').length,
    reserves: new Set(kept.flatMap((r) => r.reserves.filter((x) => !x.done).map((x) => x.id))).size,
  };
}

/** Une étape de la vie d'un livrable, la plus récente d'abord. */
export interface DeliverableStep {
  kind: 'submitted' | 'accepted' | 'refused';
  at: string;
  by: string | null;
  comment: string | null;
}

/** Remises, validations et refus d'un livrable, d'après ses changements de statut. */
export function deliverableSteps(cfg: DeliverableTypeConfig, events: readonly HistoryEvent[]): DeliverableStep[] {
  return withoutUndoneMoves(events)
    .sort((a, b) => b.seq - a.seq)
    .flatMap((e): DeliverableStep[] => {
      const change = e.changes.find((c) => c.field === 'state');
      if (e.action !== 'transitioned' || !change) return [];
      const kind = change.after === cfg.submittedState ? 'submitted' : change.after === cfg.acceptedState ? 'accepted' : change.after === cfg.reworkState && change.before === cfg.submittedState ? 'refused' : null;
      const comment = (e.data as { comment?: unknown } | null)?.comment;
      return kind ? [{ kind, at: e.at, by: e.actorName, comment: typeof comment === 'string' && comment.trim() ? comment.trim() : null }] : [];
    });
}

/** Brouillon d'une réserve : le type des réserves de la recette, sinon la première action ; `null` : la méthode n'a aucun type utilisable. */
function reserveDraft(def: MethodDefinition, row: DeliverableRef, line: string): ItemDraft | null {
  const quality = resolveQualityConfig(def).config?.reserves?.typeKey;
  return firstDraft([...(quality ? [quality] : []), ...actionTypeKeys(def)].map((k) => linkedDraft(def, k, line, [line, `Réserve sur le livrable ${row.ref} « ${row.title} ».`])));
}

/** Type des réserves ; `null` : la méthode n'a aucun type pour les suivre. */
export const reserveTypeKey = (def: MethodDefinition): string | null => reserveDraft(def, { id: '', ref: '', title: '' }, 'x')?.typeKey ?? null;

/**
 * Une réserve par ligne écrite, puces et doublons retirés comme pour un jalon ; le texte entier est gardé dans la description. Aucune limite
 * de nombre : le livrable validé n'offre plus ce geste, une ligne laissée de côté serait perdue.
 */
export const reserveDrafts = (def: MethodDefinition, row: DeliverableRef, text: string): ItemDraft[] => allReserveLines(text).flatMap((line) => reserveDraft(def, row, line) ?? []);

/** Comment un livrable peut passer à un statut : d'un clic, avec un commentaire, par sa fiche (condition à remplir), ou pas du tout. */
export type DeliverableMove = 'direct' | 'comment' | 'sheet' | 'none';

export function deliverableMove(def: MethodDefinition, item: Pick<Item, 'typeKey' | 'title' | 'state' | 'fields'>, to: string): DeliverableMove {
  const type = findType(def, item.typeKey);
  const workflow = findWorkflow(def, item.typeKey);
  if (!type || !workflow || item.state === to) return 'none';
  const check = checkTransition(workflow, item, to, type.fields, type.key);
  if (check.allowed) return check.commentRequired ? 'comment' : 'direct';
  return check.transition ? 'sheet' : 'none';
}
