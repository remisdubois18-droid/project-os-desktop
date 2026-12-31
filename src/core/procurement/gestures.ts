/**
 * Gestes du suivi des achats (D-774, D-776, D-777) : ajouter des lignes, recevoir une livraison, inscrire et remettre du matériel, payer une
 * facture. Chacun s'écrit par les appels ordinaires des éléments (`items.*`) : mêmes contrôles, même historique, mêmes droits. L'appelant
 * passe l'appel d'un lot : tout est enregistré, ou rien.
 */
import type { ApiParams, ApiResult } from '../contracts/api';
import type { ProcurementConfig, ProcurementEquipmentTypeConfig, ProcurementInstallment, ProcurementOrderLineRow, ProcurementOrderLineTypeConfig, ProcurementPieceTypeConfig, ProcurementReceiptLineTypeConfig, ProcurementReceiptTypeConfig } from '../contracts/api/procurement';
import type { FieldValues, Item, TransitionOption } from '../contracts/entities';
import { PosError } from '../contracts/errors';
import type { MethodDefinition, StateCategory } from '../contracts/method';
import { formatDateFr } from '../domain/dates';
import { findState, findType, findWorkflow } from '../domain/method-model';
import { roundAmount } from '../finance/format';
import type { Vat } from '../vat';
import { invoicePay, raisedFields, writtenPay, writtenPayment } from './invoice-pay';
import { installmentsOf, LAST_PAYMENT_FIELD, lastPaymentText, PAYMENTS_FIELD, withoutLast, withoutRepeat, withRepeat } from './payments';

export type GestureCall = <M extends 'items.get' | 'items.create' | 'items.update' | 'items.transition' | 'items.availableTransitions' | 'links.create'>(method: M, params: ApiParams<M>) => Promise<ApiResult<M>>;

const refTypeOf = (def: MethodDefinition, typeKey: string, field: string | undefined): string | undefined => findType(def, typeKey)?.fields.find((f) => f.key === field)?.refType;

/** Types qui suivent la livraison d'une commande de ce type ; `null` pour ce que la méthode ne désigne pas. */
export function deliveryTypes(def: MethodDefinition, config: ProcurementConfig, orderType: string): { line: ProcurementOrderLineTypeConfig | null; receipt: ProcurementReceiptTypeConfig | null; receiptLine: ProcurementReceiptLineTypeConfig | null } {
  const line = (config.orderLines ?? []).find((c) => refTypeOf(def, c.typeKey, c.orderField) === orderType) ?? null;
  const receipt = (config.receipts ?? []).find((c) => refTypeOf(def, c.typeKey, c.orderField) === orderType) ?? null;
  const receiptLine = (line && receipt && (config.receiptLines ?? []).find((c) => refTypeOf(def, c.typeKey, c.receiptField) === receipt.typeKey && refTypeOf(def, c.typeKey, c.orderLineField) === line.typeKey)) || null;
  return { line, receipt, receiptLine };
}

/** Champs désignés et remplis : un réglage absent ou une valeur vide n'écrit rien. */
export function values(pairs: readonly (readonly [string | undefined, FieldValues[string] | undefined])[]): FieldValues {
  return Object.fromEntries(pairs.filter(([k, v]) => k !== undefined && v !== undefined && v !== null && v !== '')) as FieldValues;
}

const isEmpty = (v: FieldValues[string] | undefined): boolean => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
/** Le passage demande un champ obligatoire encore vide : il se fait depuis la fiche. */
export const asksMore = (option: Pick<TransitionOption, 'ask'>, fields: FieldValues): boolean => (option.ask ?? []).some((a) => a.required && isEmpty(fields[a.field]));

/**
 * Passe l'élément au premier statut de cette catégorie que la méthode permet, et le rend à jour. `null` : aucun passage direct (commentaire,
 * condition ou réserve) ; le statut reste, la fiche dit pourquoi.
 */
