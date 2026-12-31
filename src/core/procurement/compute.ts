/**
 * Marchés et achats (UC-18, BAO-10) : par marché, montant initial, avenants, montant actuel, part des avenants, commandé,
 * facturé, reste sous le plafond, devis non suivis, préavis ; alertes. Fonctions pures, calcul à la lecture.
 *
 * Règles :
 * - les objets supprimés (corbeille) sont absents ; un champ `reference` vers un objet supprimé, absent ou d'un type hors
 *   du bloc est traité comme vide, et l'explication le dit ;
 * - un objet annulé (catégorie d'état `cancelled`) est exclu des sommes et des alertes ;
 * - un avenant ou un marché au statut « à faire » (`todo`) n'est pas encore signé (D-866) : l'avenant est montré à part, le marché commandé ou facturé
 *   est signalé ;
 * - explications : nombres et libellés de champs ou de types seulement, jamais un titre ni une référence d'objet ;
 * - un message d'alerte ne nomme que l'objet de son `itemId` ;
 * - aucun seuil ni ratio par défaut : sans réglage de la méthode, aucune alerte de seuil (R-06).
 */
import type { FieldValues, Item } from '../contracts/entities';
import type {
  PieceKind,
  ProcurementAlert,
  ProcurementAmendmentRow,
  ProcurementConfig,
  ProcurementConfigState,
  ProcurementContractRow,
  ProcurementExplanation,
  ProcurementPieceRow,
  ProcurementSummary,
  ProcurementSupplierRef,
} from '../contracts/api/procurement';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { addDays, dayNumber, formatDateFr, isIsoDate } from '../domain/dates';
import { findState, findType, findWorkflow } from '../domain/method-model';
import { plural } from '../domain/text';
import { formatMoney, roundAmount } from '../finance/format';
import { withUnit } from '../domain/spacing';
import { amountRoundings, invoiceAmounts, num, orderPending } from './amounts';
import { CREDIT_LABEL, isCreditNote } from './credit-notes';
import { openedInvoices } from './invoice-pay';
import { installmentsOf, lastPaymentOf } from './payments';
import { basisCurrency, convertedIds, exceeds, remainder, trackedCurrency, trackedItems, VAT_BASIS_LABELS, vatSlack, type Vat } from '../vat';
import { computeFollowUp, EMPTY_FOLLOW_UP, type AgreementHistory } from './follow-up';

function fieldIn(type: ObjectTypeDef | undefined, key: string | undefined): FieldDef | undefined {
  return key ? type?.fields.find((f) => f.key === key) : undefined;
}

const KIND_LABEL: Record<PieceKind, { one: string; many: string }> = {
  quote: { one: 'devis', many: 'devis' },
  order: { one: 'commande', many: 'commandes' },
  invoice: { one: 'facture', many: 'factures' },
};

/** Devise : celle du bloc, sinon celle du budget (`modules.finance.budget.currency`), sinon « € ». */
export function procurementCurrency(def: MethodDefinition, config: ProcurementConfig | null | undefined): string {
  if (config?.currency) return config.currency;
  const fin = def.modules?.finance as { budget?: { currency?: unknown } } | undefined;
  const c = fin?.budget?.currency;
  return typeof c === 'string' && c.trim() !== '' ? c.trim() : '€';
}

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null);
const refId = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);

interface Ctx {
  def: MethodDefinition;
  byId: Map<string, Item>;
  stateOf: (i: Item) => { label: string | null; category: ProcurementContractRow['category'] };
}

/** Désignation d'un fournisseur : objet d'un type de fournisseur du bloc (titre), ou texte saisi. */
function supplierOf(ctx: Ctx, type: ObjectTypeDef | undefined, key: string | undefined, values: FieldValues, supplierTypes: Set<string>): ProcurementSupplierRef | null {
  const f = fieldIn(type, key);
  if (!f) return null;
  const v = values[f.key];
  if (f.type === 'text') {
    const t = text(v);
    return t === null ? null : { itemId: null, label: t };
  }
  const id = refId(v);
  const target = id ? ctx.byId.get(id) : undefined;
  return target && supplierTypes.has(target.typeKey) ? { itemId: target.id, label: target.title } : null;
}

