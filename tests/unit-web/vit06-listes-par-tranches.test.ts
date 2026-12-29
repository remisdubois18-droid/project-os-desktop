/** VIT-06 (D-1122) : une longue liste d'un écran de suivi ne dessine que sa première tranche ; les alertes d'achats se rangent par sujet. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import type { ProcurementAlert } from '../../src/core/contracts/api/procurement';
import { MoreRow, useSliced } from '../../src/renderer/components/slice-row';
import { SLICE } from '../../src/renderer/components/slices';
import { ALERTS_IN_A_ROW, ProcurementAlerts, alertGroups } from '../../src/renderer/features/procurement/ProcurementAlerts';

function Table({ n }: { n: number }) {
  const cut = useSliced()(Array.from({ length: n }, (_, i) => i));
  return createElement('table', null, createElement('tbody', null, ...cut.shown.map((i) => createElement('tr', { key: i, 'data-row': i })), createElement(MoreRow, { slice: cut, what: 'lignes', span: 1 })));
}
const html = (n: number) => renderToStaticMarkup(createElement(Table, { n }));
const rows = (s: string) => s.match(/data-row=/g)?.length ?? 0;

it('jusqu’à une tranche, tout est dessiné et rien n’est proposé', () => {
  expect(rows(html(SLICE))).toBe(SLICE);
  expect(html(SLICE)).not.toContain('Afficher plus');
});
it('au-delà, la première tranche et le nombre exact de lignes restantes', () => {
  expect(rows(html(SLICE + 37))).toBe(SLICE);
  expect(html(SLICE + 37)).toContain('Afficher plus de lignes (37 restantes)');
});

const alerts = (n: number, kind: ProcurementAlert['kind'], level: ProcurementAlert['level'] = 'warning'): ProcurementAlert[] =>
  Array.from({ length: n }, (_, i) => ({ level, kind, itemId: `${kind}-${i}`, message: `${kind} ${i}` }));
const screen = (list: ProcurementAlert[]) => renderToStaticMarkup(createElement(ProcurementAlerts, { alerts: list, openItem: () => undefined }));

it('peu d’alertes : la liste entière, chacune avec sa fiche', () => {
  const out = screen(alerts(ALERTS_IN_A_ROW, 'delivery_late'));
  expect(out.match(/Ouvrir la fiche/g)).toHaveLength(ALERTS_IN_A_ROW);
  expect(out).not.toContain('<details');
});
it('beaucoup d’alertes : un compte par sujet, les plus graves d’abord, aucune ligne dessinée d’avance', () => {
  const list = [...alerts(1102, 'delivery_late'), ...alerts(40, 'without_order'), ...alerts(3, 'payment_late', 'danger'), ...alerts(2, 'payment_late')];
  expect(alertGroups(list).map((g) => [g.level, g.label, g.alerts.length])).toEqual([
    ['danger', 'Paiement en retard', 3],
    ['warning', 'Livraison en retard', 1102],
    ['warning', 'Facture sans commande', 40],
    ['warning', 'Paiement en retard', 2],
  ]);
  const out = screen(list);
  expect(out).toContain('Livraison en retard (1102)');
  expect(out).not.toContain('Ouvrir la fiche');
});
