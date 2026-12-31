/** D-1330 à D-1332 — lecture des données d'une facture électronique, et ce qui s'écrit dans la facture du projet. */
import { describe, expect, it } from 'vitest';
import type { EInvoice, ProcurementConfig, ProcurementPieceTypeConfig } from '../../src/core/contracts/api/procurement';
import type { SupplierCard } from '../../src/core/contracts/api/suppliers';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { cites, creditNoteFields, eInvoiceCredit, eInvoiceDeposit, eInvoiceFields, eInvoiceOddDue, eInvoiceVatMarks, guessEInvoice, invoiceAmong, invoiceNumberField, invoicePay, invoiceXmlText, readEInvoice, sameCurrency, withRecommendedProcurement, type EInvoiceChoice } from '../../src/core/procurement';
import { checkPdfXmlResult, PDF_XML_LIMITS } from '../../src/core/documents/pdf-xml-extract';
import { withoutBankAccount } from '../../src/core/procurement/bank-account';
import { ITEM_VAT, type Vat } from '../../src/core/vat';
import { cii, type FactureEssai } from '../fixtures/facture-electronique';

const read = (f?: FactureEssai): EInvoice => {
  const r = readEInvoice(cii(f));
  if (!r.ok) throw new Error(r.reason);
  return r.invoice;
};
const reason = (xml: string) => {
  const r = readEInvoice(xml);
  return r.ok ? 'lue' : r.reason;
};

