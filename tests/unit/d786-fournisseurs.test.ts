/** D-786 et D-787 : retrouver la fiche d'un nom, réunir deux fiches, et ce que la page garde des achats d'un projet. Calculs purs. */
import { describe, expect, it } from 'vitest';
import type { ProcurementSummary } from '../../src/core/contracts/api/procurement';
import { suppliersParams, type SupplierCard } from '../../src/core/contracts/api/suppliers';
import { marketsPrintDocument } from '../../src/core/documents/markets-print';
import { printWorkbook } from '../../src/core/documents/print-workbook';
import { cleanOtherNames, mergedSupplier, SupplierDirectory, supplierTwins } from '../../src/core/suppliers';
import { marketTotals, projectMarkets, supplierLines, type MarketProject } from '../../src/core/suppliers/markets';

const fiche = (id: string, name: string, more: Partial<SupplierCard> = {}): SupplierCard => ({ id, name, otherNames: [], contact: '', phone: '', email: '', address: '', notes: '', rev: 1, ...more });

describe('D-786, retrouver une fiche par son nom', () => {
  it('ni la casse, ni les accents, ni les blancs ne comptent ; le nom passe avant une autre écriture', () => {
    const d = new SupplierDirectory([fiche('b', 'Électro Nord', { otherNames: ['E. Nord'] }), fiche('a', 'Sud Réseaux', { otherNames: ['ELECTRO NORD'] })]);
    expect(d.find('  electro   NORD ')?.id).toBe('b');
    expect(d.find('e. nord')?.id).toBe('b');
    expect(d.find('Électro')).toBeNull();
    expect(d.find('')).toBeNull();
    expect(d.isDouble('a') && d.isDouble('b')).toBe(true);
  });
  it('les fiches de même nom sont groupées, triées par identifiant, pour en proposer la réunion (EQ-11)', () => {
    const groups = supplierTwins([fiche('b', 'Deux'), fiche('a', 'DEUX'), fiche('c', 'Trois'), fiche('d', 'Un')]);
    expect(groups.map((g) => g.map((c) => c.id))).toEqual([['a', 'b']]);
    // Collision par une autre écriture : « Deux » est le nom de l'une et une autre écriture de l'autre (cas des réunions croisées).
    const croise = supplierTwins([fiche('a', 'Deux', { otherNames: ['Trois'] }), fiche('b', 'Un', { otherNames: ['Deux'] })]);
    expect(croise.map((g) => g.map((c) => c.id))).toEqual([['a', 'b']]);
    // Un seul nom, ou des noms distincts : rien à réunir.
    expect(supplierTwins([fiche('a', 'Un'), fiche('b', 'Deux')])).toEqual([]);
  });
  it('deux fiches du même nom : la même est choisie quel que soit l’ordre', () => {
    const [a, b] = [fiche('a', 'Nord'), fiche('b', 'nord')];
    expect(new SupplierDirectory([a, b]).find('Nord')?.id).toBe(new SupplierDirectory([b, a]).find('Nord')?.id);
  });
  it('les autres écritures n’ont ni doublon, ni le nom de la fiche', () => {
    expect(cleanOtherNames('Nord', [' nord', 'Le  Nord ', 'LE NORD', '', 'N.'])).toEqual(['Le Nord', 'N.']);
  });
  it('réunir : ce qui manque est repris, ce qui est déjà rempli reste et se dit perdu', () => {
    const { card, lost } = mergedSupplier(fiche('a', 'Nord', { phone: '01' }), fiche('b', 'Nord SA', { phone: '02', email: 'n@exemple.fr', otherNames: ['NSA'] }));
    expect(card).toMatchObject({ id: 'a', name: 'Nord', phone: '01', email: 'n@exemple.fr', otherNames: ['Nord SA', 'NSA'] });
    expect(lost).toEqual(['Téléphone : 02']);
  });
  it('un courriel incomplet et un nom vide sont refusés', () => {
    const valeurs = { name: 'Nord', otherNames: [], contact: '', phone: '', email: '', address: '', notes: '' };
    expect(suppliersParams['suppliers.add'].safeParse(valeurs).success).toBe(true);
    expect(suppliersParams['suppliers.add'].safeParse({ ...valeurs, email: 'contact@' }).success).toBe(false);
    expect(suppliersParams['suppliers.add'].safeParse({ ...valeurs, name: '  ' }).success).toBe(false);
    for (const name of ['\u200b', 'a\u0000b']) expect(suppliersParams['suppliers.add'].safeParse({ ...valeurs, name }).success).toBe(false);
  });
});