export async function moveTo(call: GestureCall, def: MethodDefinition, item: Item, category: StateCategory): Promise<Item | null> {
  const workflow = findWorkflow(def, item.typeKey);
  if (!workflow || findState(workflow, item.state)?.category === category) return item;
  const options = await call('items.availableTransitions', { id: item.id });
  const to = options.find((o) => o.allowed && !o.commentRequired && !asksMore(o, item.fields) && findState(workflow, o.to)?.category === category);
  return to ? call('items.transition', { id: item.id, rev: item.rev, to: to.to }) : null;
}

export interface OrderLineDraft {
  article: string;
  quantity: number;
  unitPrice: number | null;
  expected: string | null;
}

export async function addOrderLines(call: GestureCall, projectId: string, cfg: ProcurementOrderLineTypeConfig, orderId: string, drafts: readonly OrderLineDraft[]): Promise<number> {
  if (drafts.length === 0) throw new PosError('VALIDATION', 'Écrivez au moins un article.');
  for (const d of drafts) {
    await call('items.create', {
      projectId,
      typeKey: cfg.typeKey,
      title: d.article,
      fields: values([[cfg.orderField, orderId], [cfg.quantityField, d.quantity], [cfg.unitPriceField, d.unitPrice], [cfg.expectedField, d.expected]]),
    });
  }
  return drafts.length;
}

export interface DeliveryInput {
  date: string;
  note: string;
  person: string;
  /** Quantités contrôlées : la réception passe à son statut terminé. */
  checked: boolean;
  lines: readonly { line: ProcurementOrderLineRow; delivered: number; refused: number; reason: string }[];
}

/** Livraison reçue : la réception, une ligne par article arrivé, et chaque ligne de commande complète soldée. */
export async function receiveDelivery(call: GestureCall, def: MethodDefinition, config: ProcurementConfig, order: Pick<Item, 'id' | 'projectId' | 'typeKey'>, input: DeliveryInput): Promise<{ receipt: Item; completed: number }> {
  const { receipt: rc, receiptLine: rl } = deliveryTypes(def, config, order.typeKey);
  if (!rc || !rl) throw new PosError('VALIDATION', 'La méthode ne règle pas les réceptions de cette commande.');
  const arrived = input.lines.filter((l) => l.delivered > 0);
  if (arrived.length === 0) throw new PosError('VALIDATION', 'Écrivez la quantité livrée d’au moins un article.');
  const wrong = input.lines.find((l) => l.refused > l.delivered);
  if (wrong) throw new PosError('VALIDATION', `${wrong.line.title} : la quantité refusée dépasse la quantité livrée.`);
  let receipt = await call('items.create', {
    projectId: order.projectId,
    typeKey: rc.typeKey,
    title: input.note ? `Livraison ${input.note}` : `Livraison du ${formatDateFr(input.date)}`,
    fields: values([[rc.orderField, order.id], [rc.dateField, input.date], [rc.noteField, input.note], [rc.personField, input.person]]),
  });
  let completed = 0;
  for (const { line, delivered, refused, reason } of arrived) {
    await call('items.create', {
      projectId: order.projectId,
      typeKey: rl.typeKey,
      title: line.title,
      fields: values([[rl.receiptField, receipt.id], [rl.orderLineField, line.id], [rl.deliveredField, delivered], [rl.refusedField, refused || null], [rl.reasonField, refused > 0 ? reason : null]]),
    });
    if (line.remaining === null || delivered - refused < line.remaining) continue;
    completed += 1;
    await moveTo(call, def, await call('items.get', { id: line.id }), 'done');
  }
  if (input.checked) receipt = (await moveTo(call, def, receipt, 'done')) ?? receipt;
  return { receipt, completed };
}

export interface EquipmentInput {
  title: string;
  /** Un numéro de série par matériel ; vide : un seul élément, avec sa quantité. */
  serials: readonly string[];
  quantity: number;
  orderLineId: string | null;
  warranty: string;
}