type RefOutcome = { id: string | null; status: 'none' | 'ok' | 'missing' | 'foreign' };

/** Lien `reference` : vide, retenu, objet supprimé ou absent (`missing`), ou objet d'un type hors de `allowed` (`foreign`). */
function follow(ctx: Ctx, values: FieldValues, key: string | undefined, allowed: Set<string>): RefOutcome {
  const id = key ? refId(values[key]) : null;
  if (!id) return { id: null, status: 'none' };
  const target = ctx.byId.get(id);
  if (!target) return { id: null, status: 'missing' };
  if (!allowed.has(target.typeKey)) return { id: null, status: 'foreign' };
  return { id, status: 'ok' };
}

function emptySummary(def: MethodDefinition, state: ProcurementConfigState, today: string): ProcurementSummary {
  return {
    configured: false,
    issues: state.issues,
    currency: procurementCurrency(def, state.config),
    today,
    contracts: [],
    amendments: [],
    pieces: [],
    suppliers: [],
    ...EMPTY_FOLLOW_UP,
    explanations: [
      {
        key: 'config',
        label: 'Configuration',
        value: null,
        text: state.issues.length
          ? 'Le suivi des marchés et achats est mal réglé dans la méthode : corrigez-le dans Méthodes, onglet « Modules ».'
          : 'La méthode de ce projet ne suit ni marchés ni achats. Ils se règlent dans Méthodes, onglet « Modules ».',
      },
    ],
    types: { contracts: [], amendments: [], pieces: [], suppliers: [], orderLines: [], receipts: [], equipment: [] },
    budgetLinked: false,
  };
}

/** Somme arrondie au centième. */
const sum = (xs: number[]) => xs.reduce((a, b) => roundAmount(a + b), 0);

