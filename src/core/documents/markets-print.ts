/** Marchés de tous les projets → document imprimable (D-787), dans l'ordre de l'écran. Fonction pure. */
import { formatDateFr } from '../domain/dates';
import { plural } from '../domain/text';
import { formatMoney } from '../finance/format';
import type { SupplierDirectory } from '../suppliers';
import { marketTotals, type MarketRow } from '../suppliers/markets';
import { NO_VALUE } from './dashboard-print';
import type { PrintDocument } from './print-html';
import type { PrintWorkbookCell, PrintWorkbookTyped } from './print-workbook';

export interface MarketsPrintLine {
  project: { id: string; name: string };
  currency: string;
  contract: MarketRow;
}

/** Chaque montant porte la devise de son projet dans son format (D-1414) ; la colonne « Devise » reste, pour filtrer et additionner sans se tromper. */
export function marketsPrintDocument({ lines, directory, today, footer }: { lines: readonly MarketsPrintLine[]; directory: SupplierDirectory; today: string; footer: string }): { doc: PrintDocument; typed: PrintWorkbookTyped } {
  const amounts = (c: MarketRow) => [c.current, c.ordered, c.invoiced, c.remaining];
  const amount = (value: number | null, currency: string): PrintWorkbookCell | null => (value === null ? null : { kind: 'amount', value, currency });
  const date = (value: string | null): PrintWorkbookCell | null => (value === null ? null : { kind: 'date', value });
  const totals = marketTotals(lines);
  return {
    doc: {
      title: 'Marchés de tous les projets',
      subtitle: `Situation au ${formatDateFr(today)} — ${plural(lines.length, 'marché affiché', 'marchés affichés')}, ${plural(new Set(lines.map((l) => l.project.id)).size, 'projet', 'projets')}`,
      orientation: 'landscape',
      footer,
      tables: [
        {
          columns: ['Projet', 'Réf.', 'Marché', 'Fournisseur', 'Statut', 'Montant actuel', 'Commandé', 'Facturé', 'Reste', 'Devise', 'Fin', 'Préavis', 'Alertes'],
          rows: lines.map(({ project, currency, contract: c }) => [
            project.name,
            c.ref,
            c.title,
            c.supplier === null ? NO_VALUE : (directory.find(c.supplier)?.name ?? c.supplier),
            c.stateLabel ?? NO_VALUE,
            ...amounts(c).map((v) => (v === null ? NO_VALUE : formatMoney(v))),
            currency,
            c.end ? formatDateFr(c.end) : NO_VALUE,
            c.noticeDeadline ? formatDateFr(c.noticeDeadline) : NO_VALUE,
            String(c.alerts),
          ]),
        },
        {
          heading: 'Totaux, sans les marchés annulés',
          columns: ['Devise', 'Montant actuel', 'Commandé', 'Facturé'],
          rows: totals.map((t) => [t.currency, formatMoney(t.current), formatMoney(t.ordered), formatMoney(t.invoiced)]),
        },
      ],
    },
    typed: {
      currency: '',
      tables: [
        lines.map(({ contract: c, currency }) => [null, null, null, null, null, ...amounts(c).map((v) => amount(v, currency)), null, date(c.end), date(c.noticeDeadline), { kind: 'number', value: c.alerts }]),
        totals.map((t) => [null, amount(t.current, t.currency), amount(t.ordered, t.currency), amount(t.invoiced, t.currency)]),
      ],
    },
  };
}
