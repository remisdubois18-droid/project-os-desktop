/**
 * Données d'une facture électronique reçue (D-1330 à D-1332) : lecture du format CII, celui que Factur-X et ZUGFeRD 2 rangent dans leur PDF.
 * Noyau pur. Le fichier vient d'ailleurs : rien n'y est cru sans contrôle, une donnée illisible reste vide et la personne voit tout avant d'ajouter.
 */
import type { EInvoice, EInvoiceKind } from '../contracts/api/procurement';
import { isIsoDate } from '../domain/dates';
import { attr, depthExceeds, elements, innerText, parseXml, rawElementsExceed, rootElement, type XmlElement } from '../documents/xml';
import { roundAmount } from '../finance/format';

export const E_INVOICE_MAX_BYTES = 5 * 1024 * 1024;
const MAX_ELEMENTS = 200_000;
/** Noms donnés à ces données dans un PDF, le plus courant d'abord. */
const KNOWN_NAMES = ['factur-x.xml', 'zugferd-invoice.xml', 'xrechnung.xml'];

export const E_INVOICE_REFUSALS = {
  none: 'Ce PDF ne contient pas de données de facture. C’est un PDF ordinaire : ajoutez la facture à la main.',
  password: 'Ce PDF est protégé par un mot de passe. Demandez une version sans mot de passe, ou ajoutez la facture à la main.',
  unreadable: 'Ce fichier n’a pas pu être lu. Ajoutez la facture à la main.',
  ubl: 'Cette facture est au format UBL, que Project OS ne lit pas. Demandez le PDF Factur-X, ou ajoutez la facture à la main.',
  other: 'Ce fichier n’est pas une facture électronique que Project OS sait lire. Choisissez un PDF Factur-X ou son fichier XML.',
  incomplete: 'Les données de cette facture n’ont pas de numéro ou de montant. Ajoutez la facture à la main.',
} as const;
export type EInvoiceRead = { ok: true; invoice: EInvoice } | { ok: false; reason: keyof typeof E_INVOICE_REFUSALS };

/* ------------------------------------------------------------------ Texte */

const LABELS: Record<string, string> = { 'utf-8': 'utf-8', utf8: 'utf-8', 'iso-8859-1': 'windows-1252', 'iso-8859-15': 'iso-8859-15', 'windows-1252': 'windows-1252' };

