/**
 * Courriels et téléphones d'une personne (D-1432) — noyau pur : lus dans les fiches qui la décrivent, puis cherchés partout comme son nom.
 *
 * Seule une valeur faite d'un courriel ou d'un téléphone, et de rien d'autre, est tenue pour le sien (« Mme Roc, assistante : a@b.fr » ne
 * l'est pas). Une adresse de service (« accueil@… ») n'est jamais prise d'office : elle est à plusieurs. La même personne se reconnaît sous
 * plusieurs écritures d'un numéro (« 06 00 00 00 01 », « +33 6 00 00 00 01 ») et sans égard à la casse d'une adresse.
 */
import { contactHits } from '../providers/anonymize';
import type { Span } from './everything';

export interface PersonContact {
  kind: 'email' | 'phone';
  /** Forme comparée ; `shown` : telle qu'écrite dans la fiche. */
  key: string;
  shown: string;
}

/** Contacts cherchés au plus. */
export const CONTACTS_MAX = 20;
/** Une valeur plus longue est un texte, pas un contact. */
const VALUE_MAX = 200;
/** Mots qui accompagnent un contact sans nommer personne. */
const AROUND_WORDS = new Set(['ou', 'et', 'tel', 'tél', 'téléphone', 'telephone', 'mobile', 'portable', 'fixe', 'perso', 'personnel', 'pro', 'professionnel', 'bureau', 'domicile', 'courriel', 'mail', 'email', 'e', 'poste']);
/** Boîtes tenues par un service. */
const SHARED_BOX = /^(?:accueil|administration|bonjour|commercial|communication|compta|comptabilite|contact|direction|facturation|hello|infos?|inscriptions?|no-?reply|reservations?|rh|sav|secretariat|services?|standard|support|ventes)@/;

/** Contacts d'une valeur qui n'est faite que de cela ; liste vide sinon. */
export function contactsOf(value: string): PersonContact[] {
  if (value.length > VALUE_MAX) return [];
  const hits = contactHits(value);
  let rest = value;
  for (const h of [...hits].sort((a, b) => b.start - a.start)) rest = `${rest.slice(0, h.start)} ${rest.slice(h.end)}`;
  const words = rest.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (!words.every((w) => AROUND_WORDS.has(w) || (/^\d{1,5}$/.test(w) && words.includes('poste')))) return [];
  return hits.map((h) => ({ kind: h.kind, key: h.key, shown: value.slice(h.start, h.end).trim() }));
}

/** Contacts pris d'office dans une fiche qui décrit la personne. */
export const ownContactsOf = (value: string): PersonContact[] => contactsOf(value).filter((c) => c.kind === 'phone' || !SHARED_BOX.test(c.key));

/** Une seule fois chacun, dans l'ordre de lecture. */
export function uniqueContacts(contacts: readonly PersonContact[]): PersonContact[] {
  return [...new Map(contacts.map((c) => [c.key, c] as const).reverse()).values()].reverse();
}

export interface ContactMatcher {
  /** Places du texte où l'un des contacts est écrit. */
  spans(text: string): Span[];
}

export function contactMatcher(contacts: readonly PersonContact[]): ContactMatcher {
  const keys = new Set(contacts.map((c) => c.key));
  const emails = contacts.filter((c) => c.kind === 'email').map((c) => c.key);
  // Neuf derniers chiffres, séparés ou non : écarte sans lecture fine un texte qui ne peut pas porter le numéro.
  const digits = contacts.filter((c) => c.kind === 'phone').map((c) => [...c.key.replace(/\D/g, '').slice(-9)].join('\\D{0,3}'));
  const phone = digits.length === 0 ? null : new RegExp(digits.join('|'));
  return {
    spans(text) {
      const lower = emails.length === 0 ? '' : text.toLowerCase();
      if (!emails.some((e) => lower.includes(e)) && phone?.test(text) !== true) return [];
      return contactHits(text)
        .filter((h) => keys.has(h.key))
        .map((h) => [h.start, h.end]);
    },
  };
}
