/**
 * Comparer les offres reçues (D-797, D-798) : une matrice de décision (`core/analyses`) dont chaque option est un devis du projet. Le lien est
 * l'identifiant de l'option, égal à celui du devis : la forme d'une matrice ne change pas, une version plus ancienne la lit. Le score aide à
 * comparer ; retenir une offre est toujours le geste d'une personne, avec son motif.
 */
import { MATRIX_OPTIONS_MAX, MATRIX_SCORE_BOUNDS, type DecisionMatrixCriterion, type DecisionMatrixData, type MatrixDirection } from '../analyses/model';
import type { AnalysisRecord } from '../contracts/api/analyses';
import type { ProcurementConfig, ProcurementPieceRow, ProcurementPieceTypeConfig } from '../contracts/api/procurement';
import type { FieldValues, Item } from '../contracts/entities';
import { PosError } from '../contracts/errors';
import type { FieldDef, MethodDefinition, StateCategory } from '../contracts/method';
import { findState, findType, findWorkflow } from '../domain/method-model';
import { uniqueFieldKey } from '../studio/editing';
import { ITEM_VAT } from '../vat';
import { asksMore, values, type GestureCall } from './gestures';

/** Critère « Prix » posé à la création : ses notes peuvent se tirer des montants. Son nom peut changer, pas cet identifiant. */
export const PRICE_CRITERION_ID = 'prix';
export const OFFERS_MIN = 2;
export const OFFERS_MAX = MATRIX_OPTIONS_MAX;

export type OfferRecord = AnalysisRecord & { data: DecisionMatrixData };

