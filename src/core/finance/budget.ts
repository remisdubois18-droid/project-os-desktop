/**
 * Budget et achats (UC-18) : totaux prévu / engagé / réalisé, écarts, alertes de dépassement, ventilations par
 * catégorie et par état du cycle d'achat (workflow du type). Chaque total est accompagné de son explication.
 * Fonctions pures ; les lignes annulées (catégorie d'état `cancelled`) sont exclues des totaux.
 */
import type { BaselineBudgetChange, BaselineBudgetComparison, BaselineBudgetSnapshot, FieldValues, Item } from '../contracts/entities';
import type {
  BudgetAlert,
  BudgetAmounts,
  BudgetConfig,
  BudgetExtra,
  BudgetGroup,
  BudgetLine,
  BudgetMeasure,
  BudgetRemark,
  BudgetSummary,
  BudgetTransfers,
  BudgetTypeConfig,
  FinanceConfigState,
  VatRoundings,
} from '../contracts/api/finance';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { findState, findType, findWorkflow } from '../domain/method-model';
import { plural } from '../domain/text';
import { formatMoney, roundAmount } from './format';
import { computeTransfers, exceedsPlanned, invalidTransferText, lineOverruns, negativePlannedText, plannedOf, totalsSlack } from './budget-transfers';
import { computeBudgetOutlook, enteredPlannedDate, forecastRoundings, lineOutlook, paidOverrunAlertKind, paidOverrunMessage } from './budget-outlook';
import { lineYearsOutlook } from './budget-years';
import { convert, convertedIds, exceeds, remainder, slackBetween, sumRoundings, trackedCurrency, trackedEnvelope, trackedItems, VAT_BASIS_LABELS, vatOf, vatOfItem, type Vat } from '../vat';

const FIELD_OF: Record<BudgetMeasure, keyof BudgetTypeConfig> = { planned: 'plannedField', committed: 'committedField', actual: 'actualField' };
const MEASURE_NAME: Record<BudgetMeasure, string> = { planned: 'prévu', committed: 'commandé', actual: 'payé' };

const zero = (): BudgetAmounts => ({ planned: 0, committed: 0, actual: 0 });

