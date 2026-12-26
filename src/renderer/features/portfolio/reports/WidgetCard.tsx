/** Un cadre de rapport (D-577) : nombre, graphique ou tableau. Un clic sur une valeur filtre la page ; « Voir les lignes » montre d'où elle vient. */
import { REPORT_DIM_LABELS, type ReportWidget, type ReportWidgetResult } from '../../../../core/contracts/api/portfolio-reports';
import { widgetNotes } from '../../../../core/portfolio/reporting';
import { Chart } from '../../../components/chart/Chart';
import { focusNeighbourRow } from '../../../components/gesture-focus';
import { Sign } from '../../../components/icons';
import { Button } from '../../../components/ui';
import { chartHeight, chartModel, valueLabel } from './report-view';

export interface WidgetCardProps {
  widget: ReportWidget;
  result: ReportWidgetResult;
  currency: string;
  /** Aperçu dans une fenêtre : moins de place pour la légende, et pas de lignes à ouvrir. */
  preview?: boolean;
  /** Un clic sur une barre : choisit sa valeur, ou ouvre ses lignes si elle en réunit plusieurs. */
  onPick: (index: number) => void;
  onRows: (group?: string, split?: string) => void;
  /** Gestes de composition ; absents à la lecture. */
  edit?: { first: boolean; last: boolean; onSettings: () => void; onMove: (step: -1 | 1) => void; onRemove: () => void } | undefined;
}

export function WidgetCard({ widget: w, result: r, currency, preview = false, onPick, onRows, edit }: WidgetCardProps) {
  const narrow = preview || !w.wide;
  const measure = w.measures[0]!;
  const value = r.totals[0] ?? null;
  const alert = w.kind === 'number' && value ? (measure === 'blocked' ? 'blocked' : measure === 'late' ? 'late' : undefined) : undefined;
  return (
    <section className={`report-card is-${w.kind}${w.wide ? ' is-wide' : ''}`} aria-label={r.title} data-cadre={w.id}>
      <header>
        <h2>{r.title}</h2>
        {!edit && !preview && w.kind !== 'number' && r.count > 0 && (
          <Button size="sm" variant="ghost" onClick={() => onRows()} aria-label={`Voir les lignes : ${r.title}`}>
            Voir les lignes
          </Button>
        )}
        {edit && (
          <span className="report-card-tools">
            <Button size="sm" onClick={edit.onSettings} aria-label={`Régler ${r.title}`}>
              Régler
            </Button>
            <Button size="sm" variant="ghost" atEdge={edit.first} onClick={() => edit.onMove(-1)} aria-label={`Avancer ${r.title}`} title="Avancer">
              ←
            </Button>
            <Button size="sm" variant="ghost" atEdge={edit.last} onClick={() => edit.onMove(1)} aria-label={`Reculer ${r.title}`} title="Reculer">
              →
            </Button>
            <Button size="sm" variant="ghost" onClick={(e) => { focusNeighbourRow(e.currentTarget, '[data-remove]', '.report-card'); edit.onRemove(); }} data-remove="" aria-label={`Retirer ${r.title}`}>
              Retirer
            </Button>
          </span>
        )}
      </header>
      {w.kind === 'number' ? (
        <button type="button" className="report-number" data-alerte={alert} disabled={r.count === 0} onClick={() => onRows()} aria-label={`${r.title} : ${valueLabel(value, measure, currency)}. Voir les lignes`}>
          {alert === 'blocked' && <Sign kind="blocked" />}
          {valueLabel(value, measure, currency)}
        </button>
      ) : r.groups.length === 0 ? (
        <p className="muted">Rien à montrer avec ces choix.</p>
      ) : w.kind === 'table' ? (
        <WidgetTable widget={w} result={r} currency={currency} onRows={onRows} />
      ) : (
        <Chart name={`rapport-${w.id}`} height={chartHeight(w, r, narrow)} model={chartModel(w, r, currency, narrow)} onSelect={onPick} />
      )}
      {widgetNotes(r).map((n) => (
        <p key={n} className="report-note">
          {n}
        </p>
      ))}
    </section>
  );
}

function WidgetTable({ widget: w, result: r, currency, onRows }: Pick<WidgetCardProps, 'widget' | 'result' | 'currency' | 'onRows'>) {
  return (
    <div className="table-wrap">
      <table className="table" aria-label={r.title}>
        <thead>
          <tr>
            <th scope="col">{REPORT_DIM_LABELS[w.group!]}</th>
            {r.series.map((s) => (
              <th key={s.key} scope="col" className="report-num">
                {s.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {r.groups.map((g) => (
            <tr key={g.key}>
              <th scope="row">
                <button type="button" className="link-button" onClick={() => onRows(g.key)}>
                  {g.label}
                </button>
              </th>
              {r.series.map((s, i) => (
                <td key={s.key} className="report-num" data-alerte={(s.key === 'blocked' || s.key === 'late') && g.values[i] ? s.key : undefined}>
                  {valueLabel(g.values[i], s.measure, currency)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {w.split === null && r.groups.length > 1 && (
          <tfoot>
            <tr>
              <th scope="row">Ensemble</th>
              {r.totals.map((t, i) => (
                <td key={i} className="report-num">
                  {valueLabel(t, r.series[i]!.measure, currency)}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
