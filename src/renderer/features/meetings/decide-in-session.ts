/**
 * Règles et enchaînement de « Enregistrer la décision prise en séance » (D-422, FUN-N20), sans écran : champs exigés par la
 * transition de la méthode que le dialogue demande, refus qui resteraient, et les appels faits dans un seul lot (`withBatch`).
 */
import type { FieldValues, Item, TransitionOption } from '../../../core/contracts/entities';
import type { Condition, FieldDef, MethodDefinition, TransitionDef } from '../../../core/contracts/method';
import { evaluateAll } from '../../../core/domain/conditions';
import { isEmpty } from '../../../core/domain/fields';
import { findType, findWorkflow } from '../../../core/domain/method-model';
import { matchingTransitions, transitionAsks } from '../../../core/domain/workflow';
import { DECIDED_IN } from '../../../core/raid/decisions';
import type { CallFn } from '../../api/client';

const hasLinked = (c: Condition): boolean => c.op === 'linked' || ((c.op === 'all' || c.op === 'any') && c.conditions.some(hasLinked)) || (c.op === 'not' && hasLinked(c.condition));
const filledKeys = (c: Condition): string[] => (c.op === 'filled' ? [c.field] : c.op === 'all' ? c.conditions.flatMap(filledKeys) : []);

/** Transition de la méthode qui mène la décision de son état actuel à `to`. `unmet` : passages réservés à quelqu'un d'autre (D-631), essayés en dernier. */
function transitionOf(def: MethodDefinition, item: Item, to: string, unmet?: TransitionOption['unmet']): TransitionDef | null {
  const wf = findWorkflow(def, item.typeKey);
  const all = wf ? matchingTransitions(wf, item.state, to, item.typeKey) : [];
  return all.find((t) => !unmet?.passages.includes(wf!.transitions!.indexOf(t))) ?? all[0] ?? null;
}
const transitionConditions = (def: MethodDefinition, item: Item, to: string, unmet?: TransitionOption['unmet']): Condition[] => transitionOf(def, item, to, unmet)?.conditions ?? [];

/**
 * Champs que la transition exige remplis (`filled`, ou demandés par elle ou par le statut d'arrivée, D-596), vides sur la décision, et que le dialogue peut demander (champs du type,
 * hors champ « date » déjà présent) : « Décideur » de la méthode simple, par exemple.
 */
export function fieldsToAsk(def: MethodDefinition, item: Item, to: string, dateKey: string | undefined, answers: FieldValues = {}, unmet?: TransitionOption['unmet']): FieldDef[] {
  const type = findType(def, item.typeKey);
  const asked = transitionAsks(transitionOf(def, item, to, unmet), item, to, type?.fields ?? [], answers);
  const keys = new Set([...transitionConditions(def, item, to, unmet).flatMap(filledKeys), ...asked.filter((a) => a.required).map((a) => a.field)]);
  return (type?.fields ?? []).filter((f) => keys.has(f.key) && f.key !== dateKey && isEmpty(item.fields[f.key]));
}

/**
 * Raisons pour lesquelles la transition resterait refusée une fois le dialogue rempli (`values` : date et champs demandés).
 * Les conditions sur des éléments liés ne se vérifient pas ici : c'est l'enregistrement (en un seul lot) qui les vérifie.
 */
export function remainingReasons(def: MethodDefinition, item: Item, to: string, values: FieldValues, unmet?: TransitionOption['unmet']): string[] {
  const conditions = transitionConditions(def, item, to, unmet).filter((c) => !hasLinked(c));
  const fields = findType(def, item.typeKey)?.fields ?? [];
  const after = { title: item.title, state: item.state, fields: { ...item.fields, ...values } };
  const empty = transitionAsks(transitionOf(def, item, to, unmet), item, to, fields, values).filter((a) => a.required && isEmpty(after.fields[a.field]));
  return [...evaluateAll(conditions, after, { fields }).reasons, ...empty.map((a) => `Le champ « ${fields.find((f) => f.key === a.field)?.label ?? a.field} » est demandé.`)];
}

/**
 * Enregistre la décision prise en séance avec l'appel d'un lot : champs saisis (date, décideur…) s'ils changent, transition ordinaire
 * de la méthode (conditions relues après la saisie), lien `decided_in` vers la réunion s'il n'existe pas déjà. Une erreur annule le lot.
 */
export async function recordDecisionInSession(
  c: CallFn,
  a: { projectId: string; decision: Item; meetingId: string; to: string; values: FieldValues; comment?: string },
): Promise<Item> {
  let item = a.decision;
  const changed = Object.fromEntries(Object.entries(a.values).filter(([k, v]) => item.fields[k] !== v));
  if (Object.keys(changed).length > 0) item = await c('items.update', { id: item.id, rev: item.rev, fields: changed });
  const now = await c('items.availableTransitions', { id: item.id });
  const option = now.find((o) => o.to === a.to);
  if (!option?.allowed) throw new Error(option?.reasons.join(' ') || 'Ce changement d’état n’est pas permis pour l’instant.');
  const comment = a.comment?.trim();
  item = await c('items.transition', { id: item.id, rev: item.rev, to: a.to, ...(comment ? { comment } : {}) });
  // Lien relu dans le lot (décision rouverte puis reprise dans la même réunion : jamais de second lien).
  const links = await c('links.list', { projectId: a.projectId, itemId: item.id, kind: DECIDED_IN });
  if (!links.some((l) => l.fromId === item.id && l.toId === a.meetingId)) await c('links.create', { projectId: a.projectId, fromId: item.id, toId: a.meetingId, kind: DECIDED_IN });
  return item;
}