describe('ce que dit le fichier', () => {
  it('numéro, dates, vendeur, références, montants', () => {
    expect(read({ due: '2026-12-20', order: 'BC-4', contract: 'M-7', brand: 'Lumen', prepaid: 300 })).toEqual({
      kind: 'invoice', number: 'F-2026-118', date: '2026-11-20', due: '2026-12-20', currency: 'EUR', seller: 'Lumen & Fils', sellerOther: 'Lumen', sellerId: '123456782',
      buyer: 'Organisation d’essai', order: 'BC-4', contract: 'M-7', previous: null, net: 1000, tax: 200, gross: 1200, prepaid: 300, toPay: 900, rates: [20], coherent: true,
    });
  });

  it('les préfixes changent d’un logiciel à l’autre', () => {
    expect(read({ prefixes: { rsm: 'a', ram: 'b', udt: 'c' } })).toEqual(read());
  });

  it('avoir, acompte, rectificative ; un avoir écrit en négatif revient en positif', () => {
    expect(read({ type: '381', previous: 'F-1' })).toMatchObject({ kind: 'credit', previous: 'F-1', gross: 1200 });
    expect(read({ taxes: [[20, -100, -20]] })).toMatchObject({ kind: 'credit', net: 100, tax: 20, gross: 120, toPay: 120 });
    expect(read({ type: '386' }).kind).toBe('deposit');
    expect(read({ type: '384' }).kind).toBe('corrected');
  });

  it('TVA redite dans une autre monnaie, HT ou TVA absents, totaux qui ne se tiennent pas', () => {
    const deux = cii({ currency: 'USD' }).replace('<ram:TaxTotalAmount', '<ram:TaxTotalAmount currencyID="EUR">180</ram:TaxTotalAmount><ram:TaxTotalAmount');
    expect(readEInvoice(deux)).toMatchObject({ ok: true, invoice: { currency: 'USD', tax: 200 } });
    expect(read({ net: null, tax: 200, gross: 1200 })).toMatchObject({ net: 1000, tax: 200 });
    expect(read({ net: null, tax: null, gross: 1200 })).toMatchObject({ net: null, tax: null, gross: 1200 });
    expect(read({ net: 1000, tax: 200, gross: 1300 }).coherent).toBe(false);
  });

  it('une donnée fausse reste vide, un texte est nettoyé', () => {
    expect(read({ date: '2026-02-31', due: 'bientôt' })).toMatchObject({ date: null, due: null });
    expect(read({ seller: '  Lu\u202Emen\n  SA ' }).seller).toBe('Lumen SA');
    expect(read({ seller: 'x'.repeat(5000) }).seller).toHaveLength(200);
  });

  it('D-1333 : aucune donnée bancaire n’en sort, ni des champs de paiement, ni d’un IBAN écrit ailleurs', () => {
    const iban = 'FR1420041010050500013M02606';
    expect(read({ iban })).toEqual(read());
    const spaced = iban.replace(/(.{4})/g, '$1 ').trim();
    for (const written of [iban, spaced, iban.toLowerCase(), spaced.replaceAll(' ', '-')]) {
      const inv = read({ iban, seller: `Lumen, IBAN ${written} Paris`, brand: written, order: `BC-4 ${written}`, contract: written, previous: written });
      expect(inv).toMatchObject({ seller: 'Lumen, IBAN Paris', sellerOther: null, order: 'BC-4', contract: null, previous: null });
      expect(JSON.stringify(inv).replace(/[ -]/g, '').toUpperCase()).not.toContain(iban.slice(4, 20));
    }
    expect(read({ order: `BC12 ${spaced}` }).order).toBe('BC12');
    // Un IBAN à la place du numéro : la facture n'a pas de numéro.
    expect(reason(cii({ number: iban }))).toBe('incomplete');
  });

  it('D-1333 : un compte se reconnaît collé, coupé ou en RIB ; un numéro ordinaire reste entier', () => {
    const iban = 'FR1420041010050500013M02606';
    const spaced = iban.replace(/(.{4})/g, '$1 ').trim();
    for (const written of [`IBAN${iban}`, `IBAN${spaced}`, `IBAN ${iban}BIC`, `IBAN ${spaced}Paris`, ...['/', '_', ':', '\u2011', ' – ', ' - ', '. '].map((x) => `IBAN ${spaced.replaceAll(' ', x)}`), `IBAN FR ${spaced.slice(2)}`, `IBAN ${iban.replace(/[A-Z0-9]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0))}`, 'IBAN DE89 3704 0044 0532 0130 00', 'IBAN BE68539007547034', 'RIB 20041 01005 0500013M026 06']) {
      expect(withoutBankAccount(`Lumen ${written}`), written).toMatch(/^Lumen (IBAN|RIB) ?(BIC|Paris)?$/);
    }
    expect(withoutBankAccount(`BC20 20 ${spaced} 46 Paris`)).toBe('BC20 20 46 Paris');
    expect(withoutBankAccount('BC-4 20041 01005 0500013M026 06')).toBe('BC-4 ');
    for (let i = 0; i < 5000; i++) {
      const n = String(i).padStart(6, '0');
      for (const number of [`FA2026-1120-0000-${n}`, `FA20261120${n}`, `BC2026 ${n} Agence lot 3`, `F-2026-${n}`]) if (withoutBankAccount(number) !== number) expect(withoutBankAccount(number)).toBe(number);
    }
  });

  it('un champ énorme ne bloque pas la lecture', () => {
    const start = performance.now();
    expect(read({ seller: 'FR14 '.repeat(900_000) }).seller).toHaveLength(199);
    expect(performance.now() - start).toBeLessThan(5000);
  });

  it('refus dits clairement', () => {
    expect(reason('<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"/>')).toBe('ubl');
    expect(reason('<commande/>')).toBe('other');
    expect(reason('pas du XML')).toBe('unreadable');
    expect(reason(cii().slice(0, 900))).toBe('unreadable');
    expect(reason(cii({ seller: '&#x110000;' }))).toBe('unreadable');
    expect(reason(`<!DOCTYPE x [<!ENTITY a "b">]>${cii().slice(38)}`)).toBe('unreadable');
    expect(reason('<a>'.repeat(300) + '</a>'.repeat(300))).toBe('unreadable');
    expect(reason(cii({ gross: '1 200' as unknown as number }))).toBe('incomplete');
  });

  it('encodages : UTF-8, UTF-16, Windows ; un encodage inconnu ou menteur est refusé', () => {
    const latin = '<?xml version="1.0" encoding="ISO-8859-1"?><a>é</a>';
    expect(invoiceXmlText(Buffer.from(latin, 'latin1'))).toContain('é');
    expect(invoiceXmlText(Buffer.from('\ufeff<a>é</a>', 'utf16le'))).toBe('<a>é</a>');
    expect(invoiceXmlText(Buffer.from('<a>é</a>', 'latin1'))).toBeNull();
    expect(invoiceXmlText(Buffer.from('<?xml version="1.0" encoding="EBCDIC"?><a/>'))).toBeNull();
  });

  it('parmi plusieurs fichiers joints, celui de la facture', () => {
    const f = (name: string, text: string) => ({ name, bytes: new Uint8Array(Buffer.from(text)) });
    expect(invoiceAmong([f('a.xml', '<notes/>'), f('Factur-X.xml', cii())])).toMatchObject({ ok: true });
    expect(invoiceAmong([f('a.xml', cii({ number: 'AUTRE' })), f('factur-x.xml', cii())])).toMatchObject({ invoice: { number: 'F-2026-118' } });
    expect(invoiceAmong([f('sans-nom-connu.xml', cii())])).toMatchObject({ ok: true });
    expect(invoiceAmong([f('a.xml', '<notes/>')])).toEqual({ ok: false, reason: 'none' });
    expect(invoiceAmong([f('factur-x.xml', '<abîmé')])).toEqual({ ok: false, reason: 'unreadable' });
  });

  it('un lecteur détourné ne fait passer que des fichiers bornés', () => {
    const bytes = new Uint8Array(3);
    expect(checkPdfXmlResult({ ok: true, files: [{ name: 'a.xml', bytes }] })).toEqual({ ok: true, files: [{ name: 'a.xml', bytes }] });
    for (const bad of [null, { ok: true }, { ok: false, error: 'x' }, { ok: true, files: [{ name: 1, bytes }] }, { ok: true, files: [{ name: 'a', bytes: 'x' }] }, { ok: true, files: Array(PDF_XML_LIMITS.files + 1).fill({ name: 'a', bytes }) }, { ok: true, files: [{ name: 'a', bytes: new Uint8Array(PDF_XML_LIMITS.bytes + 1) }] }]) {
      expect(checkPdfXmlResult(bad)).toBeNull();
    }
  });
});