function num(values: FieldValues, key: string | undefined): number | null {
  if (!key) return null;
  const v = values[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function fieldIn(type: ObjectTypeDef | undefined, key: string | undefined): FieldDef | undefined {
  return key ? type?.fields.find((f) => f.key === key) : undefined;
}

/**
 * RCD-16 (audit du 21/12/2026) et règle du propriétaire du 21/12/2026 : chaque montant est arrondi au centième comme il est
 * affiché, puis les montants arrondis sont additionnés exactement (en centimes entiers). Le total est donc toujours égal à la
 * somme des montants affichés, comme sur une facture ou un mandat : trois lignes de 0,105 (affichées 0,11) font 0,33.
 */
const cents = (n: number | null | undefined) => Math.round(roundAmount(n ?? 0) * 100);
function add(totals: BudgetAmounts, line: BudgetLine): void {
  totals.planned = (cents(totals.planned) + cents(line.planned)) / 100;
  totals.committed = (cents(totals.committed) + cents(line.committed)) / 100;
  totals.actual = (cents(totals.actual) + cents(line.actual)) / 100;
}

const overrun = (t: BudgetAmounts, has: Record<BudgetMeasure, boolean>, lines: readonly Pick<BudgetLine, BudgetMeasure | 'converted'>[]) =>
  has.planned && (['committed', 'actual'] as const).some((m) => has[m] && exceedsPlanned(t[m], t.planned, totalsSlack(lines, 'planned', m)));

/** Un avoir réglé est de l'argent rendu : il se nomme à part et vient en moins dans la somme. */
function looseText(loose: readonly { amount: number }[]): string {
  const credits = loose.filter((x) => x.amount < 0).length;
  const bills = loose.length - credits;
  if (credits === 0) return plural(bills, 'facture payée n’est rattachée', 'factures payées ne sont rattachées');
  if (bills === 0) return plural(credits, 'avoir réglé n’est rattaché', 'avoirs réglés ne sont rattachés');
  return `${plural(bills, 'facture payée', 'factures payées')} et ${plural(credits, 'avoir réglé', 'avoirs réglés')} ne sont rattachés`;
}

/** D-1460 : commandes passées et factures à payer que le budget ne voit pas. */
function openText(open: readonly { kind: 'order' | 'invoice'; amount: number }[], money: (n: number) => string): string {
  const orders = open.filter((x) => x.kind === 'order').length;
  const bills = open.length - orders;
  const sum = money(open.reduce((n, x) => roundAmount(n + x.amount), 0));
  const who = [...(orders > 0 ? [plural(orders, 'commande', 'commandes')] : []), ...(bills > 0 ? [plural(bills, 'facture à payer', 'factures à payer')] : [])].join(' et ');
  return `${who} ${open.length === 1 ? 'n’est rattachée' : 'ne sont rattachées'} à aucune ligne du budget : il y reste ${sum} à payer.`;
}

function emptySummary(state: FinanceConfigState, config: BudgetConfig | undefined): BudgetSummary {
  return {
    configured: false,
    issues: state.issues,
    currency: config?.currency ?? '€',
    measures: [],
    totals: zero(),
    variances: { committed: 0, actual: 0 },
    envelope: null,
    lines: [],
    byCategory: [],
    byState: [],
    alerts: [],
    explanations: [
      {
        key: 'config',
        label: 'Configuration',
        value: null,
        text: state.issues.length
          ? 'Le suivi du budget est mal réglé dans la méthode : corrigez « Budget et charge » dans Méthodes, onglet « Modules ».'
          : 'La méthode de ce projet ne suit pas de budget. Il se règle dans Méthodes, onglet « Modules ».',
      },
    ],
    types: [],
  };
}

const finite = (x: number | undefined): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null);

/**
 * Montants des pièces liées d'une ligne (sous-étape 4c-3, D-274) : sources gardées entières (sorte, montant, date, date de
 * paiement), part payée, décompte des factures d'un type sans date de paiement et explication du module des achats, **tels
 * que reçus** ; rien n'est recalculé ni deviné ici. Quand `extra` porte la part payée (pièces d'achat), l'écart avec les
 * montants saisis est calculé : `committed` = commandé saisi − commandes liées ; `paid` = payé saisi − payé selon les pièces
 * (un montant saisi vide compte 0) ; chaque part vaut `null` en cas d'égalité, si le type ne suit pas la mesure, si le
 * montant des pièces manque, ou, pour `paid`, dès qu'une facture liée est d'un type sans date de paiement (payé non connu).
 * L'écart est dit sur la ligne. Audit US-036 (D-335) : la ligne compte les pièces à la place de la saisie (`countedAmounts`) ; `counted` et
 * `entered` le disent.
 */
/**
 * Audit US-036 (DATA-07, D-335) — une seule source par montant d'une ligne : quand des pièces d'achat y sont liées, le commandé
 * compté est celui des commandes liées (au moins une commande liée) et le payé compté celui des factures liées (au moins une
 * facture liée, toutes d'un type qui désigne la date de paiement : sinon le payé n'est pas connu et la saisie compte, avec une
 * alerte). Sans pièce de la sorte, la saisie compte. Une mesure que le type ne suit pas n'est jamais comptée.
 */
export function countedAmounts(
  x: NonNullable<BudgetExtra['lines']>[string] | undefined,
  cfg: Pick<BudgetTypeConfig, 'committedField' | 'actualField'>,
  entered: { committed: number | null; actual: number | null },
): { committed: number | null; actual: number | null; counted: { committed: boolean; paid: boolean }; paidUnknown: boolean } {
  const sources = x?.sources ?? [];
  const orders = sources.filter((s) => s.kind === 'order').length;
  const invoices = sources.filter((s) => s.kind === 'invoice').length;
  const unknown = typeof x?.paidUnknownCount === 'number' && Number.isFinite(x.paidUnknownCount) ? x.paidUnknownCount : 0;
  const ordered = finite(x?.committed);
  const paid = finite(x?.paid);
  const countCommitted = !!cfg.committedField && orders > 0 && ordered !== null;
  const countPaid = !!cfg.actualField && invoices > 0 && unknown === 0 && paid !== null;
  return {
    committed: countCommitted ? ordered : entered.committed,
    actual: countPaid ? paid : entered.actual,
    counted: { committed: countCommitted, paid: countPaid },
    paidUnknown: !!cfg.actualField && invoices > 0 && unknown > 0,
  };
}

function linkedAmounts(x: NonNullable<BudgetExtra['lines']>[string], cfg: BudgetTypeConfig, committed: number | null, actual: number | null): NonNullable<BudgetLine['linked']> {
  const pieces = { committed: finite(x.committed), actual: finite(x.actual) };
  const paid = finite(x.paid);
  const unknown = typeof x.paidUnknownCount === 'number' && Number.isFinite(x.paidUnknownCount) ? x.paidUnknownCount : 0;
  const part = (tracked: boolean, entered: number | null, linked: number | null): number | null => {
    if (!tracked || linked === null) return null;
    const diff = roundAmount((entered ?? 0) - linked);
    return diff === 0 ? null : diff;
  };
  return {
    ...pieces,
    ...(paid !== null ? { paid } : {}),
    ...(x.paidUnknownCount !== undefined ? { paidUnknownCount: unknown } : {}),
    ...(typeof x.explanation === 'string' ? { explanation: x.explanation } : {}),
    ...(paid !== null ? { gap: { committed: part(!!cfg.committedField, committed, pieces.committed), paid: unknown > 0 ? null : part(!!cfg.actualField, actual, paid) } } : {}),
    counted: countedAmounts(x, cfg, { committed, actual }).counted,
    entered: { committed, actual },
    sources: (x.sources ?? []).map((src) => ({
      itemId: src.itemId,
      ...(src.kind !== undefined ? { kind: src.kind } : {}),
      ...(src.amount !== undefined ? { amount: src.amount } : {}),
      ...(src.date !== undefined ? { date: src.date } : {}),
      ...(src.paidDate !== undefined ? { paidDate: src.paidDate } : {}),
    })),
  };
}

/**
 * Pièces liées d'une ligne, mêmes mots à l'écran et à l'export (CH-12 ; D-274, réponse 5 : « Écart sur la ligne seulement ») :
 * l'explication du module des achats **telle quelle**, et, s'il y a un écart, « Écart avec les pièces : commandé saisi 6 000 €,
 * commandes liées 5 000 € » (même forme pour le payé). `null` sans pièce liée ; `gap` `null` sans écart ou sur une ligne annulée
 * (elle n'entre dans aucun total). Un montant saisi vide est écrit 0 (il compte 0).
 */
export function linkedPiecesText(l: Pick<BudgetLine, 'linked' | 'committed' | 'actual' | 'excluded'>, money: (n: number) => string): { explanation: string | null; gap: string | null } | null {
  const x = l.linked;
  if (!x) return null;
  // Audit US-036 : montants saisis (gardés dans `entered`) ; avant ce lot, la ligne portait toujours la saisie.
  const entered = x.entered ?? { committed: l.committed, actual: l.actual };
  const parts: string[] = [];
  if (!l.excluded && x.gap) {
    // Rien de saisi et les pièces comptées : elles donnent le montant, il n'y a pas d'écart à dire.
    if (x.gap.committed !== null && x.committed !== null && !(x.counted?.committed && entered.committed === null)) {
      parts.push(
        x.counted?.committed
          ? `commandé compté d’après les commandes liées ${money(x.committed)} (saisi sur la ligne ${money(entered.committed ?? 0)}, non compté)`
          : `commandé saisi ${money(entered.committed ?? 0)}, commandes liées ${money(x.committed)}`,
      );
    }
    if (x.gap.paid !== null && x.paid !== undefined && !(x.counted?.paid && entered.actual === null)) {
      parts.push(
        x.counted?.paid
          ? `payé compté d’après les factures liées ${money(x.paid)} (saisi sur la ligne ${money(entered.actual ?? 0)}, non compté)`
          : `payé saisi ${money(entered.actual ?? 0)}, factures liées payées ${money(x.paid)}`,
      );
    }
  }
  return { explanation: x.explanation ?? null, gap: parts.length ? `Écart avec les pièces : ${parts.join(' ; ')}` : null };
}

/**
 * D-335 (réponse du propriétaire du 2026-12-15) : écart entre le réel des pièces liées (compté) et le montant saisi sur la ligne, dit
 * en une phrase ; `null` sans écart, sans pièce comptée ou sur une ligne annulée.
 */
export function piecesGapText(l: Pick<BudgetLine, 'linked' | 'excluded'>, money: (n: number) => string): string | null {
  const x = l.linked;
  if (!x || l.excluded || !x.gap) return null;
  const entered = x.entered ?? { committed: null, actual: null };
  const parts: string[] = [];
  if (x.counted?.committed && x.gap.committed !== null && x.committed !== null && entered.committed !== null) {
    parts.push(`commandé d’après les pièces ${money(x.committed)}, saisi ${money(entered.committed)} (écart ${money(Math.abs(x.gap.committed))})`);
  }
  if (x.counted?.paid && x.gap.paid !== null && x.paid !== undefined && entered.actual !== null) {
    parts.push(`payé d’après les pièces ${money(x.paid)}, saisi ${money(entered.actual)} (écart ${money(Math.abs(x.gap.paid))})`);
  }
  return parts.length ? `${parts.join(' ; ')}. Les pièces sont comptées : corrigez la saisie ou reprenez le montant des pièces.` : null;
}

/** Valeurs à écrire pour aligner la saisie de la ligne sur les pièces comptées (geste « Reprendre le montant des pièces ») ; `{}` sans écart. */
export function alignWithPiecesFields(l: Pick<BudgetLine, 'linked' | 'excluded'>, cfg: Pick<BudgetTypeConfig, 'committedField' | 'actualField'>): Record<string, number> {
  const x = l.linked;
  const out: Record<string, number> = {};
  if (!x || l.excluded || !x.gap) return out;
  if (cfg.committedField && x.counted?.committed && x.gap.committed !== null && x.committed !== null) out[cfg.committedField] = x.committed;
  if (cfg.actualField && x.counted?.paid && x.gap.paid !== null && x.paid !== undefined) out[cfg.actualField] = x.paid;
  return out;
}

/** Ce que l'écran et l'historique savent de la saisie d'une ligne ; rien quand elle est déjà dans la base du suivi. */
function lineVat(def: MethodDefinition, vat: Vat | null, item: Item | undefined): Pick<BudgetLine, 'vatRatio'> {
  const x = vat && item && vatOfItem(def, vat, item);
  return vat && x && x.entered !== vat.tracked && x.ratio !== 1 ? { vatRatio: convert(1, x.entered, vat.tracked, x.ratio) } : {};
}

/**
 * D-1216 : arrondis de TVA d'une ligne, mesure par mesure. `own` : la ligne est écrite dans l'autre base ; `moved` : virements convertis ajoutés à son
 * prévu ; commandé et payé ont ceux de leurs pièces quand elles comptent à la place de la saisie. Partagé avec le portefeuille.
 */
export function lineRoundings(line: Record<BudgetMeasure, number | null>, own: boolean, moved: number, pieces: NonNullable<BudgetExtra['lines']>[string] | undefined, counted: { committed: boolean; paid: boolean }): VatRoundings | undefined {
  const entered = (n: number | null) => (own && n ? 1 : 0);
  const of = pieces?.converted;
  return sumRoundings([
    {
      planned: entered(line.planned) + moved,
      committed: counted.committed ? (of?.committed ?? 0) : entered(line.committed),
      actual: counted.paid ? (of?.actual ?? 0) : entered(line.actual),
      credited: of?.credited ?? 0,
    },
  ]);
}

/** Virements validés et convertis d'une base de TVA à l'autre, par ligne du budget. */
export function convertedMoves(transfers: BudgetTransfers | null, turned: ReadonlySet<string>): Map<string, number> {
  const out = new Map<string, number>();
  for (const t of transfers?.rows ?? []) {
    if (t.status !== 'counted' || !turned.has(t.id)) continue;
    for (const l of [t.from, t.to]) if (l) out.set(l.id, (out.get(l.id) ?? 0) + 1);
  }
  return out;
}

/**
 * D-1215 : part du commandé que les avoirs retirent de ce qui reste attendu. Jamais plus que ce qui n'est pas encore facturé, avoirs compris : une
 * facture refaite après un avoir compte en entier.
 */
function creditedPart(x: NonNullable<BudgetExtra['lines']>[string] | undefined, committed: number | null): number {
  const credited = finite(x?.credited) ?? 0;
  if (committed === null || credited <= 0) return 0;
  return Math.min(credited, Math.max(0, roundAmount(committed - Math.max(0, finite(x?.actual) ?? 0))));
}

/**
 * `extra` (BAO-8, demande BAO-10-1) : montants venus d'ailleurs, par identifiant de ligne ; montrés à côté de la ligne
 * (`linked`), jamais à la place d'une valeur saisie ni dans un total. Absent : résultat identique.
 */
export function computeBudget(def: MethodDefinition, state: FinanceConfigState, raw: Item[], projectFields: FieldValues = {}, extra?: BudgetExtra): BudgetSummary {
  const config = state.config?.budget;
  if (!config) return emptySummary(state, config);
  // D-1151 : tous les montants dans la même base, HT ou TTC ; sans réglage de la TVA, les éléments tels quels.
  const vat = vatOf(projectFields);
  const items = trackedItems(def, raw, vat);
  const written = vat && new Map(raw.map((i) => [i.id, i]));
  const currency = trackedCurrency(config.currency ?? '€', vat);
  const money = (n: number) => `${formatMoney(n)} ${currency}`;
  const cfgs = config.types.filter((c) => findType(def, c.typeKey));
  const cfgOf = new Map(cfgs.map((c) => [c.typeKey, c]));

  const { transfers, net } = computeTransfers(def, config, items);
  const moved = convertedMoves(transfers, convertedIds(def, raw, vat));
  const reserveKeys = new Set(config.reserveCategories ?? []);

  const lines: BudgetLine[] = items
    .filter((i) => !i.deletedAt && cfgOf.has(i.typeKey))
    .map((i): BudgetLine => {
      const cfg = cfgOf.get(i.typeKey)!;
      const type = findType(def, i.typeKey);
      const st = findState(findWorkflow(def, i.typeKey), i.state);
      const catField = fieldIn(type, cfg.categoryField);
      const cat = catField ? i.fields[catField.key] : undefined;
      const catKey = typeof cat === 'string' ? cat : null;
      // D-571 : prévu saisi, sinon quantité × prix unitaire ; les virements validés s'y ajoutent.
      const transferred = net.get(i.id);
      const { planned, initial: initialPlanned, fromQuantity } = plannedOf(cfg, i.fields, transferred);
      const linked = extra?.lines?.[i.id];
      const enteredCommitted = num(i.fields, cfg.committedField);
      const enteredActual = num(i.fields, cfg.actualField);
      // Audit US-036 : pièces liées comptées à la place de la saisie (une seule source par montant).
      const { committed, actual, counted } = countedAmounts(linked, cfg, { committed: enteredCommitted, actual: enteredActual });
      const turned = lineVat(def, vat, written?.get(i.id));
      const own = turned.vatRatio !== undefined;
      const roundings = lineRoundings({ planned, committed, actual }, own, moved.get(i.id) ?? 0, linked, counted);
      const credited = creditedPart(linked, committed);
      const outlook = lineOutlook({ type, cfg, fields: i.fields, planned, committed, actual, own, ...(credited > 0 ? { credited } : {}), ...(roundings ? { converted: roundings } : {}) });
      const converted = sumRoundings([roundings, { forecast: forecastRoundings(outlook.estimateSource, own, roundings, credited > 0) }]);
      return {
        id: i.id,
        ref: i.ref,
        title: i.title,
        typeKey: i.typeKey,
        typeLabel: type?.label ?? i.typeKey,
        state: i.state,
        stateLabel: st?.label ?? null,
        category: st?.category ?? null,
        budgetCategory: catKey,
        budgetCategoryLabel: catKey ? catField?.options?.find((o) => o.key === catKey)?.label ?? catKey : null,
        planned,
        committed,
        actual,
        ...(transferred !== undefined ? { initialPlanned, transferred } : {}),
        ...(fromQuantity ? { plannedFromQuantity: true } : {}),
        ...(cfg.plannedDateField ? { plannedDate: enteredPlannedDate(cfg, i.fields) } : {}),
        ...(catKey !== null && reserveKeys.has(catKey) ? { reserve: true } : {}),
        excluded: st?.category === 'cancelled',
        overruns: lineOverruns({ planned, committed, actual }, roundings),
        ...outlook,
        // Sous-étapes 4c-2 et 4c-3 : fin, prévu par année, payé et commandé par année ; pièces datées d'`extra` (pièces d'achat liées) rangées à leurs années.
        ...lineYearsOutlook({ type, cfg, fields: i.fields, planned, committed, actual, ...(linked?.sources ? { sources: linked.sources } : {}) }),
        ...(linked ? { linked: linkedAmounts(linked, cfg, enteredCommitted, enteredActual) } : {}),
        ...turned,
        ...(converted ? { converted } : {}),
        ...(credited > 0 ? { credited } : {}),
      };
    })
    .sort((a, b) => a.ref.localeCompare(b.ref, 'fr', { numeric: true }));

  const counted = lines.filter((l) => !l.excluded);
  const excluded = lines.length - counted.length;
  const totals = zero();
  for (const l of counted) add(totals, l);
  let converted = sumRoundings(counted.map((l) => l.converted));
  const slackOf = (m: 'committed' | 'actual') => totalsSlack(counted, 'planned', m);

  const has: Record<BudgetMeasure, boolean> = {
    planned: cfgs.some((c) => c.plannedField),
    committed: cfgs.some((c) => c.committedField),
    actual: cfgs.some((c) => c.actualField),
  };
  const labelsOf = (m: BudgetMeasure) =>
    [...new Set(cfgs.map((c) => fieldIn(findType(def, c.typeKey), c[FIELD_OF[m]] as string | undefined)?.label).filter((x): x is string => !!x))];
  const measures = (['planned', 'committed', 'actual'] as const).map((m) => ({
    key: m,
    label: labelsOf(m).join(' / ') || `Montant ${MEASURE_NAME[m]}`,
    available: has[m],
  }));
  const typeNames = cfgs.map((c) => findType(def, c.typeKey)!.pluralLabel).join(', ');

  /* Explications. */
  const explanations: BudgetSummary['explanations'] = [];
  for (const m of measures) {
    if (!m.available) continue;
    const configures = (l: BudgetLine) => !!cfgOf.get(l.typeKey)?.[FIELD_OF[m.key]];
    const empty = counted.filter((l) => configures(l) && l[m.key] === null).length;
    const notConfigured = counted.filter((l) => !configures(l)).length;
    const parts = [`Total « ${m.label} » sur ${plural(counted.length, 'ligne', 'lignes')} (${typeNames})`];
    if (empty) parts.push(`${plural(empty, 'ligne sans montant, comptée', 'lignes sans montant, comptées')} pour 0`);
    if (notConfigured) parts.push(`${plural(notConfigured, 'ligne dont le type n’a pas ce montant, comptée', 'lignes dont le type n’a pas ce montant, comptées')} pour 0`);
    if (excluded) parts.push(`${plural(excluded, 'ligne annulée, non comptée', 'lignes annulées, non comptées')}`);
    explanations.push({ key: m.key, label: `Total ${MEASURE_NAME[m.key]}`, value: totals[m.key], text: `${parts.join(' ; ')} = ${money(totals[m.key])}.` });
  }
  const exact = { committed: roundAmount(totals.planned - totals.committed), actual: roundAmount(totals.planned - totals.actual) };
  const variances = { committed: remainder(exact.committed, slackOf('committed')), actual: remainder(exact.actual, slackOf('actual')) };
  for (const m of ['committed', 'actual'] as const) {
    if (!has.planned || !has[m]) continue;
    const v = variances[m];
    explanations.push({
      key: `variance_${m}`,
      label: `Écart prévu − ${MEASURE_NAME[m]}`,
      value: v,
      text: `Total prévu − total ${MEASURE_NAME[m]} = ${money(totals.planned)} − ${money(totals[m])} = ${money(exact[m])}${v !== exact[m] ? ' (arrondi de la TVA, compté pour 0)' : v >= 0 ? ' (marge restante)' : exceedsPlanned(totals[m], totals.planned, slackOf(m)) ? ' (négatif : dépassement)' : ' (le prévu est négatif)'}.`,
    });
  }

  /* Enveloppe du projet. */
  let envelope: BudgetSummary['envelope'] = null;
  if (config.envelopeField) {
    const f = def.projectFields.find((x) => x.key === config.envelopeField);
    const value = trackedEnvelope(vat, num(projectFields, config.envelopeField));
    envelope = { label: f?.label ?? config.envelopeField, value };
    if (vat && value !== null && vat.entered !== vat.tracked && vat.rate !== 0) converted = { ...converted, envelope: 1 };
    explanations.push({
      key: 'envelope',
      label: envelope.label,
      value,
      text: value === null ? `Champ « ${envelope.label} » de la fiche projet non renseigné : pas de comparaison à l’enveloppe.` : `Valeur du champ « ${envelope.label} » de la fiche projet${vat && vat.entered !== vat.tracked ? `, écrite en ${VAT_BASIS_LABELS[vat.entered]} et convertie` : ''} : ${money(value)}.`,
    });
  }

  /* Alertes. */
  const alerts: BudgetAlert[] = [];
  if (has.planned) {
    for (const m of ['committed', 'actual'] as const) {
      if (!has[m]) continue;
      if (exceedsPlanned(totals[m], totals.planned, slackOf(m))) {
        alerts.push({ level: 'danger', itemId: null, message: `Dépassement : le total ${MEASURE_NAME[m]} (${money(totals[m])}) dépasse le total prévu (${money(totals.planned)}) de ${money(roundAmount(totals[m] - totals.planned))}.` });
      } else if (config.warningRatio !== undefined && totals.planned > 0 && totals[m] >= config.warningRatio * totals.planned) {
        alerts.push({
          level: 'warning',
          itemId: null,
          message: `Seuil d’alerte atteint : le total ${MEASURE_NAME[m]} (${money(totals[m])}) atteint ${Math.round((totals[m] / totals.planned) * 100)} % du prévu (seuil : ${Math.round(config.warningRatio * 100)} %).`,
        });
      }
    }
  }
  if (envelope?.value != null) {
    for (const m of ['planned', 'committed', 'actual'] as const) {
      if (has[m] && exceeds(totals[m], envelope.value, slackBetween(converted, m, 'envelope'))) {
        alerts.push({ level: 'danger', itemId: null, message: `Le total ${MEASURE_NAME[m]} (${money(totals[m])}) dépasse « ${envelope.label} » (${money(envelope.value)}).` });
      }
    }
  }
  for (const t of transfers?.rows ?? []) {
    if (t.status === 'invalid') alerts.push({ level: 'warning', itemId: t.id, message: invalidTransferText(t) });
  }
  for (const l of counted) {
    if (l.planned !== null && l.planned < 0) alerts.push({ level: 'danger', itemId: l.id, message: negativePlannedText(l, l.initialPlanned ?? null, money) });
    for (const m of l.overruns) {
      alerts.push({ level: 'danger', itemId: l.id, message: `${l.ref} « ${l.title} » : ${MEASURE_NAME[m]} ${money(l[m]!)} supérieur au prévu ${money(l.planned!)}.` });
    }
    if (l.planned === null && cfgOf.get(l.typeKey)?.plannedField && ((l.committed ?? 0) > 0 || (l.actual ?? 0) > 0)) {
      alerts.push({ level: 'warning', itemId: l.id, message: `${l.ref} « ${l.title} » : montant commandé ou payé sans montant prévu.` });
    }
    // Audit US-036 : factures liées d'un type sans date de paiement : le payé des pièces n'est pas connu, la saisie compte ; on le dit.
    const lcfg = cfgOf.get(l.typeKey);
    if (lcfg && countedAmounts(extra?.lines?.[l.id], lcfg, { committed: l.committed, actual: l.actual }).paidUnknown) {
      alerts.push({
        level: 'warning',
        itemId: l.id,
        message:
          l.actual === null
            ? `${l.ref} « ${l.title} » : payé non connu d’après les factures liées (type sans date de paiement), et aucun payé n’est saisi sur la ligne.`
            : `${l.ref} « ${l.title} » : payé non connu d’après les factures liées (type sans date de paiement) ; le payé saisi sur la ligne (${money(l.actual)}) est compté.`,
      });
    }
    // D-335 (réponse du propriétaire, 2026-12-15) : le réel des pièces compte ; tout écart avec la saisie est une alerte, à corriger ou à valider.
    const gapText = piecesGapText(l, money);
    if (gapText) alerts.push({ level: 'warning', itemId: l.id, kind: 'pieces_gap', message: `${l.ref} « ${l.title} » : ${gapText}` });
    // BAO-8, étape 4 et relance 1 (D-270, D-271) : payé au-delà du commandé non traité, toujours en alerte ; reconnue par `kind`, jamais par son texte.
    const paidKind = paidOverrunAlertKind(l.paidOverrun);
    if (l.paidOverrun && paidKind) alerts.push({ level: 'warning', itemId: l.id, kind: paidKind, message: paidOverrunMessage(l, l.paidOverrun, money) });
  }
  // D-1219, D-1456 : de l'argent payé qui manque au budget se voit ici, pas seulement en comparant avec les achats.
  const outside: BudgetAlert[] = [];
  const left = (kind: BudgetAlert['kind'], itemId: string | null, rows: readonly { itemId: string; amount: number }[], what: string) => {
    const sum = rows.reduce((n, x) => roundAmount(n + x.amount), 0);
    if (rows.length > 0) outside.push({ level: 'warning', itemId, kind, itemIds: [...new Set(rows.map((x) => x.itemId))], message: `${what} : ${money(sum)} ne comptent pas dans le payé.` });
  };
  for (const l of lines) {
    // Un montant saisi sur la ligne s'annule avec elle ; une facture payée, elle, a bien été payée.
    if (!l.excluded || !l.linked?.counted?.paid || cents(l.actual) === 0) continue;
    const paid = l.linked.sources.filter((x) => x.kind === 'invoice' && x.paidDate).map((x) => ({ itemId: x.itemId, amount: x.amount ?? 0 }));
    left('paid_line_cancelled', l.id, paid, `${l.ref} « ${l.title} » est annulée, mais ${plural(new Set(paid.map((x) => x.itemId)).size, 'facture liée est payée', 'factures liées sont payées')}`);
  }
  const loose = extra?.unattachedPaid ?? [];
  const cancelled = loose.filter((x) => x.cancelled);
  const apart = loose.filter((x) => !x.cancelled);
  left('unattached', null, apart, `${looseText(apart)} à aucune ligne du budget`);
  left('paid_cancelled', null, cancelled, plural(cancelled.length, 'facture annulée a déjà un paiement', 'factures annulées ont déjà des paiements'));
  // Un budget sans ligne ni enveloppe ne sert pas encore : la même phrase s'y lit, sans alerte.
  const used = lines.length > 0 || (envelope?.value ?? null) !== null;
  if (used) alerts.push(...outside);
  const open = extra?.unattachedOpen ?? [];
  const remarks: BudgetRemark[] = used ? (open.length > 0 ? [{ message: openText(open, money), itemIds: open.map((x) => x.itemId) }] : []) : outside.map((a) => ({ message: a.message, itemIds: a.itemIds! }));

  /* Réserve pour imprévus (D-571). */
  const reserveLines = counted.filter((l) => l.reserve);
  const reserve = reserveLines.length
    ? {
        planned: reserveLines.reduce((n, l) => n + cents(l.planned), 0) / 100,
        remaining: reserveLines.reduce((n, l) => n + Math.max(0, cents(l.planned) - Math.max(cents(l.committed) - cents(l.credited), cents(l.actual))), 0) / 100,
      }
    : null;

  /* Ventilations. */
  const byCategoryMap = new Map<string, BudgetGroup>();
  for (const c of cfgs) {
    for (const o of fieldIn(findType(def, c.typeKey), c.categoryField)?.options ?? []) {
      if (!byCategoryMap.has(o.key)) byCategoryMap.set(o.key, { key: o.key, label: o.label, count: 0, totals: zero(), overrun: false });
    }
  }
  const NONE = '__none__';
  for (const l of counted) {
    const key = l.budgetCategory ?? NONE;
    if (!byCategoryMap.has(key)) byCategoryMap.set(key, { key, label: key === NONE ? 'Sans catégorie' : l.budgetCategoryLabel ?? key, count: 0, totals: zero(), overrun: false });
    const g = byCategoryMap.get(key)!;
    g.count++;
    add(g.totals, l);
  }
  const byCategory = [...byCategoryMap.values()].filter((g) => g.count > 0).map((g) => ({ ...g, overrun: overrun(g.totals, has, counted.filter((l) => (l.budgetCategory ?? NONE) === g.key)) }));
  if (cfgs.some((c) => c.categoryField)) {
    explanations.push({
      key: 'by_category',
      label: 'Ventilation par catégorie',
      value: null,
      text: `Sommes par option du champ de catégorie, sur les mêmes lignes non annulées ; la somme des catégories égale les totaux.`,
    });
  }

  const byStateMap = new Map<string, BudgetGroup>();
  const multiType = cfgs.length > 1;
  for (const c of cfgs) {
    const type = findType(def, c.typeKey)!;
    for (const s of findWorkflow(def, c.typeKey)?.states ?? []) {
      const key = `${c.typeKey}:${s.key}`;
      const label = `${multiType ? `${type.label} — ` : ''}${s.label}${s.category === 'cancelled' ? ' (exclu des totaux)' : ''}`;
      byStateMap.set(key, { key, label, count: 0, totals: zero(), overrun: false });
    }
  }
  for (const l of lines) {
    const key = `${l.typeKey}:${l.state ?? ''}`;
    if (!byStateMap.has(key)) byStateMap.set(key, { key, label: l.stateLabel ?? 'Sans état', count: 0, totals: zero(), overrun: false });
    const g = byStateMap.get(key)!;
    g.count++;
    add(g.totals, l);
  }
  const byState = [...byStateMap.values()].filter((g) => g.count > 0).map((g) => ({ ...g, overrun: overrun(g.totals, has, lines.filter((l) => `${l.typeKey}:${l.state ?? ''}` === g.key)) }));
  explanations.push({
    key: 'by_state',
    label: 'Ventilation par statut',
    value: null,
    text: 'Sommes par statut du type (cycle d’achat configuré dans la méthode), dans l’ordre des statuts ; les statuts « annulé » sont affichés pour information et exclus des totaux.',
  });

  return {
    configured: true,
    issues: [],
    currency,
    measures,
    totals,
    variances,
    envelope,
    ...(converted ? { converted } : {}),
    lines,
    byCategory,
    byState,
    alerts,
    ...(remarks.length > 0 ? { remarks } : {}),
    explanations,
    types: cfgs.map((c) => ({ typeKey: c.typeKey, label: findType(def, c.typeKey)!.label })),
    ...(transfers ? { transfers } : {}),
    ...(reserve ? { reserve } : {}),
    outlook: computeBudgetOutlook({ def, cfgs, lines, totals, hasPlanned: has.planned, envelope, ...(converted ? { converted } : {}), currency, addAmounts: add }),
  };
}

/* ------------------------------------------------ Coût prévu dans les références (EC-55, UC-19) */

// Types du contrat (`BaselineComparison`, déplacés tels quels par R, LIV-20260930-1845-R) ; réexportés ici.
export type { BaselineBudgetChange, BaselineBudgetComparison, BaselineBudgetSnapshot } from '../contracts/entities';

/** Budget à capturer : `null` quand la méthode du projet ne configure pas de budget (rien n'est inventé). */
export function snapshotBudget(summary: BudgetSummary): BaselineBudgetSnapshot | null {
  if (!summary.configured) return null;
  const has = (k: BudgetMeasure) => summary.measures.find((m) => m.key === k)?.available ?? false;
  return {
    currency: summary.currency,
    planned: has('planned') ? summary.totals.planned : null,
    committed: has('committed') ? summary.totals.committed : null,
    actual: has('actual') ? summary.totals.actual : null,
    envelope: summary.envelope ? { label: summary.envelope.label, value: summary.envelope.value } : null,
  };
}

/** Lecture tolérante d'un budget capturé (instantané JSON) : forme inattendue → `null`, jamais un montant supposé. */
export function readBudgetSnapshot(value: unknown): BaselineBudgetSnapshot | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  const amount = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
  if (typeof v.currency !== 'string') return null;
  const env = v.envelope as Record<string, unknown> | null | undefined;
  return {
    currency: v.currency,
    planned: amount(v.planned),
    committed: amount(v.committed),
    actual: amount(v.actual),
    envelope: env && typeof env === 'object' && typeof env.label === 'string' ? { label: env.label, value: amount(env.value) } : null,
  };
}

/** Écarts de budget entre une référence et l'état actuel (mesures présentes d'un côté au moins). */
export function compareBudgetSnapshots(baseline: BaselineBudgetSnapshot | null, current: BaselineBudgetSnapshot | null): BaselineBudgetComparison {
  const currencyChanged = !!baseline && !!current && baseline.currency !== current.currency;
  const changes: BaselineBudgetChange[] = [];
  const push = (measure: BaselineBudgetChange['measure'], label: string, b: number | null, c: number | null) => {
    if (b === c) return;
    changes.push({ measure, label, baseline: b, current: c, ...(b !== null && c !== null && !currencyChanged ? { delta: roundAmount(c - b) } : {}) });
  };
  for (const m of ['planned', 'committed', 'actual'] as const) {
    push(m, `Total ${MEASURE_NAME[m]}`, baseline?.[m] ?? null, current?.[m] ?? null);
  }
  push('envelope', current?.envelope?.label ?? baseline?.envelope?.label ?? 'Enveloppe', baseline?.envelope?.value ?? null, current?.envelope?.value ?? null);
  return { baseline, current, currencyChanged, changes };
}
