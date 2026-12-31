/**
 * CONTRAT DU RACCORD AU BUDGET (BAO-10 étape 1, lu par BAO-8) : engagé (commandes) et réalisé (factures) par ligne
 * budgétaire liée, et pièces liées à aucune ligne retenue. Fonction pure, SANS appel à `computeBudget` ni dépendance au
 * module `finance` (hormis la forme du paramètre `extra`, décrite dans `contracts/api/procurement.ts`).
 *
 * Règles : pièces supprimées absentes ; pièces annulées (catégorie `cancelled`) exclues ; devis jamais comptés (un devis
 * n'engage rien) ; une ligne est retenue si le champ `budgetLineField` vise un objet non supprimé du type `refType` de ce
 * champ (type validé par la configuration comme ligne budgétaire de `modules.finance`) ; une facture sans ligne prend celle de sa
 * commande (D-1219) ; sinon la pièce est « liée à aucune ligne ». Calcul à la lecture : aucune valeur saisie d'une ligne n'est lue ni remplacée.
 *
 * Étape 4 (D-270, réponses 3 et 6 ; D-271, réponse 10 ; demande BAO-8-D15) : chaque source porte la date de la pièce
 * (`dateField`) et, pour une facture, sa date de paiement (`paymentDateField`) ; `null` si vide, illisible ou non désignée.
 * D-773 et D-775 : une commande pas encore passée n'est pas dans le raccord ; une facture y compte pour son montant moins acomptes déduits
 * et pénalités, et sa retenue de garantie est une source à part, payée le jour où elle est rendue.
 * « Dont payé » = somme des factures liées qui ont une date de paiement ; une facture d'un type qui ne désigne pas la date
 * de paiement n'est jamais dite payée (`paidUnknownCount`) : facturé ne vaut jamais payé.
 */
import type { Item } from '../contracts/entities';
import type { BudgetExtra, ProcurementBudgetFeed, ProcurementConfigState, ProcurementFeedLine, ProcurementFeedSource } from '../contracts/api/procurement';
import type { MethodDefinition } from '../contracts/method';
import { isIsoDate } from '../domain/dates';
import { findState, findType, findWorkflow } from '../domain/method-model';
import { plural } from '../domain/text';
import { formatMoney, roundAmount } from '../finance/format';
import { amountRoundings, invoiceAmounts, num, orderPending } from './amounts';
import { procurementCurrency } from './compute';
import { isCreditNote, priceCredits, type Billed } from './credit-notes';
import { openedInvoices } from './invoice-pay';
import { installmentsOf, installmentsTotal, lastPaymentOf } from './payments';
import { convertedIds, exceeds, sumRoundings, trackedCurrency, trackedItems, vatSlack, type Vat, type VatRoundings } from '../vat';

