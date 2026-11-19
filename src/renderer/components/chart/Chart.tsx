/**
 * Enveloppe commune des graphiques (BAO-6, règle CH-12 : une seule). Reçoit un modèle neutre (`model.ts`), jamais une
 * option ECharts : les écrans ne connaissent pas la bibliothèque. Du même modèle sortent :
 * - le dessin (SVG, ECharts chargé à la demande par `loader.ts`, couleurs du thème relues à chaque changement de thème) ;
 * - un nom accessible court et une phrase de synthèse en français, écrits par le produit ;
 * - un tableau équivalent (`<table>` avec légende et en-têtes), dans le repli « Voir les données du graphique », ouvert
 *   à l'impression (`chart.css`).
 * Pendant le chargement, le tableau est déjà là ; en cas d'échec, un message simple et le tableau ouvert, jamais un vide.
 * Le dessin se fait dans un effet : le rendu serveur (`react-dom/server`, essais) produit tableau et description seuls.
 */
import { useEffect, useId, useRef, useState, type Ref } from 'react';
import { subscribeTheme } from '../../shell/theme';
import { documentChartColors } from './colors';
import { loadChartFactory } from './loader';
import { ariaLabel, describe, hasNotes, tableRows, valueText, type ChartModel } from './model';
import { buildOption } from './option';
import './chart.css';

export type ChartStatus = 'loading' | 'ready' | 'failed';

export const CHART_FAILED_TEXT = 'Le graphique n’a pas pu s’afficher ; les données sont dans le tableau.';

/** Tableau équivalent du graphique. */
export function ChartTable({ model, open }: { model: ChartModel; open?: boolean }) {
  const rows = tableRows(model);
  const notes = hasNotes(model);
  return (
    <details className="chart-data" open={open || undefined}>
      <summary>Voir les données du graphique</summary>
      <div className="table-wrap">
        <table className="table chart-table">
          <caption>{model.title}</caption>
          <thead>
            <tr>
              <th scope="col">{model.categoryHeader}</th>
              {model.series.map((s) => (
                <th scope="col" key={s.key} className="chart-num">
                  {s.label}
                </th>
              ))}
              {notes && <th scope="col">Remarque</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <th scope="row">{r.label}</th>
                {r.cells.map((c, k) => (
                  <td key={k} className="chart-num">
                    {c}
                  </td>
                ))}
                {notes && <td>{r.note ?? '—'}</td>}
              </tr>
            ))}
          </tbody>
          {model.marker && (
            <tfoot>
              <tr>
                <th scope="row">{model.marker.label}</th>
                <td className="chart-num" colSpan={model.series.length + (notes ? 1 : 0)}>
                  {valueText(model.unit, model.marker.value)}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </details>
  );
}

/** Présentation sans effet (rendu serveur, essais) : zone du dessin, description, message d'état, tableau. */
export function ChartView({ model, name, status, height, compact, canvasRef }: { model: ChartModel; name: string; status: ChartStatus; height: number; compact?: boolean; canvasRef?: Ref<HTMLDivElement> }) {
  const descId = useId();
  const empty = model.categories.length === 0;
  return (
    <figure className={`chart${compact ? ' chart-compact' : ''}`} data-chart={name} data-chart-status={status}>
      {!empty && status !== 'failed' && <div className="chart-canvas" role="img" aria-label={ariaLabel(model)} aria-describedby={descId} ref={canvasRef} style={{ height }} data-chart-canvas="" />}
      <p id={descId} className="sr-only" data-chart-description="">
        {describe(model)}
      </p>
      {status === 'failed' && (
        <p className="chart-status muted small" role="status">
          {CHART_FAILED_TEXT}
        </p>
      )}
      {!empty && <ChartTable model={model} open={status === 'failed'} />}
    </figure>
  );
}

export interface ChartProps {
  model: ChartModel;
  /** Nom du graphique (`data-chart`), propre à chaque écran. */
  name: string;
  height: number;
  compact?: boolean;
  /** Clic sur une barre : rang de la catégorie. Le même geste existe toujours ailleurs au clavier. */
  onSelect?: (index: number) => void;
}

export function Chart({ model, name, height, compact = false, onSelect }: ChartProps) {
  const [status, setStatus] = useState<ChartStatus>('loading');
  const canvas = useRef<HTMLDivElement>(null);
  const modelRef = useRef(model);
  modelRef.current = model;
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  const handle = useRef<{ draw: () => void; dispose: () => void } | null>(null);
  const empty = model.categories.length === 0;

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let disposed = false;
    let stop = () => {};
    loadChartFactory().then(
      (create) => {
        if (disposed) return;
        const chart = create(el);
        const draw = () => chart.draw(buildOption(modelRef.current, documentChartColors(), { compact }));
        draw();
        chart.onClick((i) => selectRef.current?.(i));
        const unsubscribe = subscribeTheme(draw);
        const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => chart.resize()) : null;
        observer?.observe(el);
        const print = typeof matchMedia === 'function' ? matchMedia('print') : null;
        const onPrint = () => chart.resize();
        print?.addEventListener('change', onPrint);
        stop = () => {
          unsubscribe();
          observer?.disconnect();
          print?.removeEventListener('change', onPrint);
          chart.dispose();
        };
        handle.current = { draw, dispose: stop };
        setStatus('ready');
      },
      () => {
        if (!disposed) setStatus('failed');
      },
    );
    return () => {
      disposed = true;
      handle.current = null;
      stop();
    };
  }, [compact, empty]);

  // Données changées (recherche, filtres, nouvelles valeurs) : nouveau dessin, sans recharger.
  const key = JSON.stringify(model);
  useEffect(() => {
    handle.current?.draw();
  }, [key]);

  return <ChartView model={model} name={name} status={status} height={height} compact={compact} canvasRef={canvas} />;
}