/** Numéros collés, un par ligne : sans vide ni double. */
export const serialList = (text: string): string[] => {
  const seen = new Set<string>();
  return text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l !== '' && !seen.has(l.toLowerCase()) && seen.add(l.toLowerCase()));
};

export async function registerEquipment(call: GestureCall, projectId: string, cfg: ProcurementEquipmentTypeConfig, input: EquipmentInput): Promise<number> {
  const common = [[cfg.orderLineField, input.orderLineId], [cfg.warrantyField, input.warranty]] as const;
  const each = input.serials.length > 0 ? input.serials.map((serial) => values([[cfg.serialField, serial], ...common])) : [values([[cfg.quantityField, input.quantity === 1 ? null : input.quantity], ...common])];
  for (const fields of each) await call('items.create', { projectId, typeKey: cfg.typeKey, title: input.title, fields });
  return input.serials.length || input.quantity;
}

/** Écrit les champs, puis passe l'élément à un statut terminé, en un seul lot. Un passage refusé n'écrit rien. */
async function fillAndClose(call: GestureCall, def: MethodDefinition, item: Pick<Item, 'id' | 'rev'>, fields: FieldValues): Promise<Item> {
  const saved = Object.keys(fields).length > 0 ? await call('items.update', { id: item.id, rev: item.rev, fields }) : await call('items.get', { id: item.id });
  const done = await moveTo(call, def, saved, 'done');
  if (!done) throw new PosError('VALIDATION', 'La méthode demande autre chose avant ce changement de statut. Ouvrez la fiche : elle le dit.');
  return done;
}

export interface HandoverInput {
  holder: string;
  place: string;
  date: string;
  old: string;
}

/** Matériel remis à une personne ou dans un lieu. Ce qui est vidé est effacé : rien ne reste de la remise d'avant, ni la reprise d'un autre ancien. */
export function handOver(call: GestureCall, def: MethodDefinition, cfg: ProcurementEquipmentTypeConfig, item: Pick<Item, 'id' | 'rev' | 'fields'>, input: HandoverInput): Promise<Item> {
  const fields: FieldValues = {};
  for (const [key, value] of [[cfg.holderField, input.holder], [cfg.placeField, input.place], [cfg.handoverField, input.date], [cfg.oldField, input.old]] as const) {
    if (key && (value || null) !== (item.fields[key] ?? null)) fields[key] = value || null;
  }
  if (cfg.oldField && cfg.oldReturnedField && cfg.oldField in fields && item.fields[cfg.oldReturnedField]) fields[cfg.oldReturnedField] = null;
  return fillAndClose(call, def, item, fields);
}

const CHANGED = 'Cette facture vient de changer. Relisez ce qui reste à payer.';
/** Reste à payer d'après la fiche ; l'écran le lit ailleurs, et les deux peuvent se croiser. TVA gérée : en TTC, comme l'écran (D-1153). */
const leftOf = (cfg: ProcurementPieceTypeConfig, fields: FieldValues, vat: Vat | null): number | null => invoicePay(cfg, fields, vat).left;

const paidDateOf = (cfg: ProcurementPieceTypeConfig, fields: FieldValues): unknown => (cfg.paymentDateField ? fields[cfg.paymentDateField] : null);

