/**
 * Fournisseurs communs à tous les projets (D-786) : règles partagées par la partie locale et les écrans. Noyau pur.
 *
 * Un projet garde ses propres éléments « Fournisseur ». La fiche commune se retrouve **par le nom** : le sien, ou une autre écriture qu'elle garde.
 * Aucun identifiant n'est posé dans le projet : il se lit donc entier chez quelqu'un qui n'a pas l'annuaire.
 */
import type { SupplierCard } from '../contracts/api/suppliers';
import { searchFold } from '../domain/search-text';

export const SUPPLIER_NAME_MAX = 200;
export const SUPPLIER_CONTACT_MAX = 200;
export const SUPPLIER_PHONE_MAX = 60;
export const SUPPLIER_EMAIL_MAX = 254;
export const SUPPLIER_ADDRESS_MAX = 500;
export const SUPPLIER_NOTES_MAX = 2000;
export const SUPPLIER_OTHER_NAMES_MAX = 30;

/** Champs simples d'une fiche, dans l'ordre de l'écran. */
export const SUPPLIER_DETAILS = ['contact', 'phone', 'email', 'address', 'notes'] as const;
export const SUPPLIER_DETAIL_LABELS: Readonly<Record<(typeof SUPPLIER_DETAILS)[number], string>> = { contact: 'Contact', phone: 'Téléphone', email: 'Courriel', address: 'Adresse', notes: 'Notes' };

/** Ce qui dit qu'un nom désigne le même fournisseur : ni casse, ni accents, ni blancs en trop, ni signes cachés. Rien d'autre n'est deviné. */
export const supplierKey = (name: string): string => searchFold(name.replace(/\p{Cf}/gu, '')).trim();

/** Un nom sur une ligne, blancs réunis. */
export const supplierName = (name: string): string => name.replace(/\s+/g, ' ').trim();

/** Un nom qui se lit : ni vide, ni trop long, ni fait de signes cachés. Même règle pour ce qui est saisi et ce qu'un collègue envoie. */
export const isSupplierName = (name: string): boolean => name.length <= SUPPLIER_NAME_MAX && !/\p{Cc}/u.test(name) && supplierKey(name) !== '';

/** Une adresse plausible ; l'écrire de travers est l'erreur courante, pas l'inventer. */
export const isSupplierEmail = (value: string): boolean => value === '' || /^[^\s@]+@[^\s@]+$/.test(value);

/** Autres écritures gardées : lisibles, sans doublon, sans le nom de la fiche. */
export function cleanOtherNames(name: string, others: readonly string[]): string[] {
  const seen = new Set([supplierKey(name)]);
  const out: string[] = [];
  for (const raw of others) {
    const other = supplierName(raw);
    const key = supplierKey(other);
    if (key === '' || seen.has(key)) continue;
    seen.add(key);
    out.push(other);
  }
  return out;
}

type Named = Pick<SupplierCard, 'id' | 'name' | 'otherNames'>;

/** Retrouve la fiche d'un nom. Un nom de fiche passe avant une autre écriture ; à égalité (deux ordinateurs l'ont créée), la même partout. */
export class SupplierDirectory<C extends Named = SupplierCard> {
  private readonly byKey = new Map<string, C>();
  private readonly shared = new Set<string>();

  constructor(cards: readonly C[]) {
    const sorted = [...cards].sort((a, b) => (a.id < b.id ? -1 : 1));
    const put = (name: string, card: C) => {
      const key = supplierKey(name);
      const known = this.byKey.get(key);
      if (!known) this.byKey.set(key, card);
      else if (known.id !== card.id) this.shared.add(known.id).add(card.id);
    };
    for (const card of sorted) put(card.name, card);
    for (const card of sorted) for (const other of card.otherNames) put(other, card);
  }

  find(name: string): C | null {
    return this.byKey.get(supplierKey(name)) ?? null;
  }

  /** Une autre fiche porte l'un de ses noms : les deux sont à réunir. */
  isDouble(id: string): boolean {
    return this.shared.has(id);
  }
}

/**
 * Fiches qui portent le même nom (par leur nom de fiche seul), groupées, chaque groupe trié par identifiant (EQ-11). Des réunions croisées faites
 * chacune de son côté peuvent en laisser deux : on propose alors de les réunir, sans le faire d'office.
 */
export function supplierTwins<C extends Named>(cards: readonly C[]): C[][] {
  // Deux fiches se télescopent dès qu'un nom de l'une (son nom de fiche ou une autre écriture) est aussi un nom de l'autre, comme `isDouble`.
  const byKey = new Map<string, Map<string, C>>();
  for (const card of cards) for (const label of [card.name, ...card.otherNames]) {
    const key = supplierKey(label);
    if (key !== '') (byKey.get(key) ?? byKey.set(key, new Map()).get(key)!).set(card.id, card);
  }
  const seen = new Set<string>();
  const out: C[][] = [];
  for (const group of byKey.values()) {
    if (group.size < 2) continue;
    const cardsOf = [...group.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
    const signature = cardsOf.map((c) => c.id).join(' ');
    if (seen.has(signature)) continue;
    seen.add(signature);
    out.push(cardsOf);
  }
  return out;
}

/** Fiche gardée quand on en réunit deux : rien n'est remplacé, seul ce qui manque est repris, et les noms de l'autre restent reconnus. */
export function mergedSupplier<C extends Omit<SupplierCard, 'rev' | 'id'>>(keep: C, other: Omit<SupplierCard, 'rev' | 'id'>): { card: C; lost: string[] } {
  const card = { ...keep, otherNames: cleanOtherNames(keep.name, [...keep.otherNames, other.name, ...other.otherNames]) };
  const lost: string[] = [];
  for (const field of SUPPLIER_DETAILS) {
    if (card[field] === '') card[field] = other[field];
    else if (other[field] !== '' && other[field] !== card[field]) lost.push(`${SUPPLIER_DETAIL_LABELS[field]} : ${other[field]}`);
  }
  return { card, lost };
}