/** Matrices non archivées dont au moins une option est un devis du projet, la plus récente d'abord. */
export function offerComparisons(records: readonly AnalysisRecord[], quoteIds: ReadonlySet<string>): OfferRecord[] {
  return records
    .filter((r): r is OfferRecord => r.kind === 'decision_matrix' && !r.archived && (r.data as DecisionMatrixData).options.some((o) => quoteIds.has(o.id)))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Nom d'une offre dans la matrice : sa référence le rend unique. */
export const offerLabel = (q: Pick<ProcurementPieceRow, 'ref' | 'title' | 'supplier'>): string => `${q.ref} ${q.supplier?.label ?? q.title}`.slice(0, 500);

/**
 * Notes de prix, sur l'échelle de la matrice : l'offre la moins chère a la meilleure note, une offre deux fois plus chère en a la moitié. Une
 * offre sans montant n'a pas de note. Un critère « plus haut = moins bien » reçoit la note inverse.
 */
export function priceNotes(amounts: readonly { id: string; amount: number | null }[], direction: MatrixDirection): Map<string, number> {
  const known = amounts.filter((a): a is { id: string; amount: number } => a.amount !== null && a.amount >= 0);
  const { min, max } = MATRIX_SCORE_BOUNDS;
  const lowest = Math.min(...known.map((a) => a.amount));
  return new Map(
    known.map(({ id, amount }) => {
      const note = amount === lowest ? max : Math.max(min, Math.round((max * lowest) / amount));
      return [id, direction === 'higher_better' ? note : max + min - note];
    }),
  );
}
export const PRICE_NOTES_RULE = `La moins chère a ${MATRIX_SCORE_BOUNDS.max}. Les autres ont ${MATRIX_SCORE_BOUNDS.max} × prix le plus bas ÷ leur prix, arrondi, avec ${MATRIX_SCORE_BOUNDS.min} au moins.`;

/** Le critère « Prix » noté d'après les montants ; les autres notes ne changent pas. */
export function withPriceNotes(data: DecisionMatrixData, amounts: readonly { id: string; amount: number | null }[]): DecisionMatrixData {
  const price = data.criteria.find((c) => c.id === PRICE_CRITERION_ID);
  if (!price) return data;
  const notes = priceNotes(amounts.filter((a) => data.options.some((o) => o.id === a.id)), price.direction);
  return { ...data, options: data.options.map((o) => (notes.has(o.id) ? { ...o, scores: { ...o.scores, [price.id]: notes.get(o.id)! } } : o)) };
}

/** Comparaison nouvelle : « Prix », déjà noté, puis les critères écrits par la personne ; poids égaux, à régler ensuite. */
export function newComparison(quotes: readonly ProcurementPieceRow[], criteria: readonly string[]): DecisionMatrixData {
  const seen = new Set(['prix']);
  const more = criteria.map((c) => c.trim()).filter((c) => c !== '' && !seen.has(c.toLocaleLowerCase('fr')) && seen.add(c.toLocaleLowerCase('fr')));
  const all: DecisionMatrixCriterion[] = [{ id: PRICE_CRITERION_ID, label: 'Prix', weight: 1, direction: 'higher_better' }, ...more.map((label, i): DecisionMatrixCriterion => ({ id: `c${i + 1}`, label, weight: 1, direction: 'higher_better' }))];
  return withPriceNotes({ criteria: all, options: quotes.map((q) => ({ id: q.id, label: offerLabel(q), scores: {} })) }, quotes);
}

/** Type de commande qui peut suivre un devis de ce type. */
export function orderTypeFor(def: MethodDefinition, config: ProcurementConfig, quoteType: string): ProcurementPieceTypeConfig | null {
  return (config.pieces ?? []).find((p) => p.kind === 'order' && p.quoteField && findType(def, p.typeKey)?.fields.find((f) => f.key === p.quoteField)?.refType === quoteType) ?? null;
}

/** Commande préparée d'après un devis : même fournisseur, même marché, même montant. Un champ d'une autre nature reste vide. */
export function orderFromQuote(def: MethodDefinition, config: ProcurementConfig, quote: Pick<Item, 'id' | 'typeKey' | 'title' | 'fields'>): { typeKey: string; title: string; fields: FieldValues } | null {
  const from = (config.pieces ?? []).find((p) => p.typeKey === quote.typeKey && p.kind === 'quote');
  const to = from && orderTypeFor(def, config, quote.typeKey);
  if (!from || !to) return null;
  const field = (typeKey: string, key: string | undefined) => findType(def, typeKey)?.fields.find((f) => f.key === key);
  const same = (a: string | undefined, b: string | undefined): [string | undefined, FieldValues[string] | undefined] => {
    const [x, y] = [field(quote.typeKey, a), field(to.typeKey, b)];
    return x && y && !y.formula && x.type === y.type && x.refType === y.refType ? [y.key, quote.fields[x.key]] : [undefined, undefined];
  };
  // Le montant repris garde sa saisie HT ou TTC et sa TVA (D-1152).
  const amount = same(from.amountField, to.amountField);
  const tax = amount[0] === undefined ? [] : Object.values(ITEM_VAT).map((k): [string, FieldValues[string] | undefined] => [k, quote.fields[k]]);
  return { typeKey: to.typeKey, title: quote.title, fields: values([[to.quoteField, quote.id], same(from.supplierField, to.supplierField), same(from.contractField, to.contractField), amount, ...tax]) };
}

export interface RetainInput {
  winner: Item;
  /** Offres à écarter ; vide : elles restent ouvertes. */
  losers: readonly Item[];
  reason: string;
  order: boolean;
}
export interface Retained {
  order: Item | null;
  /** Offres que la méthode n'a pas laissé écarter d'ici. */
  left: string[];
}

/** Offre retenue : son motif, les autres écartées, et la commande préparée. L'appelant passe l'appel d'un lot. */
export async function retainOffer(call: GestureCall, def: MethodDefinition, config: ProcurementConfig, input: RetainInput): Promise<Retained> {
  const reason = input.reason.trim();
  if (reason === '') throw new PosError('VALIDATION', 'Écrivez pourquoi cette offre est retenue.');
  const reasonField = (typeKey: string) => (config.pieces ?? []).find((p) => p.typeKey === typeKey)?.choiceReasonField;
  /** Rend vrai si le motif est écrit quelque part : dans son champ, ou avec le changement de statut. */
  const close = async (item: Item, category: StateCategory, text: string): Promise<{ moved: boolean; noted: boolean }> => {
    const key = reasonField(item.typeKey);
    const saved = key ? await call('items.update', { id: item.id, rev: item.rev, fields: { [key]: text } }) : item;
    const workflow = findWorkflow(def, item.typeKey);
    if (workflow && findState(workflow, saved.state)?.category === category) return { moved: true, noted: !!key };
    const to = workflow && (await call('items.availableTransitions', { id: item.id })).find((o) => o.allowed && !asksMore(o, saved.fields) && findState(workflow, o.to)?.category === category);
    if (!to) return { moved: false, noted: !!key };
    await call('items.transition', { id: item.id, rev: saved.rev, to: to.to, comment: text.slice(0, 2000) });
    return { moved: true, noted: true };
  };
  const won = await close(input.winner, 'done', reason);
  if (!won.moved) throw new PosError('VALIDATION', `Le statut de ${input.winner.ref} ne permet pas de retenir cette offre d’ici. Changez-le depuis sa fiche.`);
  if (!won.noted) throw new PosError('VALIDATION', 'La méthode n’a pas de champ pour le motif du choix. Ajoutez-le dans le Studio, réglage « Marchés et achats ».');
  const left: string[] = [];
  for (const item of input.losers) if (!(await close(item, 'cancelled', `Offre non retenue. ${reason}`)).moved) left.push(item.ref);
  const draft = input.order ? orderFromQuote(def, config, input.winner) : null;
  const order = draft ? await call('items.create', { projectId: input.winner.projectId, ...draft }) : null;
  return { order, left };
}

/* ------------------------------------------------------------------ Exemple du Studio */

export const CHOICE_REASON_FIELD: FieldDef = { key: 'motif_choix', label: 'Motif du choix', type: 'longtext', description: 'Pourquoi cette offre est retenue ou écartée.' };

export const hasChoiceReason = (c: ProcurementConfig | null | undefined): boolean => (c?.pieces ?? []).every((p) => p.kind !== 'quote' || p.choiceReasonField);

/** Champ « Motif du choix » ajouté aux devis d'une méthode qui n'en a pas (D-798). */
export function withRecommendedChoiceReason(def: MethodDefinition): MethodDefinition {
  const known = def.modules?.procurement as ProcurementConfig | undefined;
  if (!known?.pieces || hasChoiceReason(known)) return def;
  const out = structuredClone(def);
  const block = out.modules!.procurement as ProcurementConfig;
  for (const p of block.pieces ?? []) {
    const type = out.objectTypes.find((t) => t.key === p.typeKey);
    if (!type || p.kind !== 'quote' || p.choiceReasonField) continue;
    const own = type.fields.find((f) => f.key === CHOICE_REASON_FIELD.key);
    const key = !own || own.type === 'longtext' ? CHOICE_REASON_FIELD.key : uniqueFieldKey(CHOICE_REASON_FIELD.label, type.fields);
    if (!type.fields.some((f) => f.key === key)) type.fields.push({ ...CHOICE_REASON_FIELD, key });
    p.choiceReasonField = key;
  }
  return out;
}
