/**
 * Suivi des commandes, des paiements, des réceptions et du matériel remis (D-773 à D-777). Fonctions pures, calcul à la lecture, mêmes
 * règles que `compute.ts` : objets supprimés absents, objets annulés sans effet, un message d'alerte ne nomme que l'objet de son `itemId`.
 *
 * - Une réception annulée ou supprimée ne compte pas, ses lignes non plus ; le reste à livrer vaut commandé − accepté (un refus se relivre).
 * - Parts reçue et facturée : rapports entre montants de même nature (lignes entre elles, factures et commande entre elles), donc sans
 *   comparer un montant HT à un montant TTC.
 * - Sans réglage de la méthode, chaque liste est vide et aucune alerte n'est donnée.
 */
import type { FieldValues, Item } from '../contracts/entities';
import type {
  DeliveryStatus,
  ProcurementAgreementChange,
  ProcurementAlert,
  ProcurementConfig,
  ProcurementEquipmentRow,
  ProcurementInvoiceFollowUp,
  ProcurementOrderFollowUp,
  ProcurementOrderLineRow,
  ProcurementPieceRow,
  ProcurementReceiptRow,
} from '../contracts/api/procurement';
import type { MethodDefinition } from '../contracts/method';
import { dayNumber, formatDateFr, isIsoDate } from '../domain/dates';
import { findState, findType, findWorkflow } from '../domain/method-model';
import { plural } from '../domain/text';
import { formatMoney, roundAmount } from '../finance/format';
import { withUnit } from '../domain/spacing';
import { agreementChange, agreementHolds, signingOf, type AgreementEvent } from './agreement';
import { invoiceAmounts, num } from './amounts';
import { priceCredits } from './credit-notes';
import { installmentsTotal } from './payments';
import { invoicePay } from './invoice-pay';
import { sameNumbers } from './same-number';
import { basisCurrency, exceeds, VAT_SLACK, vatSlack, type Vat } from '../vat';

export interface FollowUp {
  orders: ProcurementOrderFollowUp[];
  invoices: ProcurementInvoiceFollowUp[];
  orderLines: ProcurementOrderLineRow[];
  receipts: ProcurementReceiptRow[];
  equipment: ProcurementEquipmentRow[];
  alerts: ProcurementAlert[];
}

/** Historique des éléments accordés, du plus ancien au plus récent (D-817) ; sans lui, aucun accord n'est comparé. */
export type AgreementHistory = ReadonlyMap<string, readonly AgreementEvent[]>;
const NO_HISTORY: AgreementHistory = new Map();

export const EMPTY_FOLLOW_UP: FollowUp = { orders: [], invoices: [], orderLines: [], receipts: [], equipment: [], alerts: [] };

const byRef = (a: { ref: string }, b: { ref: string }) => a.ref.localeCompare(b.ref, 'fr', { numeric: true });
/** Quantités : trois décimales, sans reste de calcul binaire. */
const qty = (n: number): number => Math.round(n * 1000) / 1000;
const total = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);

export const quantityText = (n: number): string => String(n).replace('.', ',');

