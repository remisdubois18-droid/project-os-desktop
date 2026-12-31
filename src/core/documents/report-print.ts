/** Rapport sur tous les projets → document imprimable (D-577) : les nombres, puis un tableau par cadre. Fonction pure. */
import { placeLabel, type ReportDefinition, type ReportRun, type ReportWidget, type ReportWidgetResult } from '../contracts/api/portfolio-reports';
import { formatDateFr } from '../domain/dates';
import { widgetNotes } from '../portfolio/reporting';
import { seriesText } from '../portfolio/chart-look';
import type { PrintDocument, PrintTable } from './print-html';

/** Valeur absente écrite dans un document (jamais 0 ni une case vide qui se lirait comme une valeur). */
export const NO_VALUE = '—';

type Counted = Pick<ReportWidget, 'kind' | 'measures' | 'group' | 'split' | 'period'>;

/** Nombres seuls, réunis en un tableau. */
export function numbersTable(heading: string, list: readonly { w: Counted; r: ReportWidgetResult }[], currency: string): PrintTable {
  return { heading, columns: ['Mesure', 'Valeur', 'Remarque'], rows: list.map(({ r }) => [r.title, seriesText(r.totals[0], r.series[0]!, currency), widgetNotes(r).join(' ') || NO_VALUE]) };
}

/** Un graphique ou un tableau, en valeurs, puis ce qui n'y est pas. */
export function widgetTables(w: Counted, r: ReportWidgetResult, currency: string): PrintTable[] {
  // Un tableau détaillé finit par le total de chaque rangée (D-1538).
  const summed = w.kind === 'table' && r.seriesTotals !== undefined;
  return [
    {
      heading: r.title,
      columns: [placeLabel(w.group!, { period: w.period, fields: r.fields }), ...r.series.map((s) => s.label), ...(summed ? ['Ensemble'] : [])],
      rows: [
        ...r.groups.map((g) => [g.label, ...r.series.map((s, i) => seriesText(g.values[i], s, currency)), ...(summed ? [seriesText(g.total, r.series[0]!, currency)] : [])]),
        ...(w.kind === 'table' && r.groups.length > 1 ? [['Ensemble', ...r.series.map((s, i) => seriesText((r.seriesTotals ?? r.totals)[i], s, currency)), ...(summed ? [seriesText(r.totals[0], r.series[0]!, currency)] : [])]] : []),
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
