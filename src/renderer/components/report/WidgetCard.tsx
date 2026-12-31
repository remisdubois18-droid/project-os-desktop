/** Un cadre composé (D-577, D-699) : nombre, graphique ou tableau, dans un rapport ou au tableau de bord d'un projet. « Voir les lignes » montre d'où vient une valeur. */
import { placeLabel, type ProjectChart, type ReportWidgetResult } from '../../../core/contracts/api/portfolio-reports';
import { seriesText } from '../../../core/portfolio/chart-look';
import { widgetNotes } from '../../../core/portfolio/reporting';
import { Chart } from '../chart/Chart';
import { Sign } from '../icons';
import { Button } from '../ui';
import { chartHeight, chartModel } from './report-view';
import './report.css';

export interface WidgetCardProps {
  widget: ProjectChart;
  result: ReportWidgetResult;
  currency: string;
  /** Aperçu dans une fenêtre : pas de lignes à ouvrir. */
  preview?: boolean;
  /** Encart large : la légende tient sur moins de lignes. */
  wide?: boolean;
  /** Hauteur laissée au contenu quand la personne a fixé celle de l'encart ; le graphique la remplit. */
  room?: number | null;
  /** Un clic sur une barre : choisit sa valeur, ou ouvre ses lignes si elle en réunit plusieurs. */
  onPick: (index: number) => void;
  /** Absent : la valeur ne vient pas de lignes que l'on puisse montrer (budget du projet). */
  onRows?: ((group?: string, split?: string) => void) | undefined;
}

/** Titre, marges et « Voir les données du graphique », puis chaque remarque sous le dessin. */
const HEAD = 100;
const NOTE = 28;

export function WidgetCard({ widget: w, result: r, currency, preview = false, wide = false, room = null, onPick, onRows }: WidgetCardProps) {
  const measure = w.measures[0]!;
  const value = r.totals[0] ?? null;
  const alert = w.kind === 'number' && value ? (measure === 'blocked' ? 'blocked' : measure === 'late' ? 'late' : undefined) : undefined;
  const notes = widgetNotes(r);
  const said = w.kind === 'number' ? seriesText(value, r.series[0]!, currency) : '';
  const height = room === null ? chartHeight(w, r, !wide) : Math.max(120, room - HEAD - notes.length * NOTE);
  return (
    <section className={`report-card is-${w.kind}`} aria-label={r.title} data-cadre={w.id}>
      <header>
        <h2>{r.title}</h2>
        {!preview && onRows && w.kind !== 'number' && r.count > 0 && (
          <Button size="sm" variant="ghost" onClick={() => onRows()} aria-label={`Voir les lignes : ${r.title}`}>
            Voir les lignes
          </Button>
        )}
      </header>
      {w.kind === 'number' ? (
        <button type="button" className="report-number" data-alerte={alert} disabled={r.count === 0 || !onRows} onClick={() => onRows?.()} aria-label={`${r.title} : ${said}${onRows ? '. Voir les lignes' : ''}`}>
          {alert === 'blocked' && <Sign kind="blocked" />}
          {said}
        </button>
      ) : r.groups.length === 0 ? (
        <p className="muted">Rien à montrer avec ces choix.</p>
      ) : w.kind === 'table' ? (
        <WidgetTable widget={w} result={r} currency={currency} onRows={onRows} />
      ) : (
        <Chart name={`rapport-${w.id}`} height={height} model={chartModel(w, r, currency, !wide)} onSelect={onPick} />
      )}
      {notes.map((n) => (
        <p key={n} className="report-note">
          {n}
        </p>
      ))}
    </section>
  );
}

function WidgetTable({ widget: w, result: r, currency, onRows }: Pick<WidgetCardProps, 'widget' | 'result' | 'currency' | 'onRows'>) {
  const summed = r.seriesTotals !== undefined;
  return (
    <div className="table-wrap">
      <table className="table" aria-label={r.title}>
        <thead>
          <tr>
            <th scope="col">{placeLabel(w.group!, { period: w.period, fields: r.fields })}</th>
            {r.series.map((s) => (
              <th key={s.key} scope="col" className="report-num">
                {s.label}
              </th>
            ))}
            {summed && (
              <th scope="col" className="report-num">
                Ensemble
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {r.groups.map((g) => (
            <tr key={g.key}>
              <th scope="row">
                <button type="button" className="link-button" disabled={!onRows} onClick={() => onRows?.(g.key)}>
                  {g.label}
                </button>
              </th>
              {r.series.map((s, i) => (
                <td key={s.key} className="report-num" data-alerte={(s.key === 'blocked' || s.key === 'late') && g.values[i] ? s.key : undefined}>
                  {seriesText(g.values[i], s, currency)}
                </td>
              ))}
              {summed && <td className="report-num report-total">{seriesText(g.total, r.series[0]!, currency)}</td>}
            </tr>
          ))}
        </tbody>
        {r.groups.length > 1 && (
          <tfoot>
            <tr>
              <th scope="row">Ensemble</th>
              {(r.seriesTotals ?? r.totals).map((t, i) => (
                <td key={i} className="report-num">
                  {seriesText(t, r.series[i]!, currency)}
                </td>
              ))}
              {summed && <td className="report-num">{seriesText(r.totals[0], r.series[0]!, currency)}</td>}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
