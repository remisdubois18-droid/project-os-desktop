/** AR-05 — « Paiement des factures » : chaque somme dans sa base, et toutes les factures dès que la méthode suit les paiements. */
import { expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import { procurementList } from '../../src/core/documents/project-lists-print';
import { phasesMethod } from '../../src/core/methods/builtin';
import { computeProcurement, PAYMENTS_FIELD, resolveProcurementConfig } from '../../src/core/procurement';
import { PROJECT_VAT, vatOf } from '../../src/core/vat';

let n = 0;
const invoice = (fields: FieldValues, state = 'bon_a_payer'): Item => {
  n += 1;
  return { id: `f${n}`, projectId: 'p', typeKey: 'facture', ref: `FA-${n}`, title: `Facture ${n}`, state, fields, phase: null, rev: 1, deletedAt: null } as unknown as Item;
};
const vat = vatOf({ [PROJECT_VAT.tracked]: 'ht', [PROJECT_VAT.entered]: 'ht', [PROJECT_VAT.rate]: 20 });

it('le reste à payer est en TTC dans le classeur comme dans le PDF ; une facture sans échéance y figure', () => {
  const items = [invoice({ montant: 7000, retenue_garantie: 500, [PAYMENTS_FIELD]: '2026-11-02 : 4166.6667 (5000 TTC)' }), invoice({ montant: 100 }), invoice({ montant: 9 }, 'annulee')];
  const list = procurementList(computeProcurement(phasesMethod, resolveProcurementConfig(phasesMethod), items, '2026-12-30', undefined, vat));
  const at = list.tables.findIndex((t) => t.heading === 'Paiement des factures');
  const { columns, rows } = list.tables[at]!;
  expect(rows.map((r) => r[0])).toEqual(['FA-1', 'FA-2']);
  const cell = (row: number, column: string) => [rows[row]![columns.indexOf(column)]!.replace(/\s/g, ' '), list.typed[at]![row]![columns.indexOf(column)]];
  expect(cell(0, 'Compté')).toEqual(['7 000,00 € HT', { kind: 'amount', value: 7000, currency: '€ HT' }]);
  expect(cell(0, 'Retenue de garantie')).toEqual(['600,00 € TTC', { kind: 'amount', value: 600, currency: '€ TTC' }]);
  expect(cell(0, 'À payer')).toEqual(['7 800,00 € TTC', { kind: 'amount', value: 7800, currency: '€ TTC' }]);
  expect(cell(0, 'Déjà payé en partie')).toEqual(['5 000,00 € TTC', { kind: 'amount', value: 5000, currency: '€ TTC' }]);
  expect([cell(1, 'À payer'), cell(1, 'Retenue de garantie')]).toEqual([['120,00 € TTC', { kind: 'amount', value: 120, currency: '€ TTC' }], ['', null]]);
});
