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
import { invoiceAmounts, num } from './amounts';

/** Événement de l'historique : l'accord redonné pour un nouveau montant. */
export const AMOUNT_AGREED = 'amount_agreed';

export interface AgreementEvent {
  at: string;
  action: string;
  actor: string;
  changes: readonly Change[];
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
export const agreedOn = (cfg: ProcurementPieceTypeConfig, fields: FieldValues): number | null => (cfg.kind === 'invoice' ? invoiceAmounts(cfg, fields).net : num(fields, cfg.amountField));

/** Champs dont le changement fait changer ce montant. */
export const agreedFields = (cfg: ProcurementPieceTypeConfig): string[] => [cfg.amountField, ...(cfg.kind === 'invoice' ? [cfg.depositField, cfg.penaltyField] : [])].filter((k): k is string => k !== undefined);

/** Un accord est donné et vaut encore : faut-il lire l'historique de cet élément ? */
export function agreementHolds(def: MethodDefinition, signing: Signing, item: Pick<Item, 'typeKey' | 'state' | 'fields'>, kind: ProcurementPieceTypeConfig['kind']): boolean {
  const { from } = signing.transition;
  const category = findState(findWorkflow(def, item.typeKey), item.state)?.category;
  if (!item.fields[signing.person] || category === 'cancelled' || (kind === 'order' && category === 'done')) return false;
  return !(Array.isArray(from) && item.state !== null && from.includes(item.state));
}

const FIELD = 'fields.';

/** `events` : du plus ancien au plus récent. Rend ce qui a changé depuis l'accord, `null` si le montant est celui de l'accord. */
export function agreementChange(cfg: ProcurementPieceTypeConfig, signing: Signing, item: Pick<Item, 'fields'>, events: readonly AgreementEvent[]): ProcurementAgreementChange | null {
  const signs = (e: AgreementEvent) =>
    e.action === AMOUNT_AGREED || (e.action === 'transitioned' && e.changes.some((c) => c.field === 'state' && c.after === signing.transition.to && (signing.transition.from === '*' || signing.transition.from.includes(String(c.before)))));
  const last = events.findLastIndex(signs);
  if (last < 0) return null;
  // Du plus récent au plus ancien : chaque changement rend la valeur d'avant lui.
  const then: FieldValues = { ...item.fields };
  const keys = new Set(agreedFields(cfg));
  let changedBy: string | null = null;
  for (const e of events.slice(last + 1).reverse()) {
    for (const c of e.changes) {
      if (!c.field.startsWith(FIELD) || !keys.has(c.field.slice(FIELD.length))) continue;
      then[c.field.slice(FIELD.length)] = (c.before ?? null) as FieldValues[string];
      changedBy ??= e.actor;
    }
  }
  const [before, now] = [agreedOn(cfg, then), agreedOn(cfg, item.fields)];
  return before === now ? null : { agreed: before, now, at: events[last]!.at, by: events[last]!.actor, changedBy };
}
