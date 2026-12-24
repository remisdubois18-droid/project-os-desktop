/**
 * Enveloppe commune des graphiques (BAO-6, règle CH-12 : une seule). Reçoit un modèle neutre (`model.ts`), jamais une
 * option ECharts : les écrans ne connaissent pas la bibliothèque. Du même modèle sortent :
 * - le dessin (SVG, ECharts chargé à la demande par `loader.ts`, couleurs du thème relues à chaque changement de thème) ;
 * - un nom accessible court et une phrase de synthèse en français, écrits par le produit ;
 * - un tableau équivalent (`<table>` avec légende et en-têtes), dans le repli « Voir les données du graphique », ouvert
 *   à l'impression (`chart.css`).
 * Pendant le chargement, le tableau est déjà là ; en cas d'échec (chargement, création, dessin, redessin au changement de
 * thème ou de données, clic), un message simple et le tableau ouvert, jamais un vide ni un « chargement » sans fin.
 * Le dessin se fait dans un effet : le rendu serveur (`react-dom/server`, essais) produit tableau et description seuls.
 */
import { useEffect, useId, useRef, useState, type Ref } from 'react';
import { subscribeTheme } from '../../shell/theme';
import { documentChartColors } from './colors';
import { loadChartFactory, type ChartFactory } from './loader';
import { ariaLabel, describe, hasNotes, tableRows, valueText, type ChartModel } from './model';
import { buildOption } from './option';
import './chart.css';

export type ChartStatus = 'loading' | 'ready' | 'failed';

export const CHART_FAILED_TEXT = 'Le graphique n’a pas pu s’afficher ; les données sont dans le tableau.';

/** Tableau équivalent du graphique. */
export function ChartTable({ model, open, onSelect }: { model: ChartModel; open?: boolean; onSelect?: ((index: number) => void) | undefined }) {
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
                <th scope="row">
                  {onSelect ? (
                    <button type="button" className="link-button" onClick={() => onSelect(i)}>
                      {r.label}
                    </button>
                  ) : (
                    r.label
                  )}
                </th>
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
export function ChartView({ model, name, status, height, compact, canvasRef, onSelect }: { model: ChartModel; name: string; status: ChartStatus; height: number; compact?: boolean; canvasRef?: Ref<HTMLDivElement>; onSelect?: ((index: number) => void) | undefined }) {
  const descId = useId();
  const empty = model.categories.length === 0;
  return (
    <figure className={`chart${compact ? ' chart-compact' : ''}`} data-chart={name} data-chart-status={status}>
      {!empty && status !== 'failed' && <div className="chart-canvas" role="img" aria-label={ariaLabel(model)} aria-describedby={descId} ref={canvasRef} style={{ height }} data-chart-canvas="" />}
      {/* Lue par `aria-describedby` quand la zone du dessin est rendue : cachée alors de la lecture linéaire pour ne pas être dite
          deux fois ; sans dessin (aucune catégorie, échec), elle reste lisible (coordination, relecture de suivi de D-256). */}
      <p id={descId} className="sr-only" aria-hidden={!empty && status !== 'failed' ? 'true' : undefined} data-chart-description="">
        {describe(model)}
      </p>
      {status === 'failed' && (
        <p className="chart-status muted small" role="status">
          {CHART_FAILED_TEXT}
        </p>
      )}
      {!empty && <ChartTable model={model} open={status === 'failed'} onSelect={onSelect} />}
    </figure>
  );
}

export interface ChartProps {
  model: ChartModel;
  /** Nom du graphique (`data-chart`), propre à chaque écran. */
  name: string;
  height: number;
  compact?: boolean;
  /** Clic sur une barre : rang de la catégorie. Au clavier, le même geste est sur les lignes du tableau équivalent. */
  onSelect?: (index: number) => void;
}

export interface ChartDeps {
  option: () => Record<string, unknown>;
  select: (index: number) => void;
  subscribe: (listener: () => void) => () => void;
  /** Appelé (une fois au plus) quand la création, un dessin ou un clic lève une erreur. */
  failed: () => void;
}

/**
 * Crée le graphique, le dessine, branche le clic et l'abonnement au thème. Toute erreur de création, de dessin ou de clic
 * est rattrapée : `failed` est appelé, l'instance libérée ; une erreur au changement de thème n'interrompt pas les autres
 * abonnés (`shell/theme.ts`). Rend `null` si le premier dessin n'a pas pu se faire.
 */
export function startChart(create: ChartFactory, el: HTMLElement, deps: ChartDeps): { draw: () => void; resize: () => void; dispose: () => void } | null {
  let chart: ReturnType<ChartFactory> | null = null;
  let unsubscribe = () => {};
  let done = false;
  const dispose = () => {
    if (done) return;
    done = true;
    unsubscribe();
    try {
      chart?.dispose();
    } catch {
      // Instance déjà inutilisable : rien de plus à libérer.
    }
  };
  const fail = () => {
    if (done) return;
    dispose();
    deps.failed();
  };
  const draw = () => {
    if (done || !chart) return;
    try {
      chart.draw(deps.option());
    } catch {
      fail();
    }
  };
  try {
    chart = create(el);
    chart.draw(deps.option());
    chart.onClick((i) => {
      try {
        deps.select(i);
      } catch {
        fail();
      }
    });
  } catch {
    fail();
    return null;
  }
  unsubscribe = deps.subscribe(draw);
  const resize = () => {
    if (done || !chart) return;
    try {
      chart.resize();
    } catch {
      fail();
    }
  };
  return { draw, resize, dispose };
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
        let observer: ResizeObserver | null = null;
        let print: MediaQueryList | null = null;
        let started: ReturnType<typeof startChart> = null;
        const onPrint = () => started?.resize();
        const release = () => {
          observer?.disconnect();
          print?.removeEventListener('change', onPrint);
          started?.dispose();
          handle.current = null;
        };
        started = startChart(create, el, {
          option: () => buildOption(modelRef.current, documentChartColors(), { compact }),
          select: (i) => selectRef.current?.(i),
          subscribe: subscribeTheme,
          failed: () => {
            release();
            if (!disposed) setStatus('failed');
          },
        });
        if (!started) return;
        observer = typeof ResizeObserver === 'function' ? new ResizeObserver(onPrint) : null;
        observer?.observe(el);
        print = typeof matchMedia === 'function' ? matchMedia('print') : null;
        print?.addEventListener('change', onPrint);
        stop = release;
        handle.current = { draw: started.draw, dispose: release };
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

  return <ChartView model={model} name={name} status={status} height={height} compact={compact} canvasRef={canvas} onSelect={onSelect} />;
}
