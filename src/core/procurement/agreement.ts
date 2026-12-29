/**
 * Accord sur un montant (D-817) : une commande accordée ou une facture « bon à payer » dont le montant a changé depuis redemande l'accord.
 * Fonctions pures : le montant accordé n'est pas un champ, il se lit dans l'historique que la partie locale donne.
 *
 * - Passage qui donne l'accord : pour une facture, celui qui mène à un statut « bon à payer » ; pour une commande, celui qui part d'un statut
 *   « pas encore passée ». Dans les deux cas, il écrit la personne qui le fait.
 * - L'accord vaut tant que cette personne reste écrite, et que l'élément n'est pas revenu à un statut d'où l'accord se demande.
 * - Sans trace de l'accord dans l'historique (élément repris d'ailleurs), rien n'est signalé.
 */
import type { ProcurementAgreementChange, ProcurementPieceTypeConfig } from '../contracts/api/procurement';
import type { Change, FieldValues, Item } from '../contracts/entities';
import type { MethodDefinition, TransitionDef } from '../contracts/method';
import { findState, findWorkflow } from '../domain/method-model';
import { withoutUndoneMoves } from '../domain/undone-moves';
import { convertedFields, ITEM_VAT, itemVat, piecePlan, type Vat } from '../vat';
import { invoiceAmounts, num } from './amounts';

/** Événement de l'historique : l'accord redonné pour un nouveau montant. */
export const AMOUNT_AGREED = 'amount_agreed';

export interface AgreementEvent {
  at: string;
  action: string;
  actor: string;
  changes: readonly Change[];
  data?: unknown;
}

export interface Signing {
  transition: TransitionDef;
  /** Champ de la personne qui donne l'accord. */
  person: string;
  /** Champ de la date de l'accord, s'il y en a un. */
  date: string | null;
}

export function signingOf(def: MethodDefinition, cfg: ProcurementPieceTypeConfig): Signing | null {
  const pending = cfg.pendingStates ?? [];
  const gives = (t: TransitionDef): boolean =>
    cfg.kind === 'invoice' ? (cfg.approvedStates ?? []).includes(t.to) : cfg.kind === 'order' && Array.isArray(t.from) && t.from.length > 0 && t.from.every((s) => pending.includes(s));
  const found = (findWorkflow(def, cfg.typeKey)?.transitions ?? []).filter((t) => gives(t) && t.set?.some((x) => x.to === 'me'));
  // Une commande accordée attend encore d'être passée : ce passage est l'accord, celui d'après n'est que le départ de la commande.
  const transition = found.find((t) => pending.includes(t.to)) ?? found[0];
  if (!transition) return null;
  return { transition, person: transition.set!.find((x) => x.to === 'me')!.field, date: transition.set!.find((x) => x.to === 'today')?.field ?? null };
}

/** Montant sur lequel porte l'accord : celui de la commande, ou ce qui est à payer d'une facture, retenue comprise. */
export function agreedOn(cfg: ProcurementPieceTypeConfig, written: FieldValues, vat: Vat | null = null): number | null {
  // TVA gérée (D-1153) : l'accord porte sur le TTC, ce que le fournisseur recevra.
  const fields = vat ? convertedFields(piecePlan(cfg), written, itemVat(vat, written, cfg.amountField), 'ttc') : written;
  return cfg.kind === 'invoice' ? invoiceAmounts(cfg, fields).net : num(fields, cfg.amountField);
}

/** Champs dont le changement fait changer ce montant. */
export const agreedFields = (cfg: ProcurementPieceTypeConfig): string[] => [cfg.amountField, ...(cfg.kind === 'invoice' ? [cfg.depositField, cfg.penaltyField] : [])].filter((k): k is string => k !== undefined);

/** La saisie HT ou TTC, le taux et la TVA exacte font changer ce qui sera payé : ils redemandent l'accord comme un montant. */
const VAT_FIELDS: readonly string[] = Object.values(ITEM_VAT);

