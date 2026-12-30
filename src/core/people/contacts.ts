/**
 * Courriels et téléphones d'une personne (D-1432) — noyau pur : lus dans les fiches qui la décrivent, puis cherchés partout comme son nom.
 *
 * Seule une valeur faite d'un courriel ou d'un téléphone, et de rien d'autre, est tenue pour le sien (« Mme Roc, assistante : a@b.fr » ne
 * l'est pas). Une adresse de service (« accueil@… »), ou un contact porté aussi par la fiche d'une autre personne, n'est jamais pris d'office :
 * les données de l'autre viendraient avec. La même personne se reconnaît sous plusieurs écritures d'un numéro (« 06 00 00 00 01 »,
 * « +33 6 00 00 00 01 ») et sans égard à la casse d'une adresse.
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
/** Premier mot d'une boîte tenue par un service (« contact-rh@… », « info75@… »). */
const SERVICE_WORDS = new Set(
  (
    'accueil achat achats admin administratif administration agence assistance atelier bibliotheque bonjour boutique cabinet cantine centre club collectif comite commande commandes commercial communication ' +
    'compta comptabilite conseil contact contacts courrier creche culture devis dg dgs direction dpo drh dsi ecole equipe etat etatcivil facturation facture factures formation formations hello help helpdesk hr info ' +
    'informatique infos inscription inscriptions juridique logistique structure maintenance marches mediatheque newsletter no noreply nepasrepondre office paie participation planning plateforme police postmaster presidence presse prevention ' +
    'production projet projets qualite reception reclamation reclamations recrutement relation relations reservation reservations rgpd rh sales sante sav scolaire secretariat securite service services siege social sport sports ' +
    'standard support team technique technical travaux tresorerie urbanisme vente ventes voirie webmaster'
  ).split(' '),
);

/** Vrai pour l'adresse d'un service, tenue par plusieurs personnes. */
export const isServiceBox = (c: PersonContact): boolean => c.kind === 'email' && SERVICE_WORDS.has(c.key.slice(0, c.key.indexOf('@')).split(/[^a-z]+/)[0]!);

/** Contacts d'une valeur qui n'est faite que de cela ; liste vide sinon. */
export function contactsOf(value: string): PersonContact[] {
  if (value.length > VALUE_MAX) return [];
  // « 0032 2… » est le même numéro que « +32 2… » ; « 0033 » se lit déjà.
  value = value.replace(/(?<![\d+])00(?=[124-9]\d|3[0-24-9])/g, '+');
  const hits = contactHits(value);
  let rest = value;
  for (const h of [...hits].sort((a, b) => b.start - a.start)) rest = `${rest.slice(0, h.start)} ${rest.slice(h.end)}`;
  const words = rest.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (!words.every((w) => AROUND_WORDS.has(w) || (/^\d{1,5}$/.test(w) && words.includes('poste')))) return [];
  return hits.map((h) => ({ kind: h.kind, key: h.key, shown: value.slice(h.start, h.end).trim() }));
}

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
  const phones = contacts.filter((c) => c.kind === 'phone').map((c) => c.key);
  // Sept derniers chiffres, séparés ou non : écarte sans lecture fine un texte qui ne peut pas porter le numéro.
  const phone = phones.length === 0 ? null : new RegExp(phones.map((k) => [...k.replace(/\D/g, '').slice(-7)].join('\\D{0,3}')).join('|'));
  // Numéro étranger écrit « 0032 2… », que la lecture commune ne connaît pas.
  const abroad = phones.filter((k) => k.startsWith('+')).map((k) => [...k.slice(1)].join('[ \\u00a0\\u202f.\\-]{0,2}(?:\\(0\\))?[ \\u00a0\\u202f.\\-]{0,2}'));
  const longForm = abroad.length === 0 ? null : new RegExp(`(?<![\\d+])00 ?(?:${abroad.join('|')})(?!\\d)`, 'g');
  return {
    spans(text) {
      const lower = emails.length === 0 ? '' : text.toLowerCase();
      if (!emails.some((e) => lower.includes(e)) && phone?.test(text) !== true) return [];
      const found = contactHits(text)
        .filter((h) => keys.has(h.key))
        .map((h): Span => [h.start, h.end]);
      return longForm === null ? found : [...found, ...[...text.matchAll(longForm)].map((m): Span => [m.index, m.index + m[0].length])];
    },
  };
}