/* ------------------------------------------------------------------ Facture du projet */

const def = withRecommendedProcurement({ key: 'essai', version: '1.0.0', label: 'Essai', objectTypes: [], workflows: [], views: [], projectFields: [] } as unknown as MethodDefinition);
const cfg = (def.modules!.procurement as ProcurementConfig).pieces!.find((c) => c.kind === 'invoice') as ProcurementPieceTypeConfig;
const choice: EInvoiceChoice = { supplier: 'four', orderId: 'cde', contractId: null, budgetLineId: null, basis: 'ttc', amounts: true, deposit: true };
const HT: Vat = { tracked: 'ht', entered: 'ht', rate: 20 };
const TTC: Vat = { tracked: 'ht', entered: 'ttc', rate: 20 };

describe('ce qui s’écrit', () => {
  it('chaque valeur va dans le champ que la méthode désigne', () => {
    expect(invoiceNumberField(def, 'facture')).toBe('numero_facture');
    expect(eInvoiceFields(def, cfg, null, read({ due: '2026-12-20', prepaid: 300 }), choice)).toEqual({
      fournisseur: 'four', commande: 'cde', numero_facture: 'F-2026-118', date_piece: '2026-11-20', date_echeance: '2026-12-20', montant: 1200, acompte_deduit: 300, [ITEM_VAT.entered]: 'ttc', [ITEM_VAT.rate]: 20,
    });
  });

  it('l’à payer du projet est celui de la facture, au centime, quelle que soit la saisie', () => {
    const cases = [read({ prepaid: 300 }), read({ taxes: [[20, 833.33, 166.67], [5.5, 10.01, 0.55]], prepaid: 100.05 }), read({ taxes: [[0, 500, 0]] }), read({ taxes: [[20, 0.99, 0.2]] }), read({ net: null, tax: null, gross: 77.77, taxes: [] })];
    for (const inv of cases) for (const vat of [HT, TTC]) expect(invoicePay(cfg, eInvoiceFields(def, cfg, vat, inv, choice), vat).toPay).toBe(inv.toPay);
  });

  it('une TVA qu’une fiche ne sait pas dire laisse la somme à payer juste ; un taux cité seul s’écrit', () => {
    for (const inv of [read({ taxes: [[20, 0, 20]] }), read({ taxes: [[20, 100, 150]] })]) for (const vat of [HT, TTC]) expect(invoicePay(cfg, eInvoiceFields(def, cfg, vat, inv, choice), vat).toPay).toBe(inv.gross);
    expect(eInvoiceVatMarks({ net: null, gross: 105.5, rates: [5.5] }, 'ttc')).toEqual({ [ITEM_VAT.entered]: 'ttc', [ITEM_VAT.rate]: 5.5 });
  });

  it('un reste à payer qui ne suit pas du TTC est signalé', () => {
    expect([read(), read({ prepaid: 300 }), read({ prepaid: 1200 }), read({ toPay: 1200.05 }), read({ prepaid: 300, toPay: 850 }), read({ toPay: 700 })].map(eInvoiceOddDue)).toEqual([false, false, false, true, true, true]);
  });

  it('un avoir s’écrit en moins, au centime de son TTC, quoi que porte la facture d’origine', () => {
    const originals = [null, { fields: { montant: 1000, commande: 'c1', [ITEM_VAT.entered]: 'ttc', [ITEM_VAT.amount]: 100 } }, { fields: { montant: 1000, [ITEM_VAT.rate]: 5.5 } }];
    const credits = [read({ type: '381' }), read({ type: '381', taxes: [[20, 833.33, 166.67], [5.5, 10.01, 0.55]] }), read({ taxes: [[20, -50, -10]] })];
    for (const inv of credits) for (const vat of [HT, TTC]) for (const original of originals) {
      const fields = creditNoteFields(cfg, original as never, eInvoiceCredit(def, cfg, vat, inv, choice), vat);
      expect(invoicePay(cfg, fields, vat).toPay).toBe(-inv.gross);
      expect(fields).toMatchObject({ numero_facture: 'F-2026-118', date_piece: '2026-11-20' });
    }
  });

  it('un seul taux s’écrit comme un taux ; plusieurs, ou un arrondi à part, comme une TVA exacte', () => {
    expect(eInvoiceVatMarks(read(), 'ht')).toEqual({ [ITEM_VAT.entered]: 'ht', [ITEM_VAT.rate]: 20 });
    expect(eInvoiceVatMarks(read({ taxes: [[20, 100, 20], [10, 100, 10]] }), 'ht')).toEqual({ [ITEM_VAT.entered]: 'ht', [ITEM_VAT.amount]: 30 });
    expect(eInvoiceVatMarks(read({ taxes: [[20, 100, 20.01]] }), 'ht')).toEqual({ [ITEM_VAT.entered]: 'ht', [ITEM_VAT.amount]: 20.01 });
  });

  it('autre devise : aucun montant ; tout déjà payé : pas d’acompte', () => {
    expect(eInvoiceFields(def, cfg, HT, read({ currency: 'USD' }), { ...choice, amounts: false })).not.toHaveProperty('montant');
    expect(eInvoiceDeposit(read({ prepaid: 1200 }))).toBe(0);
    expect([sameCurrency('EUR', '€ HT'), sameCurrency('EUR', 'Euros'), sameCurrency('EUR', 'k€'), sameCurrency('USD', '€'), sameCurrency('CAD', 'CAD')]).toEqual([true, true, false, false, true]);
  });
});