/** Facture payée, ou ce qu'il en restait (`left`, ce que la personne a lu) : sa date et cette somme, puis son statut. */
export async function payInvoice(call: GestureCall, def: MethodDefinition, cfg: ProcurementPieceTypeConfig, item: Pick<Item, 'id' | 'rev' | 'fields'>, left: number | null, date: string, vat: Vat | null = null): Promise<Item> {
  if (leftOf(cfg, item.fields, vat) !== left) throw new PosError('CONFLICT', CHANGED);
  // Augmentée après son dernier paiement : il devient un paiement partiel, et le reste payé aujourd'hui prend sa place (D-1455).
  const raised = raisedFields(cfg, item.fields, vat);
  const parts = (raised ?? withoutRepeat(item.fields))[PAYMENTS_FIELD] ?? null;
  return fillAndClose(call, def, item, { ...values([[cfg.paymentDateField, date]]), ...(parts !== (item.fields[PAYMENTS_FIELD] ?? null) ? { [PAYMENTS_FIELD]: parts } : {}), ...(left !== null && left > 0 ? { [LAST_PAYMENT_FIELD]: lastPaymentText(item.fields, raised !== null, writtenPayment(cfg, item.fields, vat, { date, amount: left })) } : {}) });
}

/** Une partie de la facture est payée (D-818) : elle s'ajoute aux paiements partiels, le statut ne change pas. */
export async function payPart(call: GestureCall, cfg: ProcurementPieceTypeConfig, item: Pick<Item, 'id' | 'rev' | 'fields'>, left: number | null, payment: ProcurementInstallment, vat: Vat | null = null): Promise<Item> {
  if (!Number.isFinite(payment.amount) || roundAmount(payment.amount) <= 0) throw new PosError('VALIDATION', 'Écrivez la somme payée.');
  if (leftOf(cfg, item.fields, vat) !== left) throw new PosError('CONFLICT', CHANGED);
  if (left === null || roundAmount(payment.amount) >= left) throw new PosError('VALIDATION', 'Cette somme n’est pas une partie de ce qui reste à payer.');
  const part = writtenPayment(cfg, item.fields, vat, { ...payment, amount: roundAmount(payment.amount) });
  return call('items.update', { id: item.id, rev: item.rev, fields: { [PAYMENTS_FIELD]: withRepeat(item.fields, paidDateOf(cfg, item.fields), [...installmentsOf(withoutRepeat(item.fields)), part]) } });
}

/**
 * Retire un paiement partiel écrit par erreur : celui que la personne a lu, retrouvé par sa date et sa somme. Le dernier paiement s'annule par le statut ;
 * une facture annulée n'a plus ce passage, il se retire donc avec `removeLast`.
 */
export async function removePart(call: GestureCall, cfg: ProcurementPieceTypeConfig, item: Pick<Item, 'id' | 'rev' | 'fields'>, payment: ProcurementInstallment, vat: Vat | null = null): Promise<Item> {
  const list = installmentsOf(withoutRepeat(item.fields));
  // Même ordre que la liste écrite : la place trouvée vaut pour les deux.
  const at = writtenPay(cfg, item.fields, vat).installments.findIndex((p) => p.date === payment.date && p.amount === payment.amount);
  if (at < 0) throw new PosError('CONFLICT', 'Ce paiement n’est plus dans la facture.');
  // Une facture augmentée garde la recopie de son dernier paiement, au cas où un collègue finit de la payer (`withRepeat`).
  const last = raisedFields(cfg, item.fields, vat) ? paidDateOf(cfg, item.fields) : null;
  return call('items.update', { id: item.id, rev: item.rev, fields: { [PAYMENTS_FIELD]: withRepeat(item.fields, last, list.toSpliced(at, 1)) } });
}

/** Retire le dernier paiement d'une facture annulée, quand l'argent est revenu : sa date et sa somme. */
export function removeLast(call: GestureCall, cfg: ProcurementPieceTypeConfig, item: Pick<Item, 'id' | 'rev' | 'fields'>): Promise<Item> {
  const kept = withoutLast(item.fields);
  const fields: FieldValues = { [cfg.paymentDateField!]: null };
  for (const key of [LAST_PAYMENT_FIELD, PAYMENTS_FIELD]) if ((kept[key] ?? null) !== (item.fields[key] ?? null)) fields[key] = kept[key] ?? null;
  return call('items.update', { id: item.id, rev: item.rev, fields });
}