it('une facture sans marché compte pour le marché de sa commande, même si elle nomme un autre fournisseur', () => {
  const s = achats();
  const v = s.pieces.find((p) => p.id === 'v1')!;
  const pieces = s.pieces.map((p) => (p === v ? { ...v, previousId: 'c1', supplier: { itemId: null, label: 'Sud' } } : p));
  expect(projectMarkets({ ...s, pieces }).alerts.at(-1)).toMatchObject({ contractId: 'm1', supplier: 'Sud' });
});

/** Un marché de Nord avec une commande passée, une en attente, une annulée, un devis ; une facture sans marché qui suit une commande de Sud. */
function achats(currency = '€'): ProcurementSummary {
  const marche = { id: 'm1', ref: 'MC-1', title: 'Entretien', supplier: { itemId: 'f1', label: 'Nord' }, stateLabel: 'En cours', excluded: false, open: true, number: 'N1', end: '2027-03-31', noticeDeadline: null, current: 1000, ordered: 300, invoiced: 100, remaining: 700 };
  const piece = { excluded: false, pending: false, contractId: null, supplier: null, previousId: null };
  return {
    currency,
    contracts: [marche, { ...marche, id: 'm2', ref: 'MC-2', title: 'Annulé', excluded: true, open: false, supplier: null, current: 5000 }],
    amendments: [{ id: 'a1', ref: 'AV-1', title: 'Avenant', contractId: 'm1' }],
    pieces: [
      { ...piece, id: 'd1', ref: 'DE-1', title: 'Devis', kind: 'quote', contractId: 'm1', net: 900 },
      { ...piece, id: 'c1', ref: 'BC-1', title: 'Commande', kind: 'order', contractId: 'm1', net: 300 },
      { ...piece, id: 'c2', ref: 'BC-2', title: 'En attente', kind: 'order', contractId: 'm1', net: 50, pending: true },
      { ...piece, id: 'c3', ref: 'BC-3', title: 'Annulée', kind: 'order', contractId: 'm1', net: 70, excluded: true },
      { ...piece, id: 'c4', ref: 'BC-4', title: 'Hors marché', kind: 'order', supplier: { itemId: null, label: 'Sud' }, net: 40 },
      { ...piece, id: 'v1', ref: 'FA-1', title: 'Facture', kind: 'invoice', previousId: 'c4', net: 40 },
    ],
    suppliers: [{ id: 'f1', ref: 'FO-1', title: 'Nord', typeKey: 'fournisseur' }, { id: 'f2', ref: 'FO-2', title: 'Est', typeKey: 'fournisseur' }],
    orderLines: [{ id: 'l1', ref: 'LC-1', title: 'Article', orderId: 'c1' }], receipts: [], equipment: [],
    alerts: [
      { level: 'danger', kind: 'x', itemId: 'm1', message: 'Plafond dépassé' },
      { level: 'warning', kind: 'x', itemId: 'l1', message: 'Livraison en retard' },
      { level: 'warning', kind: 'x', itemId: 'v1', message: 'À payer' },
    ],
  } as unknown as ProcurementSummary;
}
const projet = (id: string, name: string, currency?: string): MarketProject => ({ project: { id, name }, markets: projectMarkets(achats(currency)) });