describe('ce qui se retrouve seul', () => {
  const piece = (id: string, kind: 'order' | 'invoice', title: string, more: object = {}) => ({ id, ref: id.toUpperCase(), kind, title, typeKey: kind === 'order' ? 'commande' : 'facture', excluded: false, supplier: null, contractId: null, ...more });
  const s = (pieces: object[] = [], suppliers = [{ id: 'f1', title: 'LUMEN & fils' }, { id: 'f2', title: 'Autre' }]) => ({ pieces, suppliers, contracts: [{ id: 'm1', ref: 'MC-1', number: 'M-7', excluded: false }] }) as unknown as Parameters<typeof guessEInvoice>[1];
  const card = (name: string, otherNames: string[]) => ({ id: name, name, otherNames }) as unknown as SupplierCard;

  it('le fournisseur, par son nom, son enseigne ou une autre écriture de l’annuaire', () => {
    expect(guessEInvoice(def, s(), [], [], read()).supplierId).toBe('f1');
    expect(guessEInvoice(def, s(), [], [], read({ seller: 'Holding', brand: 'Autre' })).supplierId).toBe('f2');
    expect(guessEInvoice(def, s(), [], [card('Autre', ['Société Z'])], read({ seller: 'Société Z' })).supplierId).toBe('f2');
    expect(guessEInvoice(def, s(), [], [], read({ seller: 'Lumen' }))).toMatchObject({ supplierId: null, supplierKnown: false });
    // Deux du même nom : aucun n'est choisi, et il n'y a pas lieu d'en ajouter un troisième.
    expect(guessEInvoice(def, s([], [{ id: 'f1', title: 'Lumen & Fils' }, { id: 'f3', title: 'LUMEN & FILS' }]), [], [], read())).toMatchObject({ supplierId: null, supplierKnown: true });
  });

  it('la commande et son marché ; deux commandes possibles : aucune', () => {
    const one = piece('bc-4', 'order', 'Écrans (AB/12)', { contractId: 'm9' });
    expect(guessEInvoice(def, s([one]), [], [], read({ order: 'BC-4' }))).toMatchObject({ orderId: 'bc-4', contractId: null });
    expect(guessEInvoice(def, s([one]), [], [], read({ order: 'ab/12' })).orderId).toBe('bc-4');
    expect(guessEInvoice(def, s([one, piece('bc-5', 'order', 'AB/12 suite')]), [], [], read({ order: 'AB/12' })).orderId).toBeNull();
    expect(guessEInvoice(def, s(), [], [], read({ contract: 'm-7' })).contractId).toBe('m1');
  });

  it('le double : même numéro et même fournisseur, pas la facture annulée', () => {
    const double = (p: object, fields: object = {}) => guessEInvoice(def, s([p]), [{ id: 'fa-1', fields: fields as never }], [], read()).double;
    expect(double(piece('fa-1', 'invoice', 'Écrans'), { numero_facture: 'f-2026-118 ' })).toMatchObject({ ref: 'FA-1', same: true });
    expect(double(piece('fa-1', 'invoice', 'Facture F-2026-118'))).toMatchObject({ ref: 'FA-1', same: true });
    expect(double(piece('fa-1', 'invoice', 'Facture F-2026-1180'))).toBeNull();
    // Le projet peut appeler ce fournisseur autrement : le numéro est signalé quand même.
    expect(double(piece('fa-1', 'invoice', 'Facture F-2026-118', { supplier: { itemId: 'f2', label: 'Autre' } }))).toEqual({ ref: 'FA-1', supplier: 'Autre', same: false });
    expect(double(piece('fa-1', 'invoice', 'Facture F-2026-118', { supplier: { itemId: 'f1', label: 'Lumen & Fils' } }))).toMatchObject({ ref: 'FA-1', same: true });
    expect(double(piece('fa-1', 'invoice', 'Facture F-2026-118', { excluded: true }))).toBeNull();
    expect(guessEInvoice(def, s([piece('fa-1', 'invoice', 'Facture 12')]), [], [], read({ number: '12' })).double).toMatchObject({ same: true });
    // Un avoir qui cite la facture n'est pas cette facture, et la retrouve.
    expect(double(piece('fa-1', 'invoice', 'Avoir sur Facture F-2026-118', { credit: true }))).toBeNull();
    expect(guessEInvoice(def, s([piece('fa-1', 'invoice', 'Facture F-7'), piece('av-1', 'invoice', 'Avoir sur F-7', { credit: true })]), [], [], read({ type: '381', previous: 'F-7' }))).toMatchObject({ originalId: 'fa-1', double: null });
    expect([cites('F-1184', 'F-118'), cites('n° F-118, écrans', 'f-118')]).toEqual([false, true]);
    // Une référence d'un ou deux signes se retrouve seule, pas au milieu d'un texte.
    expect([cites('12', '12'), cites('Lot 12', '12'), cites('', '')]).toEqual([true, false, false]);
  });
});