/** Un accord est donné et vaut encore : faut-il lire l'historique de cet élément ? */
export function agreementHolds(def: MethodDefinition, signing: Signing, item: Pick<Item, 'typeKey' | 'state' | 'fields'>, kind: ProcurementPieceTypeConfig['kind']): boolean {
  const { from } = signing.transition;
  const category = findState(findWorkflow(def, item.typeKey), item.state)?.category;
  if (!item.fields[signing.person] || category === 'cancelled' || (kind === 'order' && category === 'done')) return false;
  return !(Array.isArray(from) && item.state !== null && from.includes(item.state));
}

const FIELD = 'fields.';

/** Ce que l'événement garde des champs du montant, tels que la personne qui signe les voit (`data` d'un passage ou de l'accord redonné). */
export const AGREED_SEEN = 'agreedSeen';
export const amountsSeen = (cfg: ProcurementPieceTypeConfig, fields: FieldValues, vat: Vat | null = null): FieldValues =>
  Object.fromEntries([...agreedFields(cfg), ...(vat ? VAT_FIELDS : [])].map((k) => [k, fields[k] ?? null]));

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * `events` : du plus ancien au plus récent. Rend ce qui a changé depuis l'accord, `null` si le montant est celui de l'accord.
 *
 * Le montant accordé est celui que la personne voyait : dans une équipe, un montant changé ailleurs un peu avant, mais pas encore reçu, n'est
 * pas accordé. Un accord plus ancien que cette trace se relit en remontant les changements écrits après lui.
 */
export function agreementChange(cfg: ProcurementPieceTypeConfig, signing: Signing, item: Pick<Item, 'fields'>, all: readonly AgreementEvent[], vat: Vat | null = null): ProcurementAgreementChange | null {
  // Un passage annulé n'a pas eu lieu : défaire une contestation ne redonne pas un accord.
  const events = withoutUndoneMoves(all.map((e, seq) => ({ ...e, seq, entityId: '' })));
  const signs = (e: AgreementEvent) =>
    e.action === AMOUNT_AGREED || (e.action === 'transitioned' && e.changes.some((c) => c.field === 'state' && c.after === signing.transition.to && (signing.transition.from === '*' || signing.transition.from.includes(String(c.before)))));
  const last = events.findLastIndex(signs);
  if (last < 0) return null;
  const signed = events[last]!;
  const amounts = agreedFields(cfg);
  const keys = vat ? [...amounts, ...VAT_FIELDS] : amounts;
  const changesOf = (e: AgreementEvent) => e.changes.filter((c) => keys.some((k) => c.field === FIELD + k));
  const then: FieldValues = { ...item.fields };
  // Du plus récent au plus ancien : chaque changement rend la valeur d'avant lui.
  for (const e of events.slice(last + 1).reverse()) for (const c of changesOf(e)) then[c.field.slice(FIELD.length)] = (c.before ?? null) as FieldValues[string];
  const seen = isRecord(signed.data) ? signed.data[AGREED_SEEN] : undefined;
  if (isRecord(seen) && amounts.every((k) => k in seen)) {
    // La trace est prise avant le passage : ce qu'il écrit lui-même compte aussi.
    Object.assign(then, Object.fromEntries(keys.filter((k) => k in seen).map((k) => [k, seen[k]])), Object.fromEntries(changesOf(signed).map((c) => [c.field.slice(FIELD.length), c.after ?? null])));
  }
  const [before, now] = [agreedOn(cfg, then, vat), agreedOn(cfg, item.fields, vat)];
  if (before === now) return null;
  // Qui a changé chaque champ : ceux d'après l'accord ; à défaut, le dernier à l'avoir écrit, dont le changement n'était pas encore arrivé.
  const authors = keys
    .filter((k) => (then[k] ?? null) !== (item.fields[k] ?? null))
    .flatMap((k) => {
      const wrote = events.map((e, at) => ({ e, at })).filter(({ e, at }) => at !== last && e.changes.some((c) => c.field === FIELD + k));
      const after = wrote.filter(({ at }) => at > last);
      return after.length > 0 ? after : wrote.slice(-1);
    })
    .sort((a, b) => b.at - a.at)
    .map(({ e }) => e.actor);
  return { agreed: before, now, at: signed.at, by: signed.actor, changedBy: authors[0] ?? null, changers: [...new Set(authors)] };
}