describe('D-787, marchés et fournisseurs de tous les projets', () => {
  it('une alerte remonte à son marché et à son fournisseur, même par une ligne de commande ou une facture sans marché', () => {
    const { contracts, alerts, pieces, suppliers } = projectMarkets(achats());
    expect(alerts.map((a) => [a.item.ref, a.contractId, a.supplier])).toEqual([['MC-1', 'm1', 'Nord'], ['LC-1', 'm1', 'Nord'], ['FA-1', null, 'Sud']]);
    expect(contracts.map((c) => [c.ref, c.alerts, c.danger])).toEqual([['MC-1', 2, true], ['MC-2', 0, false]]);
    // Ni devis, ni commande en attente ou annulée.
    expect(pieces).toEqual([{ kind: 'order', supplier: 'Nord', amount: 300 }, { kind: 'order', supplier: 'Sud', amount: 40 }, { kind: 'invoice', supplier: 'Sud', amount: 40 }]);
    expect(suppliers).toEqual(['Nord', 'Est', 'Sud']);
  });
  it('un fournisseur par ligne, devise par devise, les fiches d’abord', () => {
    const lignes = supplierLines([projet('p1', 'Un'), projet('p2', 'Deux', 'CHF')], [fiche('x', 'NORD'), fiche('y', 'Ouest')]);
    expect(lignes.map((l) => [l.name, l.card?.id ?? null, l.projects.length, l.openContracts, l.alerts])).toEqual([['NORD', 'x', 2, 2, 4], ['Ouest', 'y', 0, 0, 0], ['Est', null, 2, 0, 0], ['Sud', null, 2, 0, 2]]);
    expect(lignes[0]!.amounts).toEqual([{ currency: '€', current: 0, ordered: 300, invoiced: 0 }, { currency: 'CHF', current: 0, ordered: 300, invoiced: 0 }]);
  });
  it('les totaux laissent les marchés annulés, et le fichier garde des nombres, des dates et la devise', () => {
    const lines = [projet('p1', 'Un'), projet('p2', 'Deux', 'CHF')].flatMap(({ project, markets }) => markets.contracts.map((contract) => ({ project, currency: markets.currency, contract })));
    expect(marketTotals(lines).map((t) => [t.currency, t.current])).toEqual([['€', 1000], ['CHF', 1000]]);
    const { doc, typed } = marketsPrintDocument({ lines, directory: new SupplierDirectory([fiche('x', 'NORD')]), today: '2027-01-10', footer: '' });
    expect(doc.tables[0]!.rows[0]).toEqual(['Un', 'MC-1', 'Entretien', 'NORD', 'En cours', '1 000,00', '300,00', '100,00', '700,00', '€', '31/03/2027', '—', '2'].map((v) => (v === '1 000,00' ? expect.stringMatching(/^1\s000,00$/) : v)));
    expect(typed.tables[0]![0]![5]).toEqual({ kind: 'amount', value: 1000, currency: '€' });
    expect(typed.tables[1]!.map((r) => r![1])).toEqual([{ kind: 'amount', value: 1000, currency: '€' }, { kind: 'amount', value: 1000, currency: 'CHF' }]);
    expect(typed.tables[0]![0]![10]).toEqual({ kind: 'date', value: '2027-03-31' });
    for (const [i, t] of doc.tables.entries()) for (const [j, row] of t.rows.entries()) expect(typed.tables[i]![j]).toHaveLength(row.length);
  });
  it('le classeur affiche chaque montant avec sa devise, dans une colonne assez large (D-1414)', () => {
    const lines = [projet('p1', 'Un', '€ HT'), projet('p2', 'Deux', 'CHF')].flatMap(({ project, markets }) => markets.contracts.map((contract) => ({ project, currency: markets.currency, contract: { ...contract, current: 1234567.5 } })));
    const { doc, typed } = marketsPrintDocument({ lines, directory: new SupplierDirectory([]), today: '2027-01-10', footer: '' });
    const part = (name: string) => printWorkbook(doc, undefined, typed).parts.find((x) => x.name === name)!.text;
    const formats = [...part('xl/styles.xml').matchAll(/<numFmt numFmtId="(\d+)" formatCode="([^"]+)"/g)].map((m) => m[2]);
    expect(formats).toEqual(expect.arrayContaining(['#,##0.00\\ &quot;€ HT&quot;', '#,##0.00\\ &quot;CHF&quot;']));
    const width = Number(/<col min="6" max="6" width="([\d.]+)"/.exec(part('xl/worksheets/sheet1.xml'))![1]);
    expect(width).toBeGreaterThanOrEqual('1 234 567,50 € HT'.length);
  });
});
