/**
 * Même facture écrite deux fois (D-1461) : même numéro, même fournisseur. La personne est prévenue avant de payer, rien n'est refusé. Quand elle dit
 * que ce n'est pas un doublon, son choix se garde sur la facture avec le numéro vu : il ne vaut plus si ce numéro change.
 */
import type { FieldValues } from '../contracts/entities';
import type { FieldDef, MethodDefinition } from '../contracts/method';
import { findType } from '../domain/method-model';
import { searchFold } from '../domain/search-text';
import { supplierKey } from '../suppliers';

export const SAME_NUMBER_FIELD = 'outil_numero_accepte';
const DEF: FieldDef = { key: SAME_NUMBER_FIELD, label: 'Numéro déjà utilisé, vérifié', type: 'text' };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Bloc lu tel qu'écrit ; ne lève jamais. */
export function sameNumberToolFields(def: MethodDefinition | undefined, typeKey: string): FieldDef[] {
  const block = isRecord(def?.modules) ? def.modules.procurement : undefined;
  const pieces = isRecord(block) && Array.isArray(block.pieces) ? block.pieces : [];
  if (!def || !pieces.some((p) => isRecord(p) && p.kind === 'invoice' && p.typeKey === typeKey)) return [];
  return (findType(def, typeKey)?.fields ?? []).some((f) => f.key === SAME_NUMBER_FIELD) ? [] : [{ ...DEF }];
}

export const sameNumberToolFieldDef = (key: string): FieldDef | undefined => (key === SAME_NUMBER_FIELD ? { ...DEF } : undefined);

/**
 * Champ du numéro de facture : la configuration des achats n'en désigne pas. Celui de l'exemple et des méthodes fournies, sinon un champ de texte de
 * ce nom.
 */
export function invoiceNumberField(def: MethodDefinition, typeKey: string): string | undefined {
  const texts = (findType(def, typeKey)?.fields ?? []).filter((f) => f.type === 'text' && !f.formula);
  return (texts.find((f) => f.key === 'numero_facture') ?? texts.find((f) => /^(numero|n°) de (la )?facture$/.test(searchFold(f.label).trim())))?.key;
}

/** « Facture F-118 » : le titre d'une facture lue porte son numéro, même quand la méthode n'a pas de champ pour lui. */
const TITLED = /^facture(?: d['’]acompte| rectificative)? (\S*\d\S*)$/i;

/** Numéro de la facture : son champ, sinon son titre ; vide s'il n'est pas écrit. */
export function invoiceNumber(def: MethodDefinition, invoice: { typeKey: string; title: string; fields: FieldValues }): string {
  const key = invoiceNumberField(def, invoice.typeKey);
  const own = key ? invoice.fields[key] : undefined;
  return typeof own === 'string' && own.trim() !== '' ? own.trim() : (TITLED.exec(invoice.title.trim())?.[1] ?? '');
}

/** Numéro tel qu'il se compare : « N° F-77 » et « f77 » sont le même, « 2026-1-12 » et « 2026-11-2 » non. Sans chiffre (« ? », « à venir »), ce n'est pas un numéro. */
export function numberKey(v: unknown): string {
  if (typeof v !== 'string' || !/\d/.test(v)) return '';
  return searchFold(v).trim().replace(/^(?:n\s*[°ºo]\s*[.:]?|numero|facture)(?=[\s\d:.-]|$)/, '').replace(/(?<=\d)[^\p{L}\p{N}]+(?=\d)/gu, '-').replace(/[^\p{L}\p{N}-]|(?<!\d)-|-(?!\d)/gu, '');
}

/** Ce qui s'écrit quand la personne dit que cette facture n'est pas un doublon ; rien sans numéro. */
export function acceptedNumber(def: MethodDefinition, invoice: { typeKey: string; title: string; fields: FieldValues }): FieldValues {
  const number = invoiceNumber(def, invoice);
  return number === '' ? {} : { [SAME_NUMBER_FIELD]: number };
}

export interface NumberedInvoice {
  id: string;
  typeKey: string;
  title: string;
  fields: FieldValues;
  supplier: string | null;
}

/** Pour chaque facture, celles qui portent le même numéro chez le même fournisseur. Un fournisseur non écrit d'un côté ne lève pas le doute. */
export function sameNumbers(def: MethodDefinition, invoices: readonly NumberedInvoice[]): Map<string, string[]> {
  const byNumber = new Map<string, { id: string; supplier: string | null; accepted: boolean }[]>();
  for (const i of invoices) {
    const number = numberKey(invoiceNumber(def, i));
    if (number === '') continue;
    const row = { id: i.id, supplier: i.supplier === null ? null : supplierKey(i.supplier), accepted: numberKey(i.fields[SAME_NUMBER_FIELD]) === number };
    const group = byNumber.get(number);
    if (group) group.push(row);
    else byNumber.set(number, [row]);
  }
  const out = new Map<string, string[]>();
  for (const group of byNumber.values()) {
    if (group.length < 2) continue;
    for (const a of group) {
      const same = group.filter((b) => b !== a && !a.accepted && !b.accepted && (a.supplier === null || b.supplier === null || a.supplier === b.supplier));
      if (same.length > 0) out.set(a.id, same.map((b) => b.id));
    }
  }
  return out;
}