export function computeFollowUp(def: MethodDefinition, config: ProcurementConfig, live: readonly Item[], pieces: readonly ProcurementPieceRow[], today: string, currency: string, history: AgreementHistory = NO_HISTORY, tax: { vat: Vat; written: ReadonlyMap<string, Item> } | null = null): FollowUp {
  const alerts: ProcurementAlert[] = [];
  const byId = new Map(live.map((i) => [i.id, i]));
  const stateOf = (i: Item) => findState(findWorkflow(def, i.typeKey), i.state);
  const text = (v: FieldValues, key: string | undefined): string | null => {
    const x = key ? v[key] : undefined;
    return typeof x === 'string' && x.trim() !== '' ? x.trim() : null;
  };
  const date = (v: FieldValues, key: string | undefined): string | null => {
    const x = key ? v[key] : undefined;
    return isIsoDate(x) ? x : null;
  };
  /** Valeur lisible d'un champ texte, liste ou élément lié. */
  const words = (i: Item, key: string | undefined): string | null => {
    const value = text(i.fields, key);
    const f = findType(def, i.typeKey)?.fields.find((x) => x.key === key);
    if (value === null || !f) return null;
    if (f.type === 'reference') return byId.get(value)?.title ?? null;
    return f.type === 'enum' ? (f.options?.find((o) => o.key === value)?.label ?? value) : value;
  };
  /** Élément que montre `words` quand le champ est un lien : la réduction aux droits l'efface s'il n'est pas lisible. */
  const linkedId = (i: Item, key: string | undefined): string | null =>
    findType(def, i.typeKey)?.fields.find((x) => x.key === key)?.type === 'reference' ? text(i.fields, key) : null;
  const late = (d: string | null): number => (d !== null && isIsoDate(today) ? Math.max(0, dayNumber(today) - dayNumber(d)) : 0);
  const rowsOf = <T extends { typeKey: string }>(cfgs: readonly T[] | undefined): { i: Item; cfg: T }[] => {
    const of = new Map((cfgs ?? []).filter((c) => findType(def, c.typeKey)).map((c) => [c.typeKey, c]));
    return live.flatMap((i) => {
      const cfg = of.get(i.typeKey);
      return cfg ? [{ i, cfg }] : [];
    });
  };
  /** Élément lié, s'il est d'un des types désignés. */
  const link = (v: FieldValues, key: string | undefined, cfgs: readonly { typeKey: string }[] | undefined): Item | null => {
    const target = byId.get(text(v, key) ?? '');
    return target && (cfgs ?? []).some((c) => c.typeKey === target.typeKey) ? target : null;
  };
  const push = (i: { id: string; ref: string; title: string }, level: ProcurementAlert['level'], kind: ProcurementAlert['kind'], message: string) =>
    alerts.push({ level, kind, itemId: i.id, message: `${i.ref} « ${i.title} » : ${message}` });

  const pieceOf = new Map(pieces.map((p) => [p.id, p]));
  const pieceCfgOf = new Map((config.pieces ?? []).map((c) => [c.typeKey, c]));
  const money = (n: number | null, unit = currency) => (n === null ? 'aucun montant' : withUnit(formatMoney(n), unit));
  // TVA gérée (D-1153) : un accord et un paiement portent sur ce qui sort vraiment, donc sur du TTC.
  const payCurrency = tax ? basisCurrency(currency, 'ttc') : currency;
  /** Accord à redemander (D-817), avec son alerte. */
  const agreement = (p: ProcurementPieceRow): ProcurementAgreementChange | null => {
    const events = history.get(p.id);
    const cfg = pieceCfgOf.get(p.typeKey);
    const signing = events && cfg ? signingOf(def, cfg) : null;
    const item = tax ? tax.written.get(p.id) : byId.get(p.id);
    if (!events || !cfg || !signing || !item || !agreementHolds(def, signing, item, p.kind)) return null;
    const change = agreementChange(cfg, signing, item, events, tax?.vat ?? null);
    if (change) push(p, 'warning', 'agreement_changed', `montant changé depuis l’accord (${money(change.agreed, payCurrency)} accordé, ${money(change.now, payCurrency)} maintenant) : l’accord est à redemander.`);
    return change;
  };
  const orderCfgs = (config.pieces ?? []).filter((c) => c.kind === 'order');

  /* Réceptions, puis ce qui est arrivé par ligne de commande. */
  const receiptLines = rowsOf(config.receiptLines)
    .filter(({ i }) => stateOf(i)?.category !== 'cancelled')
    .map(({ i, cfg }) => ({
      id: i.id,
      ref: i.ref,
      receiptId: link(i.fields, cfg.receiptField, config.receipts)?.id ?? null,
      orderLineId: link(i.fields, cfg.orderLineField, config.orderLines)?.id ?? null,
      delivered: num(i.fields, cfg.deliveredField) ?? 0,
      refused: num(i.fields, cfg.refusedField) ?? 0,
      reason: text(i.fields, cfg.reasonField),
    }))
    .sort(byRef);
  const receipts: ProcurementReceiptRow[] = rowsOf(config.receipts)
    .map(({ i, cfg }) => {
      const file = cfg.fileField ? i.fields[cfg.fileField] : undefined;
      return {
        id: i.id,
        ref: i.ref,
        title: i.title,
        typeKey: i.typeKey,
        state: i.state,
        excluded: stateOf(i)?.category === 'cancelled',
        orderId: link(i.fields, cfg.orderField, orderCfgs)?.id ?? null,
        date: date(i.fields, cfg.dateField),
        note: text(i.fields, cfg.noteField),
        person: text(i.fields, cfg.personField),
        hasFile: Array.isArray(file) && file.length > 0,
        lines: receiptLines.filter((l) => l.receiptId === i.id).map((l) => ({ id: l.id, orderLineId: l.orderLineId, delivered: l.delivered, refused: l.refused, reason: l.reason })),
      };
    })
    .sort(byRef);
  const counted = receipts.filter((r) => !r.excluded).flatMap((r) => r.lines);

  const orderLines: ProcurementOrderLineRow[] = rowsOf(config.orderLines)
    .map(({ i, cfg }): ProcurementOrderLineRow => {
      const category = stateOf(i)?.category ?? null;
      const target = link(i.fields, cfg.orderField, orderCfgs);
      const order = target ? pieceOf.get(target.id) : undefined;
      // Commande annulée ou à la corbeille : sa ligne n'attend plus rien et n'alerte plus.
      const excluded = category === 'cancelled' || !order || order.excluded;
      const orderClosed = target !== null && stateOf(target)?.category === 'done';
      const quantity = num(i.fields, cfg.quantityField);
      const unitPrice = num(i.fields, cfg.unitPriceField);
      const mine = counted.filter((l) => l.orderLineId === i.id);
      const delivered = qty(total(mine.map((l) => l.delivered)));
      const refused = qty(total(mine.map((l) => l.refused)));
      const accepted = qty(delivered - refused);
      const missing = quantity === null ? null : Math.max(0, qty(quantity - accepted));
      const complete = missing === 0 && accepted > 0;
      const status: DeliveryStatus = complete ? 'received' : category === 'done' || orderClosed ? 'closed' : delivered > 0 ? 'partial' : 'waiting';
      const waits = !excluded && (status === 'waiting' || status === 'partial');
      const expected = date(i.fields, cfg.expectedField);
      const row: ProcurementOrderLineRow = {
        id: i.id,
        ref: i.ref,
        title: i.title,
        typeKey: i.typeKey,
        state: i.state,
        excluded,
        orderId: order && !order.excluded ? order.id : null,
        quantity,
        unitPrice,
        amount: quantity === null || unitPrice === null ? null : roundAmount(quantity * unitPrice),
        expected,
        delivered,
        refused,
        accepted,
        remaining: waits ? missing : missing === null ? null : 0,
        status,
        lateDays: waits ? late(expected) : 0,
      };
      if (!excluded && row.lateDays > 0) {
        if (order?.pending) push(i, 'warning', 'order_not_placed', `livraison attendue le ${formatDateFr(expected!)}, mais la commande n’est pas encore passée.`);
        else push(i, 'warning', 'delivery_late', `livraison attendue le ${formatDateFr(expected!)}${row.remaining === null ? '' : `, reste ${quantityText(row.remaining)} à livrer`}.`);
      }
      if (!excluded && quantity !== null && accepted > quantity) push(i, 'warning', 'over_delivery', `${quantityText(accepted)} reçus pour ${quantityText(quantity)} commandés : à vérifier par une personne.`);
      return row;
    })
    .sort(byRef);

  /* Commandes. */
  const invoicePieces = pieces.filter((p) => p.kind === 'invoice' && !p.excluded);
  const approvedStates = new Map((config.pieces ?? []).filter((c) => c.kind === 'invoice').map((c) => [c.typeKey, c.approvedStates]));
  const payable = (p: ProcurementPieceRow) => p.paidDate !== null || (p.state !== null && approvedStates.get(p.typeKey)?.includes(p.state) === true);
  const orders: ProcurementOrderFollowUp[] = pieces
    .filter((p) => p.kind === 'order')
    .map((p): ProcurementOrderFollowUp => {
      const lines = orderLines.filter((l) => l.orderId === p.id && !l.excluded);
      const priced = lines.length > 0 && lines.every((l) => l.amount !== null);
      const linesTotal = priced ? roundAmount(total(lines.map((l) => l.amount!))) : null;
      const open = lines.filter((l) => l.status === 'waiting' || l.status === 'partial');
      const started = lines.some((l) => l.delivered > 0);
      const delivery: DeliveryStatus | null =
        lines.length === 0 ? null : open.length > 0 ? (started || open.length < lines.length ? 'partial' : 'waiting') : lines.some((l) => l.status === 'closed') ? 'closed' : 'received';
      const invoices = invoicePieces.filter((f) => f.previousId === p.id);
      // Un avoir qui baisse le prix laisse la commande facturée en entier (D-1215).
      const invoiced = roundAmount(total(invoices.map((f) => f.net ?? 0)) + priceCredits(invoices.map((f) => ({ amount: f.net ?? 0, credit: f.credit === true, orderId: p.id }))));
      const invoicedShare = p.amount !== null && p.amount > 0 ? invoiced / p.amount : null;
      const receivedShare = linesTotal !== null && linesTotal > 0 ? total(lines.map((l) => Math.min(l.accepted, l.quantity!) * l.unitPrice!)) / linesTotal : null;
      const dates = open.flatMap((l) => (l.expected ? [l.expected] : [])).sort();
      // Une facture d'acompte précède la livraison : la comparaison commence à la première réception, sur ce qui part au paiement.
      const paying = p.amount !== null && p.amount > 0 ? roundAmount(total(invoices.map((f) => (payable(f) ? (f.net ?? 0) : installmentsTotal(f.installments))))) / p.amount : null;
      if (!p.excluded && started && paying !== null && receivedShare !== null && Math.round(paying * 100) > Math.round(receivedShare * 100)) {
        push(p, 'warning', 'invoiced_over_received', `${Math.round(paying * 100)} % à payer ou payé pour ${Math.round(receivedShare * 100)} % reçu : à vérifier par une personne.`);
      }
      return { id: p.id, delivery, lineCount: lines.length, linesTotal, receivedShare, invoicedShare, nextExpected: dates[0] ?? null, lateDays: Math.max(0, ...lines.map((l) => l.lateDays)), agreementChange: agreement(p) };
    });

  /* Factures. */
  const invoiceCfg = new Map((config.pieces ?? []).filter((c) => c.kind === 'invoice').map((c) => [c.typeKey, c]));
  const billed = invoicePieces.filter((p) => !p.credit);
  // Sans fournisseur écrit, celui de la commande vaut.
  const doubles = sameNumbers(def, billed.map((p) => ({ id: p.id, typeKey: p.typeKey, title: p.title, fields: byId.get(p.id)!.fields, supplier: (p.supplier ?? pieceOf.get(p.previousId ?? '')?.supplier)?.label ?? null })));
  const rank = new Map(billed.map((p, at) => [p.id, at]));
  /** Payé sur une commande annulée, avoirs réglés déduits : l'argent rendu ne laisse rien à vérifier. */
  const paidOnCancelled = new Map<string, { sum: number; count: number }>();
  for (const f of invoicePieces) {
    if (f.previousId === null || !pieceOf.get(f.previousId)?.excluded) continue;
    const had = paidOnCancelled.get(f.previousId) ?? { sum: 0, count: 0 };
    paidOnCancelled.set(f.previousId, { sum: roundAmount(had.sum + (f.paidDate !== null ? (f.net ?? 0) : installmentsTotal(f.installments))), count: had.count + 1 + f.installments.length });
  }
  const stillPaid = (orderId: string | null): boolean => {
    const x = orderId === null ? undefined : paidOnCancelled.get(orderId);
    return x !== undefined && exceeds(x.sum, 0, tax ? vatSlack(x.count) : 0);
  };
  const invoices: ProcurementInvoiceFollowUp[] = pieces
    .filter((p) => p.kind === 'invoice')
    .map((p): ProcurementInvoiceFollowUp => {
      const cfg = invoiceCfg.get(p.typeKey)!;
      const item = byId.get(p.id)!;
      const st = stateOf(item);
      const amounts = invoiceAmounts(cfg, item.fields);
      const due = date(item.fields, cfg.dueField);
      const pay = tax && invoicePay(cfg, tax.written.get(p.id)!.fields, tax.vat);
      const partPaid = installmentsTotal(p.installments);
      const left = amounts.toPay === null ? null : roundAmount(amounts.toPay - partPaid);
      // Date de paiement désignée : elle seule dit la facture payée, comme dans le budget (« facturé » ne vaut jamais « payé »).
      const paid = p.paidDate !== null || (!cfg.paymentDateField && st?.category === 'done');
      const approved = cfg.approvedStates ? p.state !== null && cfg.approvedStates.includes(p.state) : null;
      const retentionDue = date(item.fields, cfg.retentionDueField);
      const retentionReleased = date(item.fields, cfg.retentionReleasedField);
      // L'argent d'un avoir vient du fournisseur : son échéance n'est pas un retard de paiement.
      const lateDays = paid || p.excluded || p.credit ? 0 : late(due);
      const change = agreement(p);
      const doneLabel = findWorkflow(def, p.typeKey)?.states.find((x) => x.category === 'done')?.label;
      // TVA gérée : comparé en TTC, la seule base où les sommes payées tombent juste.
      const [had, asked] = pay ? [pay, pay.toPay] : [{ partPaid, lastPaid: p.lastPaid, left }, amounts.toPay];
      const given = roundAmount(had.partPaid + (had.lastPaid ?? 0));
      const same = doubles.get(p.id);
      if (!p.excluded) {
        if (p.raised && had.left !== null) {
          const since = lateDays > 0 ? `, échéance passée depuis le ${formatDateFr(due!)}` : '';
          push(p, lateDays > 0 ? 'danger' : 'warning', 'paid_short', `payée, mais il reste ${money(had.left, payCurrency)} à payer : ${money(had.partPaid, payCurrency)} payés sur ${money(asked, payCurrency)}${since}.`);
        } else if (lateDays > 0) push(p, st?.blocked ? 'warning' : 'danger', 'payment_late', `échéance de paiement passée depuis le ${formatDateFr(due!)}${st?.blocked ? ` (${st.label.toLowerCase()})` : ''}.`);
        else if (!paid && !p.credit && due !== null && config.paymentHorizonDays !== undefined && isIsoDate(today) && dayNumber(due) - dayNumber(today) <= config.paymentHorizonDays) {
          push(p, 'warning', 'payment_soon', `à payer avant le ${formatDateFr(due)}${approved === false ? ', pas encore « bon à payer »' : ''}.`);
        }
        if (given > 0 && asked !== null && given > asked) push(p, 'warning', 'paid_over_due', `${money(given, payCurrency)} déjà payés pour ${money(asked, payCurrency)} à payer : à vérifier par une personne.`);
        // La fiche accepte toute date (D-1221) : écrite d'avance, elle compte déjà dans le payé, et cela se dit.
        if (p.paidDate !== null && isIsoDate(today) && p.paidDate > today) push(p, 'warning', 'paid_ahead', `${p.credit ? 'réglé' : 'payée'} le ${formatDateFr(p.paidDate)}, une date à venir : la somme compte déjà dans le payé. Corrigez la date, ou retirez-la si rien n’est encore payé.`);
        if (approved === false && (p.paidDate !== null || partPaid > 0)) push(p, 'warning', 'paid_without_approval', `${p.paidDate !== null ? 'date de paiement écrite' : 'paiement partiel écrit'} sans « bon à payer » : à vérifier par une personne.`);
        // La clôture attend la date et le statut (D-778) : une date écrite seule sur la fiche laissait la facture à moitié payée.
        else if (p.paidDate !== null && st && st.category !== 'done' && doneLabel && !change) push(p, 'warning', 'paid_not_closed', `date de paiement écrite, mais le statut est encore « ${st.label} ». Passez-la à « ${doneLabel} ».`);
        if (amounts.retention > 0 && retentionReleased === null && late(retentionDue) > 0) push(p, 'warning', 'retention_due', `retenue de garantie à rendre depuis le ${formatDateFr(retentionDue!)}.`);
        // Acompte et pénalités plus grands que la facture (AR-19) : elle ne se paie pas, et baisserait le total à payer.
        const over = p.credit || amounts.net === null ? 0 : -amounts.net;
        if (exceeds(over, 0, tax ? VAT_SLACK : 0)) {
          const what = amounts.deposit > 0 && amounts.penalty > 0 ? 'l’acompte et les pénalités dépassent' : amounts.deposit > 0 ? 'l’acompte à déduire dépasse' : 'les pénalités dépassent';
          push(p, 'warning', 'deposit_over', `${what} la facture de ${money(over)} : à vérifier par une personne.`);
        }
        if (!p.credit && (p.paidDate !== null || partPaid > 0) && stillPaid(p.previousId)) {
          push(p, 'warning', 'paid_on_cancelled', `${p.paidDate !== null ? 'payée' : 'payée en partie'}, alors que sa commande est annulée : à vérifier par une personne.`);
        }
        // Une alerte par doublon, sur la dernière écrite ; l'écran rappelle le numéro sur chacune.
        if (same?.some((id) => rank.get(id)! < rank.get(p.id)!)) push(p, 'warning', 'same_number', 'même numéro qu’une autre facture du projet : peut-être la même, écrite deux fois.');
      } else if (!p.credit && (given > 0 || p.paidDate !== null)) {
        // Une date de paiement sans somme écrite vaut pour toute la facture.
        const sum = p.paidDate !== null && had.lastPaid === null ? asked : given;
        push(p, 'warning', 'paid_cancelled', `annulée, alors que ${sum === null || sum <= 0 ? 'son paiement est écrit' : `${money(sum, payCurrency)} sont déjà payés`}. Si l’argent est revenu, retirez le paiement ; sinon, reprenez la facture.`);
      }
      return { id: p.id, due, lateDays, approved, paid, blocked: st?.blocked === true, deposit: amounts.deposit, penalty: amounts.penalty, retention: amounts.retention, retentionDue, retentionReleased, toPay: amounts.toPay, partPaid, left, agreementChange: change, ...(same ? { sameNumber: same } : {}), ...(pay ? { pay } : {}) };
    });

  /* Matériel remis. */
  const equipment: ProcurementEquipmentRow[] = rowsOf(config.equipment)
    .map(({ i, cfg }): ProcurementEquipmentRow => {
      const category = stateOf(i)?.category;
      const warranty = date(i.fields, cfg.warrantyField);
      return {
        id: i.id,
        ref: i.ref,
        title: i.title,
        typeKey: i.typeKey,
        state: i.state,
        status: category === 'done' ? 'handed' : category === 'cancelled' ? 'retired' : 'stock',
        serial: text(i.fields, cfg.serialField),
        quantity: num(i.fields, cfg.quantityField) ?? 1,
        orderLineId: link(i.fields, cfg.orderLineField, config.orderLines)?.id ?? null,
        holder: text(i.fields, cfg.holderField),
        place: words(i, cfg.placeField),
        placeItemId: linkedId(i, cfg.placeField),
        handover: date(i.fields, cfg.handoverField),
        warranty,
        warrantyOver: late(warranty) > 0,
        old: words(i, cfg.oldField),
        oldItemId: linkedId(i, cfg.oldField),
        oldReturned: date(i.fields, cfg.oldReturnedField),
      };
    })
    .sort(byRef);
  const oldTracked = new Set((config.equipment ?? []).filter((c) => c.oldReturnedField).map((c) => c.typeKey));
  const serials = new Map<string, number>();
  const serialKey = (e: ProcurementEquipmentRow) => (e.serial === null || e.status === 'retired' ? null : e.serial.toLowerCase());
  for (const e of equipment) {
    const k = serialKey(e);
    if (k) serials.set(k, (serials.get(k) ?? 0) + 1);
  }
  for (const e of equipment) {
    const same = serials.get(serialKey(e) ?? '') ?? 0;
    if (same > 1) push(e, 'warning', 'serial_twice', `numéro de série porté par ${plural(same, 'matériel', 'matériels')} : à vérifier par une personne.`);
    if (e.status === 'handed' && oldTracked.has(e.typeKey) && e.old !== null && e.oldReturned === null) push(e, 'warning', 'old_not_returned', 'ancien matériel pas encore repris.');
  }

  return { orders, invoices, orderLines, receipts, equipment, alerts };
}

/** Types du matériel remis, pour les autres modules (déploiement, réservations) ; vide sans réglage. */
export function equipmentTypeKeys(config: ProcurementConfig | null): string[] {
  return (config?.equipment ?? []).map((c) => c.typeKey);
}