export function computeProcurement(def: MethodDefinition, state: ProcurementConfigState, items: Item[], today: string, history?: AgreementHistory, vat: Vat | null = null): ProcurementSummary {
  const config = state.config;
  if (!config) return emptySummary(def, state, today);
  const currency = trackedCurrency(procurementCurrency(def, config), vat);
  const money = (n: number) => withUnit(formatMoney(n), currency);
  const { items: written, raised } = openedInvoices(config, items.filter((i) => !i.deletedAt), vat);
  // D-1151 : montants dans la base du suivi ; l'accord et le paiement, eux, partent de ce qui est écrit.
  const live = trackedItems(def, written, vat);
  const turned = convertedIds(def, written, vat);
  const ctx: Ctx = {
    def,
    byId: new Map(live.map((i) => [i.id, i])),
    stateOf: (i) => {
      const st = findState(findWorkflow(def, i.typeKey), i.state);
      return { label: st?.label ?? null, category: st?.category ?? null };
    },
  };
  const contractCfgs = config.contracts.filter((c) => findType(def, c.typeKey));
  const amendmentCfgs = (config.amendments ?? []).filter((c) => findType(def, c.typeKey));
  const pieceCfgs = (config.pieces ?? []).filter((c) => findType(def, c.typeKey));
  const supplierTypes = new Set((config.suppliers ?? []).filter((c) => findType(def, c.typeKey)).map((c) => c.typeKey));
  const contractTypes = new Set(contractCfgs.map((c) => c.typeKey));
  const typesOfKind = (k: PieceKind) => new Set(pieceCfgs.filter((c) => c.kind === k).map((c) => c.typeKey));
  const contractCfgOf = new Map(contractCfgs.map((c) => [c.typeKey, c]));
  const amendmentCfgOf = new Map(amendmentCfgs.map((c) => [c.typeKey, c]));
  const pieceCfgOf = new Map(pieceCfgs.map((c) => [c.typeKey, c]));
  const labelOf = (typeKey: string) => findType(def, typeKey)?.label ?? typeKey;
  const labelled = (cfgs: readonly { typeKey: string }[] | undefined) => (cfgs ?? []).filter((c) => findType(def, c.typeKey)).map((c) => ({ typeKey: c.typeKey, label: labelOf(c.typeKey) }));
  const byRef = (a: { ref: string }, b: { ref: string }) => a.ref.localeCompare(b.ref, 'fr', { numeric: true });

  /* Liens ignorés (explications globales, sans désignation d'objet). */
  let missingLinks = 0;
  let foreignLinks = 0;
  const note = (o: RefOutcome) => {
    if (o.status === 'missing') missingLinks++;
    if (o.status === 'foreign') foreignLinks++;
  };

  /* Avenants. */
  const amendments: ProcurementAmendmentRow[] = live
    .filter((i) => amendmentCfgOf.has(i.typeKey))
    .map((i) => {
      const cfg = amendmentCfgOf.get(i.typeKey)!;
      const st = ctx.stateOf(i);
      const link = follow(ctx, i.fields, cfg.contractField, contractTypes);
      note(link);
      const d = cfg.dateField ? i.fields[cfg.dateField] : undefined;
      return {
        id: i.id,
        ref: i.ref,
        title: i.title,
        typeKey: i.typeKey,
        typeLabel: labelOf(i.typeKey),
        state: i.state,
        stateLabel: st.label,
        excluded: st.category === 'cancelled',
        pending: st.category === 'todo',
        amount: num(i.fields, cfg.amountField),
        date: isIsoDate(d) ? d : null,
        contractId: link.id,
      };
    })
    .sort(byRef);

  /* Pièces. */
  const quoteTypes = typesOfKind('quote');
  const orderTypes = typesOfKind('order');
  const budgetRefTypes = new Set<string>();
  for (const c of pieceCfgs) {
    const f = fieldIn(findType(def, c.typeKey), c.budgetLineField);
    if (f?.refType) budgetRefTypes.add(f.refType);
  }
  const pieces: ProcurementPieceRow[] = live
    .filter((i) => pieceCfgOf.has(i.typeKey))
    .map((i) => {
      const cfg = pieceCfgOf.get(i.typeKey)!;
      const type = findType(def, i.typeKey);
      const st = ctx.stateOf(i);
      const contract = follow(ctx, i.fields, cfg.contractField, contractTypes);
      note(contract);
      const line = follow(ctx, i.fields, cfg.budgetLineField, budgetRefTypes);
      note(line);
      const previous = cfg.kind === 'order' ? follow(ctx, i.fields, cfg.quoteField, quoteTypes) : cfg.kind === 'invoice' ? follow(ctx, i.fields, cfg.orderField, orderTypes) : { id: null, status: 'none' as const };
      note(previous);
      const d = cfg.dateField ? i.fields[cfg.dateField] : undefined;
      const paid = cfg.kind === 'invoice' && cfg.paymentDateField ? i.fields[cfg.paymentDateField] : undefined;
      const credit = cfg.kind === 'invoice' && isCreditNote(i.fields);
      return {
        id: i.id,
        ref: i.ref,
        title: i.title,
        typeKey: i.typeKey,
        typeLabel: credit ? CREDIT_LABEL : (type?.label ?? i.typeKey),
        kind: cfg.kind,
        state: i.state,
        stateLabel: st.label,
        excluded: st.category === 'cancelled',
        amount: num(i.fields, cfg.amountField),
        net: cfg.kind === 'invoice' ? invoiceAmounts(cfg, i.fields).net : num(i.fields, cfg.amountField),
        pending: st.category !== 'cancelled' && orderPending(cfg, i.state),
        date: isIsoDate(d) ? d : null,
        paidDate: isIsoDate(paid) ? paid : null,
        installments: cfg.kind === 'invoice' ? installmentsOf(i.fields) : [],
        lastPaid: cfg.kind === 'invoice' ? lastPaymentOf(i.fields, isIsoDate(paid) ? paid : null) : null,
        contractId: contract.id,
        budgetLineId: line.id,
        supplier: supplierOf(ctx, type, cfg.supplierField, i.fields, supplierTypes),
        previousId: previous.id,
        withoutOrder: cfg.kind === 'invoice' && !!cfg.orderField && previous.id === null,
        followed: null,
        ...(credit ? { credit: true as const } : {}),
        ...(raised.has(i.id) ? { raised: true as const } : {}),
      };
    })
    .sort(byRef);
  // Devis suivis : une commande non annulée qui désigne le devis.
  const quotesTracked = pieceCfgs.some((c) => c.kind === 'order' && c.quoteField);
  const followedQuotes = new Set(pieces.filter((p) => p.kind === 'order' && !p.excluded && p.previousId).map((p) => p.previousId!));
  for (const p of pieces) if (p.kind === 'quote' && quotesTracked) p.followed = followedQuotes.has(p.id);

  /* Marchés. */
  const turnedIn = (list: readonly ProcurementPieceRow[]) => list.reduce((n, p) => n + (turned.has(p.id) ? amountRoundings(pieceCfgOf.get(p.typeKey)!, ctx.byId.get(p.id)?.fields ?? {}) : 0), 0);
  const alerts: ProcurementAlert[] = [];
  const contracts: ProcurementContractRow[] = live
    .filter((i) => contractCfgOf.has(i.typeKey))
    .map((i): ProcurementContractRow => {
      const cfg = contractCfgOf.get(i.typeKey)!;
      const type = findType(def, i.typeKey);
      const st = ctx.stateOf(i);
      const excluded = st.category === 'cancelled';
      const open = st.category !== 'cancelled' && st.category !== 'done';
      const date = (key: string | undefined) => {
        const v = key ? i.fields[key] : undefined;
        return isIsoDate(v) ? v : null;
      };
      const start = date(cfg.startField ?? type?.roles?.start);
      const end = date(cfg.endField ?? type?.roles?.due);
      const noticeRaw = num(i.fields, cfg.noticeDaysField);
      const noticeDays = noticeRaw === null ? null : Math.trunc(noticeRaw);
      // Un préavis démesuré donne une date hors calendrier : pas d'échéance, plutôt qu'une synthèse impossible à lire.
      const deadline = end !== null && noticeDays !== null && Math.abs(noticeDays) < 1_000_000 ? addDays(end, -noticeDays) : null;
      const noticeDeadline = isIsoDate(deadline) ? deadline : null;
      const noticeDaysLeft = noticeDeadline !== null && isIsoDate(today) ? dayNumber(noticeDeadline) - dayNumber(today) : null;
      const procField = fieldIn(type, cfg.procedureField);
      const procKey = procField ? text(i.fields[procField.key]) : null;

      const ams = amendments.filter((a) => a.contractId === i.id);
      const amsCounted = ams.filter((a) => !a.excluded && !a.pending);
      const amsPending = ams.filter((a) => a.pending);
      const amendmentsPending = sum(amsPending.map((a) => a.amount ?? 0));
      const amsEmpty = amsCounted.filter((a) => a.amount === null).length;
      const amendmentsTotal = sum(amsCounted.map((a) => a.amount ?? 0));
      const initial = num(i.fields, cfg.initialAmountField);
      const current = initial === null && amsCounted.length === 0 ? null : roundAmount((initial ?? 0) + amendmentsTotal);
      const amendmentShare = initial !== null && initial !== 0 ? Math.round((amendmentsTotal / initial) * 1000) / 10 : null;
      const ceiling = num(i.fields, cfg.ceilingField);
      const cap = ceiling ?? current;
      const capSource: ProcurementContractRow['capSource'] = ceiling !== null ? 'ceiling' : current !== null ? 'current' : null;

      const linked = pieces.filter((p) => p.contractId === i.id);
      const counted = (k: PieceKind) => linked.filter((p) => p.kind === k && !p.excluded);
      const allOrders = counted('order');
      const orders = allOrders.filter((p) => !p.pending);
      const waiting = allOrders.filter((p) => p.pending);
      const invoices = counted('invoice');
      const quotes = counted('quote');
      const ordered = sum(orders.map((p) => p.amount ?? 0));
      const pending = sum(waiting.map((p) => p.amount ?? 0));
      const invoiced = sum(invoices.map((p) => p.net ?? 0));
      const consumed = Math.max(ordered, invoiced);
      // D-1216 : ce que l'arrondi de la TVA explique n'est ni un dépassement ni un reste négatif.
      const roundings = { orders: turnedIn(orders), waiting: turnedIn(waiting), invoices: turnedIn(invoices) };
      const limitRoundings = (turned.has(i.id) ? 1 : 0) + (ceiling === null ? amsCounted.filter((a) => turned.has(a.id)).length : 0);
      const capSlack = vatSlack(limitRoundings + (ordered >= invoiced ? roundings.orders : roundings.invoices));
      const left = cap === null ? null : roundAmount(cap - consumed);
      const remaining = left === null ? null : remainder(left, capSlack);
      const quotesPending = quotesTracked ? quotes.filter((q) => q.followed === false).length : null;

      /* Explications (nombres et libellés de champs seulement). */
      const fLabel = (key: string | undefined, fallback: string) => fieldIn(type, key)?.label ?? fallback;
      const initialLabel = fLabel(cfg.initialAmountField, 'Montant initial');
      const ex: ProcurementExplanation[] = [];
      ex.push({
        key: 'initial',
        label: 'Montant initial',
        value: initial,
        text: initial === null ? `Champ « ${initialLabel} » non renseigné : compté pour 0.` : `Valeur du champ « ${initialLabel} » : ${money(initial)}.`,
      });
      const amLabels = [...new Set(amsCounted.map((a) => fieldIn(findType(def, a.typeKey), amendmentCfgOf.get(a.typeKey)!.amountField)?.label ?? 'Montant'))];
      const amParts = [`Total « ${amLabels.join(' / ') || 'Montant'} » sur ${plural(amsCounted.length, 'avenant', 'avenants')}`];
      if (amsEmpty) amParts.push(`${plural(amsEmpty, 'avenant sans montant, compté', 'avenants sans montant, comptés')} pour 0`);
      if (amsPending.length) amParts.push(`${plural(amsPending.length, 'avenant pas encore signé, non compté', 'avenants pas encore signés, non comptés')} (${money(amendmentsPending)})`);
      const amsCancelled = ams.filter((a) => a.excluded).length;
      if (amsCancelled) amParts.push(plural(amsCancelled, 'avenant annulé, non compté', 'avenants annulés, non comptés'));
      ex.push({ key: 'amendments', label: 'Avenants', value: amendmentsTotal, text: `${amParts.join(' ; ')} = ${money(amendmentsTotal)}.` });
      ex.push({
        key: 'current',
        label: 'Montant actuel',
        value: current,
        text: current === null ? 'Ni montant initial ni avenant signé : pas de montant actuel.' : `Montant initial + avenants = ${money(initial ?? 0)} + ${money(amendmentsTotal)} = ${money(current)}.`,
      });
      if (amendmentShare !== null) {
        ex.push({ key: 'amendment_share', label: 'Part des avenants', value: amendmentShare, text: `Avenants ÷ montant initial = ${money(amendmentsTotal)} ÷ ${money(initial!)} = ${String(amendmentShare).replace('.', ',')} %.` });
      }
      for (const [key, label, list] of [
        ['ordered', 'Commandé', orders],
        ['invoiced', 'Facturé', invoices],
      ] as const) {
        const cancelled = linked.filter((p) => p.kind === (key === 'ordered' ? 'order' : 'invoice') && p.excluded).length;
        const empty = list.filter((p) => p.amount === null).length;
        const fields = [...new Set(list.map((p) => fieldIn(findType(def, p.typeKey), pieceCfgOf.get(p.typeKey)!.amountField)?.label ?? 'Montant'))];
        const k = KIND_LABEL[key === 'ordered' ? 'order' : 'invoice'];
        const parts = [`Total « ${fields.join(' / ') || 'Montant'} » sur ${plural(list.length, k.one, k.many)}`];
        if (empty) parts.push(`${plural(empty, `${k.one} sans montant, comptée`, `${k.many} sans montant, comptées`)} pour 0`);
        if (cancelled) parts.push(plural(cancelled, `${k.one} annulée, non comptée`, `${k.many} annulées, non comptées`));
        if (key === 'ordered' && waiting.length) parts.push(`${plural(waiting.length, 'commande pas encore passée, non comptée', 'commandes pas encore passées, non comptées')} (${money(pending)})`);
        const credits = list.filter((p) => p.credit).length;
        if (credits) parts.push(`dont ${plural(credits, 'avoir, en moins', 'avoirs, en moins')}`);
        if (key === 'invoiced' && list.some((p) => p.amount !== null && p.net !== roundAmount(p.amount))) parts.push('acomptes déduits et pénalités retirés');
        const value = key === 'ordered' ? ordered : invoiced;
        ex.push({ key, label, value, text: `${parts.join(' ; ')} = ${money(value)}.` });
      }
      ex.push({ key: 'consumed', label: 'Consommé', value: consumed, text: `Le plus grand du commandé (${money(ordered)}) et du facturé (${money(invoiced)}) = ${money(consumed)}.` });
      ex.push({
        key: 'remaining',
        label: 'Reste sous le plafond',
        value: remaining,
        text:
          cap === null
            ? 'Ni plafond ni montant actuel : pas de reste calculé.'
            : `${capSource === 'ceiling' ? `Champ « ${fLabel(cfg.ceilingField, 'Plafond')} »` : 'Montant actuel (aucun plafond saisi)'} − consommé = ${money(cap)} − ${money(consumed)} = ${money(left!)}${left === remaining ? '' : ' (arrondi de la TVA, compté pour 0)'}.`,
      });
      if (quotesPending !== null) {
        ex.push({ key: 'quotes_pending', label: 'Devis non suivis', value: quotesPending, text: `${plural(quotes.length, 'devis non annulé lié', 'devis non annulés liés')}, dont ${plural(quotesPending, 'sans commande qui le suit', 'sans commande qui les suit')}.` });
      }
      if (noticeDeadline !== null) {
        ex.push({
          key: 'notice',
          label: 'Date limite de préavis',
          value: noticeDaysLeft,
          text: `Fin (${end}) − ${plural(noticeDays!, 'jour', 'jours')} de préavis (champ « ${fLabel(cfg.noticeDaysField, 'Préavis')} », jours du calendrier) = ${noticeDeadline}.`,
        });
      }

      const row: ProcurementContractRow = {
        id: i.id,
        ref: i.ref,
        title: i.title,
        typeKey: i.typeKey,
        typeLabel: type?.label ?? i.typeKey,
        state: i.state,
        stateLabel: st.label,
        category: st.category,
        excluded,
        open,
        number: text(cfg.numberField ? i.fields[cfg.numberField] : undefined),
        supplier: supplierOf(ctx, type, cfg.supplierField, i.fields, supplierTypes),
        procedure: procKey ? { key: procKey, label: procField?.options?.find((o) => o.key === procKey)?.label ?? procKey } : null,
        start,
        end,
        noticeDays,
        noticeDeadline,
        noticeDaysLeft,
        initial,
        amendmentsTotal,
        amendmentsCount: amsCounted.length,
        amendmentsPending,
        amendmentsPendingCount: amsPending.length,
        current,
        amendmentShare,
        ceiling,
        cap,
        capSource,
        ordered,
        pending,
        invoiced,
        consumed,
        remaining,
        quotesPending,
        amendmentIds: ams.map((a) => a.id),
        pieceIds: linked.map((p) => p.id),
        explanations: ex,
      };

      /* Alertes du marché (ne nomment que lui). */
      if (!excluded) {
        const who = `${i.ref} « ${i.title} »`;
        const push = (level: ProcurementAlert['level'], kind: ProcurementAlert['kind'], message: string) => alerts.push({ level, kind, itemId: i.id, message: `${who} : ${message}` });
        if (current !== null && current < 0) push('danger', 'negative', `montant actuel négatif (${money(current)}) : avenants en moins-value supérieurs au montant initial.`);
        if (st.category === 'todo' && orders.length + invoices.length > 0) {
          const done = [orders.length > 0 ? plural(orders.length, 'commande passée', 'commandes passées') : '', invoices.length > 0 ? plural(invoices.length, 'facture reçue', 'factures reçues') : ''].filter(Boolean).join(' et ');
          push('warning', 'contract_not_signed', `${done} alors que le marché n’est pas encore signé (statut « ${st.label} »).`);
        }
        if (cap !== null && cap > 0) {
          const capName = capSource === 'ceiling' ? 'plafond' : 'montant actuel';
          if (exceeds(consumed, cap, capSlack)) push('danger', 'ceiling', `consommé ${money(consumed)} supérieur au ${capName} (${money(cap)}) de ${money(roundAmount(consumed - cap))}.`);
          else if (config.warningRatio !== undefined && consumed >= config.warningRatio * cap) {
            push('warning', 'ceiling', `consommé ${money(consumed)}, soit ${Math.round((consumed / cap) * 100)} % du ${capName} (seuil d’alerte : ${Math.round(config.warningRatio * 100)} %).`);
          }
        }
        if (cap !== null && cap > 0 && pending > 0 && !exceeds(consumed, cap, capSlack) && exceeds(roundAmount(consumed + pending), cap, vatSlack(limitRoundings + roundings.waiting + (ordered >= invoiced ? roundings.orders : roundings.invoices)))) {
          push('warning', 'pending_over_cap', `les commandes en attente (${money(pending)}) feraient dépasser le ${capSource === 'ceiling' ? 'plafond' : 'montant actuel'} (${money(cap)}).`);
        }
        if (exceeds(invoiced, ordered, vatSlack(roundings.orders + roundings.invoices)) && orders.length > 0) push('warning', 'invoiced_over_ordered', `facturé ${money(invoiced)} supérieur au commandé ${money(ordered)}.`);
        if (open && noticeDeadline !== null && noticeDaysLeft !== null) {
          if (noticeDaysLeft < 0) push('danger', 'notice', `date limite de préavis passée (${formatDateFr(noticeDeadline)}).`);
          else if (config.noticeHorizonDays !== undefined && noticeDaysLeft <= config.noticeHorizonDays) {
            push('warning', 'notice', `date limite de préavis le ${formatDateFr(noticeDeadline)}, dans ${plural(noticeDaysLeft, 'jour', 'jours')} du calendrier.`);
          }
        }
        const amount = current;
        const reached = (config.thresholds ?? []).filter((t) => amount !== null && amount >= t.amount).sort((a, b) => b.amount - a.amount)[0];
        if (reached) push('warning', 'threshold', `montant ${money(amount!)} supérieur ou égal au seuil « ${reached.label} » (${money(reached.amount)}) saisi par la méthode : à vérifier par une personne.`);
        if (config.amendmentRatio !== undefined && initial !== null && initial > 0 && amendmentsTotal / initial > config.amendmentRatio) {
          push('warning', 'amendments', `avenants ${money(amendmentsTotal)}, soit ${String(amendmentShare).replace('.', ',')} % du montant initial (au-delà de ${Math.round(config.amendmentRatio * 1000) / 10} % saisi par la méthode) : à vérifier par une personne.`);
        }
      }
      return row;
    })
    .sort(byRef);

  /* Alertes des pièces : facture sans commande (comptée en réalisé, signalée). */
  for (const p of pieces) {
    if (p.withoutOrder && !p.excluded && !p.credit) alerts.push({ level: 'warning', kind: 'without_order', itemId: p.id, message: `${p.ref} « ${p.title} » : facture sans commande liée (comptée dans le facturé).` });
  }

  const followUp = computeFollowUp(def, config, live, pieces, today, currency, history, vat && { vat, written: new Map(written.map((i) => [i.id, i])) });
  alerts.push(...followUp.alerts);

  /* Explications globales. */
  const explanations: ProcurementExplanation[] = [];
  const outside = pieces.filter((p) => p.contractId === null && !p.excluded);
  if (outside.length) explanations.push({ key: 'outside', label: 'Pièces hors marché', value: outside.length, text: `${plural(outside.length, 'pièce non annulée sans marché retenu', 'pièces non annulées sans marché retenu')} : comptées dans aucun marché.` });
  if (missingLinks) explanations.push({ key: 'missing_links', label: 'Liens vers un objet supprimé', value: missingLinks, text: `${plural(missingLinks, 'lien vise', 'liens visent')} un objet supprimé ou absent : traités comme vides.` });
  if (foreignLinks) explanations.push({ key: 'foreign_links', label: 'Liens hors du bloc', value: foreignLinks, text: `${plural(foreignLinks, 'lien vise', 'liens visent')} un objet d’un type non désigné par le bloc : ignorés.` });
  explanations.push({
    key: 'rules',
    label: 'Règles du calcul',
    value: null,
    text: `Les pièces annulées ne comptent ni dans les sommes ni dans les alertes. Un avenant compte une fois signé, quand la méthode ne range plus son statut dans « À faire ». ${vat ? `Tous les montants sont en ${VAT_BASIS_LABELS[vat.tracked]} : ceux qui sont écrits autrement sont convertis avec leur taux de TVA. Les seuils de la méthode se comparent à ces montants` : 'Les montants sont additionnés tels que saisis, sans conversion HT ou TTC'}. Les seuils et les ratios viennent de la méthode seulement.`,
  });

  const suppliers = live
    .filter((i) => supplierTypes.has(i.typeKey))
    .map((i) => ({ id: i.id, ref: i.ref, title: i.title, typeKey: i.typeKey }))
    .sort(byRef);

  return {
    configured: true,
    issues: [],
    currency,
    ...(vat ? { payCurrency: basisCurrency(currency, 'ttc') } : {}),
    today,
    contracts,
    amendments,
    pieces,
    suppliers,
    ...followUp,
    alerts,
    explanations,
    types: {
      contracts: contractCfgs.map((c) => ({ typeKey: c.typeKey, label: labelOf(c.typeKey) })),
      amendments: amendmentCfgs.map((c) => ({ typeKey: c.typeKey, label: labelOf(c.typeKey), contractField: c.contractField })),
      pieces: pieceCfgs.map((c) => ({ typeKey: c.typeKey, label: labelOf(c.typeKey), kind: c.kind, contractField: c.contractField ?? null })),
      suppliers: [...supplierTypes].map((k) => ({ typeKey: k, label: labelOf(k) })),
      orderLines: labelled(config.orderLines),
      receipts: labelled(config.receipts),
      equipment: labelled(config.equipment),
    },
    budgetLinked: pieceCfgs.some((c) => !!c.budgetLineField),
  };
}
