/** D-1223 (AR-05, AR-10, AR-11) — nombres écrits à la main, paiements lus dans l'historique, devise de chaque montant dans un classeur. */
import { describe, expect, it } from 'vitest';
import type { HistoryEvent, MethodVersionRecord } from '../../src/core/contracts/entities';
import { findType } from '../../src/core/domain/method-model';
import { historyValue, toolFieldDef } from '../../src/core/domain/tool-fields';
import { printWorkbook } from '../../src/core/documents/print-workbook';
import { phasesMethod } from '../../src/core/methods/builtin';
import { LAST_PAYMENT_FIELD, PAYMENTS_FIELD } from '../../src/core/procurement';
import { paymentsShown } from '../../src/core/procurement/payments';
import { readNumber, unreadable, writtenNumber } from '../../src/renderer/components/number-text';
import { describeItemEvent } from '../../src/renderer/features/projects/history-text';

const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');

describe('un nombre écrit à la main', () => {
  it('se lit comme dans un devis ou un tableur', () => {
    for (const text of ['1250,50', '1250.50', '1 250,50', '1\u202f250,50', '1\u00a0250,50 €', '1.250,50', '1,250.50', ' 1250,5 ']) expect([text, readNumber(text)]).toEqual([text, 1250.5]);
    // Écritures à la main et textes copiés : rien après ou avant la virgule, espace fine.
    expect([',5', '-.5', '5,', '1 250,', '1\u2009250,50', '5, €'].map(readNumber)).toEqual([0.5, -0.5, 5, 1250, 1250.5, 5]);
    expect([readNumber('−80'), readNumber('-80,5'), readNumber('0')]).toEqual([-80, -80.5, 0]);
  });
  it('ce qui n’en est pas un attend ; une case vide n’est pas une erreur', () => {
    for (const text of ['beaucoup', '12 5', '1 2500', '20 %', '1,2,3', ',', '1250 TTC', '5,,']) expect([text, readNumber(text), unreadable(text)]).toEqual([text, null, true]);
    expect([readNumber('  '), unreadable('  ')]).toEqual([null, false]);
  });
  it('la valeur proposée se relit', () => {
    for (const n of [1250.5, 0.07, 83.375, -80]) expect(readNumber(writtenNumber(n))).toBe(n);
  });
});

describe('paiements dans l’historique', () => {
  it('dates et sommes, en TTC quand la somme l’est ; un texte étranger reste tel quel', () => {
    expect(plain(paymentsShown('2026-12-30 : 1833.3333 (2200 TTC)\n2027-01-15 : 500'))).toBe('30/12/2026 : 2 200,00 TTC, 15/01/2027 : 500,00');
    expect(paymentsShown('virement reçu')).toBe('virement reçu');
    expect(paymentsShown('2026-12-30 : 500\nvirement reçu')).toBe('2026-12-30 : 500\nvirement reçu');
    expect(historyValue(toolFieldDef(LAST_PAYMENT_FIELD), '2026-12-30 : 500')).toBe('30/12/2026 : 500,00');
    expect(historyValue({ key: 'note', label: 'Note', type: 'text' }, '2026-12-30 : 500')).toBe('2026-12-30 : 500');
  });
  it('la fiche les dit ainsi', () => {
    const ev = { id: 'e', action: 'updated', entityKind: 'item', entityId: 'i', changes: [{ field: `fields.${PAYMENTS_FIELD}`, before: null, after: '2026-12-30 : 1833.3333 (2200 TTC)' }], data: null } as unknown as HistoryEvent;
    const method = { definition: phasesMethod } as unknown as MethodVersionRecord;
    expect(plain(describeItemEvent(ev, findType(phasesMethod, 'facture'), method, 'facture'))).toBe('Paiements partiels : (vide) → 30/12/2026 : 2 200,00 TTC');
  });
});

describe('classeur : chaque montant dans sa devise', () => {
  const doc = { title: 'Achats', footer: 'f', tables: [{ columns: ['A', 'B', 'C'], rows: [['1', '2', '3'], ['4', '5', '6']] }] };
  const amount = (value: number, currency?: string) => ({ kind: 'amount' as const, value, ...(currency === undefined ? {} : { currency }) });
  const parts = (rows: Parameters<typeof printWorkbook>[2]) => Object.fromEntries(printWorkbook(doc as never, 'Achats', rows).parts.map((p) => [p.name, p.text]));
  it('HT et TTC dans la même feuille', () => {
    const p = parts({ currency: '€ HT', tables: [[[amount(1, '€ HT'), amount(2, '€ TTC'), amount(3)], [amount(4, 'CHF'), amount(5, '€ TTC'), { kind: 'date', value: '2026-12-30' }]]] });
    const styles = p['xl/styles.xml']!;
    const formats = [...styles.matchAll(/numFmtId="(\d+)" formatCode="([^"]*)"/g)].map((m) => [m[1], m[2]!.replaceAll('&quot;', '"')]);
    expect(formats).toEqual([['164', '#,##0.00\\ "€ HT"'], ['165', 'dd/mm/yyyy'], ['166', '#,##0.00\\ "€ TTC"'], ['167', '#,##0.00\\ "CHF"']]);
    const xfs = [...styles.slice(styles.indexOf('<cellXfs')).matchAll(/<xf numFmtId="(\d+)"/g)].map((m) => m[1]);
    const sheet = p['xl/worksheets/sheet1.xml']!;
    const formatOf = (ref: string) => xfs[Number(new RegExp(`<c r="${ref}" s="(\\d+)"`).exec(sheet)![1])];
    expect(['A4', 'B4', 'C4', 'A5', 'B5', 'C5'].map(formatOf)).toEqual(['164', '166', '164', '167', '166', '165']);
    expect(styles).toContain('<numFmts count="4">');
    expect(styles).toContain('<cellXfs count="6">');
  });
  it('une seule devise : le classeur d’avant, à l’octet', () => {
    const table = (currency?: string) => parts({ currency: '€', tables: [[[amount(1, currency), amount(2, currency), null], []]] });
    expect(table('€')).toEqual(table());
    expect(table()['xl/styles.xml']).toContain('<cellXfs count="4">');
  });
});