/** `vat` (D-1151) : pièces dans la base du suivi, chacune avec sa propre TVA ; `null` : telles qu'écrites. */
export function procurementBudgetFeed(def: MethodDefinition, state: ProcurementConfigState, all: Item[], vat: Vat | null = null): ProcurementBudgetFeed {
  const config = state.config;
  if (!config) return { configured: false, lines: [], unattached: [], unattachedPaid: [], unattachedOpen: [] };
  // Le payé est ce qui a été payé, même si la facture a été augmentée ensuite (D-1455).
  const { items: raw } = openedInvoices(config, all, vat);
  const items = trackedItems(def, raw, vat);
  const turned = convertedIds(def, raw, vat);
  const currency = trackedCurrency(procurementCurrency(def, config), vat);
  const live = items.filter((i) => !i.deletedAt);
  const byId = new Map(live.map((i) => [i.id, i]));
  const cfgOf = new Map((config.pieces ?? []).filter((c) => c.kind !== 'quote' && findType(def, c.typeKey)).map((c) => [c.typeKey, c]));
  const lines = new Map<string, { sources: ProcurementFeedSource[]; empty: number; unknown: number; converted: VatRoundings[]; billed: Billed[]; byOrder: number; labels: Set<string> }>();
  const unattached: ProcurementFeedSource[] = [];
  const unattachedPaid: ProcurementBudgetFeed['unattachedPaid'] = [];
  /**
   * Commandes passées sans ligne, et leurs factures : `line`, celles qui ont leur propre ligne ; `billed` et `paid`, les autres ; `less`, les pénalités
   * qui baissent ce que la commande coûtera. `turns` : montants arrondis par la TVA.
   */
  const looseOrders = new Map<string, { amount: number; closed: boolean; turns: number }>();
  const byLooseOrder = new Map<string, { line: number; billed: number; paid: number; less: number; turns: number; all: Billed[] }>();
  const looseInvoices: { itemId: string; orderId: string; amount: number; turns: number }[] = [];
  /** Champ de la ligne d'une pièce, et la ligne non supprimée qu'il désigne. */
  const ownLine = (i: Item) => {
    const key = cfgOf.get(i.typeKey)?.budgetLineField;
    const field = key ? findType(def, i.typeKey)?.fields.find((f) => f.key === key) : undefined;
    const target = field ? i.fields[field.key] : undefined;
    const line = typeof target === 'string' ? byId.get(target) : undefined;
    return { field, line: line && field?.refType && line.typeKey === field.refType ? line : undefined };
  };

  for (const i of live) {
    const cfg = cfgOf.get(i.typeKey);
    if (!cfg) continue;
    const category = findState(findWorkflow(def, i.typeKey), i.state)?.category;
    // Une facture annulée ne compte plus, sauf ce qui en est déjà payé : cela se dit (D-1456).
    const cancelled = category === 'cancelled';
    if (cancelled && (cfg.kind !== 'invoice' || isCreditNote(i.fields))) continue;
    if (orderPending(cfg, i.state)) continue; // Commande pas encore passée (D-773) : elle n'engage rien.
    const type = findType(def, i.typeKey);
    const parts = invoiceAmounts(cfg, i.fields);
    const amount = cfg.kind === 'invoice' ? parts.net : num(i.fields, cfg.amountField);
    const d = cfg.dateField ? i.fields[cfg.dateField] : undefined;
    const paid = cfg.kind === 'invoice' && cfg.paymentDateField ? i.fields[cfg.paymentDateField] : undefined;
    const source: ProcurementFeedSource = {
      itemId: i.id,
      ref: i.ref,
      kind: cfg.kind as ProcurementFeedSource['kind'],
      amount: (cfg.kind === 'invoice' ? parts.toPay : amount) ?? 0,
      date: isIsoDate(d) ? d : null,
      paidDate: isIsoDate(paid) ? paid : null,
    };
    // Retenue de garantie (D-775) : payée le jour où elle est rendue, à part du reste de la facture.
    const released = cfg.retentionReleasedField ? i.fields[cfg.retentionReleasedField] : undefined;
    // Paiements partiels (D-818) : chacun payé à sa date, le reste de la facture à la sienne. Leur somme reste le montant à payer.
    const partial = cfg.kind === 'invoice' ? installmentsOf(i.fields) : [];
    const rest = partial.length > 0 ? { ...source, amount: roundAmount(source.amount - installmentsTotal(partial)) } : source;
    const own = [
      ...partial.map((x) => ({ ...source, amount: x.amount, paidDate: x.date })),
      ...(partial.length === 0 || rest.amount !== 0 ? [rest] : []),
      ...(parts.retention > 0 ? [{ ...source, amount: parts.retention, paidDate: isIsoDate(released) ? released : null }] : []),
    ];
    const mine = ownLine(i);
    const ordered = cfg.kind === 'invoice' && cfg.orderField ? i.fields[cfg.orderField] : undefined;
    const order = typeof ordered === 'string' && !mine.line ? byId.get(ordered) : undefined;
    const ofOrder = order && cfgOf.get(order.typeKey)?.kind === 'order' ? ownLine(order) : undefined;
    const line = mine.line ?? ofOrder?.line;
    const paidOf = own.reduce((n, s) => roundAmount(n + (s.paidDate ? s.amount : 0)), 0);
    // Une méthode qui ne relie pas ses pièces au budget n'a rien à signaler.
    const linkable = !!(mine.field ?? ofOrder?.field);
    if (cancelled) {
      // Annulée, elle n'a plus de montant à compter : seulement ce qui a été versé, quand c'est écrit.
      const last = lastPaymentOf(i.fields, source.paidDate);
      const given = last === null ? paidOf : roundAmount(paidOf - rest.amount + last);
      if (given !== 0 && linkable) unattachedPaid.push({ itemId: i.id, amount: given, cancelled: true });
      continue;
    }
    // Arrondis : montant, acomptes, pénalités.
    const written = turned.has(i.id) ? amountRoundings(cfg, i.fields) : 0;
    const turns = written + (vat ? partial.length : 0);
    // Une facture payée ne laisse plus rien à payer ici : sa retenue de garantie se rappelle à part, à sa date.
    const covered = !cfg.paymentDateField || source.paidDate !== null ? (parts.net ?? 0) : paidOf;
    if (cfg.kind === 'invoice' && typeof ordered === 'string') {
      const took = byLooseOrder.get(ordered) ?? { line: 0, billed: 0, paid: 0, less: 0, turns: 0, all: [] };
      const net = parts.net ?? 0;
      took.all.push({ amount: net, credit: isCreditNote(i.fields), orderId: ordered });
      byLooseOrder.set(ordered, { ...took, less: took.less + parts.penalty, turns: took.turns + turns, ...(line ? { line: took.line + net } : { billed: took.billed + net, paid: took.paid + covered }) });
    }
    if (!line) {
      unattached.push(...own);
      if (cfg.kind === 'invoice' && paidOf !== 0 && linkable) unattachedPaid.push({ itemId: i.id, amount: paidOf });
      if (cfg.kind === 'order') {
        if (linkable) looseOrders.set(i.id, { amount: amount ?? 0, closed: category === 'done', turns });
      } else if (linkable && cfg.paymentDateField && !isCreditNote(i.fields) && (!cfg.approvedStates || (i.state !== null && cfg.approvedStates.includes(i.state)))) {
        looseInvoices.push({ itemId: i.id, orderId: String(ordered ?? ''), amount: roundAmount((parts.net ?? 0) - covered), turns });
      }
      continue;
    }
    const entry = lines.get(line.id) ?? { sources: [], empty: 0, unknown: 0, converted: [], billed: [], byOrder: 0, labels: new Set<string>() };
    entry.sources.push(...own);
    // Tant que le reste n'est pas payé, chaque somme payée en TTC sur un suivi en HT est arrondie aussi.
    if (cfg.kind === 'order') entry.converted.push({ committed: written });
    else {
      const apart = parts.retention > 0 && isIsoDate(paid) !== isIsoDate(released) && written > 0 ? 1 : 0;
      entry.converted.push({ actual: (isIsoDate(paid) ? written : vat?.tracked === 'ht' ? partial.length : 0) + apart, ...(isCreditNote(i.fields) ? { credited: written } : {}) });
      entry.billed.push({ amount: parts.net ?? 0, credit: isCreditNote(i.fields), orderId: typeof ordered === 'string' ? ordered : null });
    }
    if (amount === null) entry.empty++;
    if (!mine.line) entry.byOrder++;
    if (cfg.kind === 'invoice' && !cfg.paymentDateField) entry.unknown++;
    entry.labels.add(type?.fields.find((f) => f.key === cfg.amountField)?.label ?? 'Montant');
    lines.set(line.id, entry);
  }

  const out: ProcurementFeedLine[] = [...lines.entries()].map(([lineId, e]) => {
    const sources = e.sources.sort((a, b) => a.ref.localeCompare(b.ref, 'fr', { numeric: true }));
    const orders = sources.filter((s) => s.kind === 'order');
    const invoices = sources.filter((s) => s.kind === 'invoice');
    const invoiceCount = new Set(invoices.map((s) => s.itemId)).size;
    const committed = orders.reduce((a, s) => roundAmount(a + s.amount), 0);
    const actual = invoices.reduce((a, s) => roundAmount(a + s.amount), 0);
    const paid = invoices.filter((s) => s.paidDate).reduce((a, s) => roundAmount(a + s.amount), 0);
    // Toutes inconnues : « non connu » ; aucune : le montant payé ; entre les deux : le montant, puis le nombre d'inconnues.
    const paidText =
      invoiceCount > 0 && e.unknown === invoiceCount
        ? 'non connu'
        : `${formatMoney(paid)} ${currency}${e.unknown ? ` ; ${plural(e.unknown, 'facture d’un type sans date de paiement', 'factures d’un type sans date de paiement')}` : ''}`;
    const parts = [
      `Commandé selon les pièces : ${plural(orders.length, 'commande non annulée liée', 'commandes non annulées liées')}`,
      `facturé selon les pièces : ${formatMoney(actual)} ${currency} (${plural(invoiceCount, 'facture non annulée liée', 'factures non annulées liées')}), dont payé : ${paidText}`,
      `d’après ${[...e.labels].map((x) => `« ${x} »`).join(' et ')} des pièces`,
    ];
    if (e.byOrder) parts.push(plural(e.byOrder, 'facture rattachée par sa commande', 'factures rattachées par leur commande'));
    const credited = priceCredits(e.billed);
    if (credited > 0) parts.push(`avoirs qui baissent le prix : ${formatMoney(credited)} ${currency}, ni attendus ni à payer`);
    if (e.empty) parts.push(`${plural(e.empty, 'pièce sans montant comptée', 'pièces sans montant comptées')} pour 0`);
    const converted = sumRoundings(e.converted);
    return { lineId, committed, actual, paid, paidUnknownCount: e.unknown, ...(converted ? { converted } : {}), ...(credited > 0 ? { credited } : {}), sources, explanation: `${parts.join(' ; ')}. Montants saisis gardés sur la ligne ; les pièces liées comptent à leur place.` };
  });
  out.sort((a, b) => (byId.get(a.lineId)?.ref ?? '').localeCompare(byId.get(b.lineId)?.ref ?? '', 'fr', { numeric: true }));
  unattached.sort((a, b) => a.ref.localeCompare(b.ref, 'fr', { numeric: true }));
  const refOf = (id: string) => byId.get(id)?.ref ?? '';
  const byRef = (a: { itemId: string }, b: { itemId: string }) => refOf(a.itemId).localeCompare(refOf(b.itemId), 'fr', { numeric: true });
  // Reste à payer d'une commande sans ligne : ce qui y est attendu ou déjà facturé, avoirs et pénalités déduits, moins ce que ses factures ont payé ou
  // porté sur une ligne à elles.
  const open: { itemId: string; kind: 'order' | 'invoice'; amount: number; turns: number }[] = [...looseOrders].map(([itemId, o]) => {
    const took = byLooseOrder.get(itemId);
    if (!took) return { itemId, kind: 'order', amount: o.closed ? 0 : o.amount, turns: o.turns };
    // Terminée, elle n'attend plus rien : ses factures et ses avoirs disent seuls ce qui reste.
    const expected = o.closed ? -Infinity : o.amount - priceCredits(took.all) - took.less - took.line;
    return { itemId, kind: 'order', amount: roundAmount(Math.max(expected, took.billed) - took.paid), turns: o.turns + took.turns };
  });
  for (const x of looseInvoices) if (!looseOrders.has(x.orderId)) open.push({ itemId: x.itemId, kind: 'invoice', amount: x.amount, turns: x.turns });
  return { configured: true, lines: out, unattached, unattachedPaid: unattachedPaid.sort(byRef), unattachedOpen: open.filter((x) => exceeds(x.amount, 0, vatSlack(x.turns))).map(({ itemId, kind, amount }) => ({ itemId, kind, amount })).sort(byRef) };
}

/**
 * Conversion sans perte de montant vers le paramètre `extra` de `computeBudget` (Demande 1 à BAO-8 ; étape 4 : part payée,
 * explication et sources datées). La référence d'une pièce n'est pas transmise (le budget la désigne par son identifiant).
 */
export function toBudgetExtra(feed: ProcurementBudgetFeed): BudgetExtra {
  const lines: NonNullable<BudgetExtra['lines']> = {};
  for (const l of feed.lines) {
    lines[l.lineId] = {
      committed: l.committed,
      actual: l.actual,
      paid: l.paid ?? 0,
      paidUnknownCount: l.paidUnknownCount ?? 0,
      explanation: l.explanation,
      ...(l.converted ? { converted: l.converted } : {}),
      ...(l.credited ? { credited: l.credited } : {}),
      sources: l.sources.map((s) => ({ itemId: s.itemId, kind: s.kind, amount: s.amount, date: s.date ?? null, paidDate: s.paidDate ?? null })),
    };
  }
  return { lines, ...(feed.unattachedPaid.length > 0 ? { unattachedPaid: feed.unattachedPaid } : {}), ...(feed.unattachedOpen.length > 0 ? { unattachedOpen: feed.unattachedOpen } : {}) };
}