/** `null` : encodage inconnu, ou texte qui n'est pas dans l'encodage annoncé. */
export function invoiceXmlText(bytes: Uint8Array): string | null {
  const [a, b] = bytes;
  let label = 'utf-8';
  if ((a === 0xff && b === 0xfe) || (a === 0x3c && b === 0)) label = 'utf-16le';
  else if ((a === 0xfe && b === 0xff) || (a === 0 && b === 0x3c)) label = 'utf-16be';
  else {
    const said = /^\s*<\?xml\b[^>]*?\bencoding\s*=\s*["']([^"']+)["']/.exec(String.fromCharCode(...bytes.subarray(0, 200)))?.[1];
    const known = said === undefined ? 'utf-8' : LABELS[said.toLowerCase()];
    if (known === undefined) return null;
    label = known;
  }
  try {
    return new TextDecoder(label, { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ Lecture */

/** Contrôles et marques de sens de lecture : invisibles, ils maquilleraient un nom. */
const HIDDEN = /[\p{Cc}\p{Cf}]/gu;
/**
 * Aucune donnée bancaire dans Project OS (D-1333) : les champs de paiement du fichier ne sont pas lus, et un IBAN écrit dans un autre texte, le nom du
 * fournisseur par exemple, en est retiré. Sa clé de contrôle le distingue d'un numéro de facture ou de commande.
 */
// Lus sans avancer : une référence juste devant (« BC12 FR14… ») ne doit pas cacher l'IBAN qui la suit.
const IBAN_START = /(?<![A-Z0-9])(?=([A-Z]{2}\d{2}(?:[ .-]?[A-Z0-9]){11,30}))/gi;
const IBAN_CHARS = { min: 15, max: 34 } as const;
function ibanLength(text: string): number {
  for (let end = text.length; end > 0; end--) {
    const plain = text.slice(0, end).replace(/[ .-]/g, '').toUpperCase();
    if (plain.length < IBAN_CHARS.min) return 0;
    if (plain.length > IBAN_CHARS.max || /[ .-]/.test(text[end - 1]!) || /[A-Z0-9]/i.test(text[end] ?? '')) continue;
    let rest = 0;
    for (const c of plain.slice(4) + plain.slice(0, 4)) rest = Number(`${rest}${parseInt(c, 36)}`) % 97;
    if (rest === 1) return end;
  }
  return 0;
}
function withoutIban(text: string): string {
  let out = '';
  let from = 0;
  for (const m of text.matchAll(IBAN_START)) {
    if (m.index < from) continue;
    const length = ibanLength(m[1]!);
    if (length === 0) continue;
    out += text.slice(from, m.index);
    from = m.index + length;
  }
  return (out + text.slice(from)).replace(/ {2,}/g, ' ');
}
const oneLine = (text: string, max = 200): string | null => withoutIban(text.replace(/\s+/g, ' ').replace(HIDDEN, '')).trim().slice(0, max).trim() || null;

const local = (e: XmlElement): string => e.name.slice(e.name.indexOf(':') + 1);
const children = (e: XmlElement | undefined, name: string): XmlElement[] => (e ? elements(e).filter((c) => local(c) === name) : []);
/** Premier élément au bout du chemin, préfixes ignorés : chaque logiciel choisit les siens. */
const at = (e: XmlElement | undefined, ...path: string[]): XmlElement | undefined => path.reduce<XmlElement | undefined>((x, name) => children(x, name)[0], e);
const textAt = (e: XmlElement | undefined, ...path: string[]): string | null => {
  const found = at(e, ...path);
  return found ? oneLine(innerText(found)) : null;
};

function amountOf(e: XmlElement | undefined): number | null {
  const text = e ? innerText(e).trim() : '';
  return /^[+-]?\d{1,12}(\.\d{1,10})?$/.test(text) ? roundAmount(Number(text)) : null;
}

/** Date « 102 » : AAAAMMJJ. */
function dateOf(e: XmlElement | undefined): string | null {
  const m = e && /^(\d{4})(\d{2})(\d{2})$/.exec(innerText(e).trim());
  const iso = m ? `${m[1]}-${m[2]}-${m[3]}` : null;
  return iso !== null && isIsoDate(iso) ? iso : null;
}

/** Liste UNTDID 1001 : avoirs, factures d'acompte et factures rectificatives ; le reste est une facture ordinaire. */
const KINDS: readonly [EInvoiceKind, readonly string[]][] = [
  ['credit', ['81', '83', '261', '262', '296', '308', '381', '396', '420', '458', '502', '503', '532']],
  ['deposit', ['386', '500']],
  ['corrected', ['384', '471', '472', '473']],
];

export function readEInvoice(xml: string): EInvoiceRead {
  let root: XmlElement;
  try {
    if (rawElementsExceed(xml, MAX_ELEMENTS)) return { ok: false, reason: 'unreadable' };
    root = rootElement(parseXml(xml));
    if (depthExceeds(root)) return { ok: false, reason: 'unreadable' };
    if (local(root) !== 'CrossIndustryInvoice') return { ok: false, reason: ['Invoice', 'CreditNote'].includes(local(root)) ? 'ubl' : 'other' };
    return readCii(root);
  } catch {
    // Balises mal fermées, ou caractère écrit par un code qui n'existe pas.
    return { ok: false, reason: 'unreadable' };
  }
}

function readCii(root: XmlElement): EInvoiceRead {
  const head = at(root, 'ExchangedDocument');
  const trade = at(root, 'SupplyChainTradeTransaction');
  const agreement = at(trade, 'ApplicableHeaderTradeAgreement');
  const settlement = at(trade, 'ApplicableHeaderTradeSettlement');
  const sums = at(settlement, 'SpecifiedTradeSettlementHeaderMonetarySummation');
  const seller = at(agreement, 'SellerTradeParty');
  const currency = textAt(settlement, 'InvoiceCurrencyCode')?.toUpperCase() ?? null;

  const number = textAt(head, 'ID');
  const gross = amountOf(at(sums, 'GrandTotalAmount'));
  if (number === null || gross === null || currency === null) return { ok: false, reason: 'incomplete' };
  // La TVA peut être redite dans la monnaie du pays : celle de la facture seule compte.
  const taxes = children(sums, 'TaxTotalAmount');
  const saidTax = amountOf(taxes.find((t) => attr(t, 'currencyID') === currency) ?? (taxes.length === 1 && attr(taxes[0]!, 'currencyID') === undefined ? taxes[0] : undefined));
  const saidNet = amountOf(at(sums, 'TaxBasisTotalAmount'));
  const net = saidNet ?? (saidTax === null ? null : roundAmount(gross - saidTax));
  const tax = saidTax ?? (net === null ? null : roundAmount(gross - net));
  const prepaid = amountOf(at(sums, 'TotalPrepaidAmount')) ?? 0;
  const due = amountOf(at(sums, 'DuePayableAmount')) ?? roundAmount(gross - prepaid);

  const code = textAt(head, 'TypeCode') ?? '';
  // Un avoir s'écrit avec son propre code et des sommes positives, ou comme une facture aux sommes négatives.
  const kind: EInvoiceKind = gross < 0 ? 'credit' : (KINDS.find(([, codes]) => codes.includes(code))?.[0] ?? 'invoice');
  const plain = (n: number): number => (gross < 0 ? roundAmount(-n) : n);
  const rates = children(settlement, 'ApplicableTradeTax').flatMap((t) => {
    const n = Number(textAt(t, 'RateApplicablePercent') ?? (at(t, 'ExemptionReason') || ['E', 'Z', 'AE', 'K', 'G', 'O'].includes(textAt(t, 'CategoryCode') ?? '') ? '0' : NaN));
    return Number.isFinite(n) && n >= 0 && n <= 100 ? [n] : [];
  });
  const dues = children(settlement, 'SpecifiedTradePaymentTerms').flatMap((t) => dateOf(at(t, 'DueDateDateTime', 'DateTimeString')) ?? []);
  return {
    ok: true,
    invoice: {
      kind,
      number,
      date: dateOf(at(head, 'IssueDateTime', 'DateTimeString')),
      due: dues.sort()[0] ?? null,
      currency,
      seller: textAt(seller, 'Name'),
      sellerOther: textAt(seller, 'SpecifiedLegalOrganization', 'TradingBusinessName'),
      sellerId: textAt(seller, 'SpecifiedLegalOrganization', 'ID'),
      buyer: textAt(agreement, 'BuyerTradeParty', 'Name'),
      order: textAt(agreement, 'BuyerOrderReferencedDocument', 'IssuerAssignedID'),
      contract: textAt(agreement, 'ContractReferencedDocument', 'IssuerAssignedID'),
      previous: textAt(settlement, 'InvoiceReferencedDocument', 'IssuerAssignedID'),
      net: net === null ? null : plain(net),
      tax: tax === null ? null : plain(tax),
      gross: plain(gross),
      prepaid: plain(prepaid),
      toPay: plain(due),
      rates: [...new Set(rates)].sort((a, b) => a - b),
      // Les totaux doivent se tenir, à deux centimes d'arrondi près.
      coherent: net === null || tax === null || Math.abs(roundAmount(net + tax - gross)) <= 0.02,
    },
  };
}

/** Fichiers XML d'un PDF : les données de la facture, par leur nom convenu d'abord, sinon le premier fichier qui en est une. */
export function invoiceAmong(files: readonly { name: string; bytes: Uint8Array }[]): EInvoiceRead {
  const rank = (name: string): number => {
    const i = KNOWN_NAMES.indexOf(name.toLowerCase());
    return i < 0 ? KNOWN_NAMES.length : i;
  };
  let refusal: EInvoiceRead = { ok: false, reason: 'none' };
  for (const f of [...files].sort((a, b) => rank(a.name) - rank(b.name))) {
    const text = invoiceXmlText(f.bytes);
    const read: EInvoiceRead = text === null ? { ok: false, reason: 'unreadable' } : readEInvoice(text);
    if (read.ok) return read;
    // Un autre fichier XML joint n'est pas un défaut de la facture.
    if (!refusal.ok && refusal.reason === 'none' && read.reason !== 'other') refusal = read;
  }
  return refusal;
}
