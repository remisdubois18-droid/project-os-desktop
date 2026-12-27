/** Rapport sur tous les projets → document imprimable (D-577) : les nombres, puis un tableau par cadre. Fonction pure. */
import { REPORT_DIM_LABELS, REPORT_MEASURE_DEFS, type ReportDefinition, type ReportMeasure, type ReportRun, type ReportWidget, type ReportWidgetResult } from '../contracts/api/portfolio-reports';
import { formatDateFr } from '../domain/dates';
import { widgetNotes } from '../portfolio/reporting';
import { formatAmount, formatMoney } from '../finance/format';
import type { PrintDocument, PrintTable } from './print-html';

/** Valeur absente écrite dans un document (jamais 0 ni une case vide qui se lirait comme une valeur). */
export const NO_VALUE = '—';

type Counted = Pick<ReportWidget, 'kind' | 'measures' | 'group' | 'split'>;

function cellOf(currency: string) {
  return (v: number | null | undefined, m: ReportMeasure): string => {
    if (v === null || v === undefined) return NO_VALUE;
    const unit = REPORT_MEASURE_DEFS[m].unit;
    return unit === 'amount' ? `${formatMoney(v)} ${currency}` : unit === 'percent' ? `${Math.round(v)} %` : unit === 'days' ? `${formatAmount(v)} j` : formatAmount(v);
  };
}

/** Nombres seuls, réunis en un tableau. */
export function numbersTable(heading: string, list: readonly { w: Counted; r: ReportWidgetResult }[], currency: string): PrintTable {
  const cell = cellOf(currency);
  return { heading, columns: ['Mesure', 'Valeur', 'Remarque'], rows: list.map(({ w, r }) => [r.title, cell(r.totals[0], w.measures[0]!), widgetNotes(r).join(' ') || NO_VALUE]) };
}

/** Un graphique ou un tableau, en valeurs, puis ce qui n'y est pas. */
export function widgetTables(w: Counted, r: ReportWidgetResult, currency: string): PrintTable[] {
  const cell = cellOf(currency);
  return [
    {
      heading: r.title,
      columns: [REPORT_DIM_LABELS[w.group!], ...r.series.map((s) => s.label)],
      rows: [
        ...r.groups.map((g) => [g.label, ...r.series.map((s, i) => cell(g.values[i], s.measure))]),
        ...(w.kind === 'table' && w.split === null && r.groups.length > 1 ? [['Ensemble', ...r.series.map((s, i) => cell(r.totals[i], s.measure))]] : []),
      ],
    },
    ...(widgetNotes(r).length ? [{ heading: `Remarques : ${r.title}`, columns: ['Remarque'], rows: widgetNotes(r).map((n) => [n]) }] : []),
  ];
}

export function reportPrintDocument({ name, definition, run, filters, today, footer }: { name: string; definition: ReportDefinition; run: ReportRun; filters: string[]; today: string; footer: string }): PrintDocument {
  const byId = new Map(run.widgets.map((r) => [r.id, r]));
  const pairs = definition.widgets.flatMap((w) => (byId.has(w.id) ? [{ w, r: byId.get(w.id)! }] : []));
  const numbers = pairs.filter(({ w }) => w.kind === 'number');
  const said = [...filters, ...(definition.includeClosed ? ['Projets clôturés et archivés compris'] : [])];
  return {
    title: name,
    subtitle: `Situation au ${formatDateFr(today)}${said.length ? ` — ${said.join(' ; ')}` : ''}`,
    orientation: 'landscape',
    footer,
    tables: [...(numbers.length ? [numbersTable('En bref', numbers, definition.currency)] : []), ...pairs.filter(({ w }) => w.kind !== 'number').flatMap(({ w, r }) => widgetTables(w, r, definition.currency))],
  };
}
