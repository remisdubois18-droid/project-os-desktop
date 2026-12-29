/**
 * Charge des personnes sous le Gantt (D-1052, UC-18) : une ligne par personne, chaque période sous les barres qu'elle couvre, la surcharge en rouge. Les chiffres
 * sont ceux de l'onglet « Charge » ; dans une variante, les éléments déplacés sont comptés à leurs dates essayées. Rien n'est écrit.
 */
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { formatAmount } from '../../../../core/finance/format';
import { resolveFinanceConfig } from '../../../../core/finance/config';
import { workloadDateKeys, workloadDaysResolver } from '../../../../core/finance/workload';
import { dayAfter } from '../../../../core/domain/link-timing';
import { loadRows, type LoadCell } from '../../../../core/whatif/load';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { loadCalendarsFor } from '../../../api/workcal';
import type { ProjectContext } from '../../types';
import type { ChartApi } from '../gantt/gantt-chart';
import { planRefresh } from './plan-refresh';
import './plan-load.css';

/** Ce que SVAR dit de son échelle ; seul lieu qui le lit, avec un repli si une version future change ces noms. */
interface Scales {
  start: Date;
  diff: (date: Date, start: Date, unit: string) => number;
}
interface Place {
  /** Bord gauche et largeur du diagramme, depuis le bord gauche de cette bande. */
  left: number;
  width: number;
  scroll: number;
}

const localDay = (iso: string): Date => new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));

export interface PlanLoadProps {
  ctx: ProjectContext;
  api: RefObject<ChartApi | null>;
  chart: RefObject<HTMLDivElement | null>;
  /** Échelle du diagramme ; un objet neuf dit qu'elle a changé. */
  scale: { cellWidth: number };
  chartKey: string;
  /** Éléments dont une variante change les dates. */
  changed?: ReadonlySet<string> | undefined;
}

export function cellText(label: string, c: LoadCell, unit: string): string {
  const load = `${label}, ${c.label} : ${formatAmount(c.load)} ${unit}`;
  return c.capacity === null ? `${load}, capacité non saisie` : `${load} pour ${formatAmount(c.capacity)}${c.overload ? ', en surcharge' : ''}`;
}

export function PlanLoad({ ctx, api, chart, scale, chartKey, changed }: PlanLoadProps) {
  const projectId = ctx.project.id;
  const def = ctx.method.definition;
  const workload = useQuery(() => call('finance.workload', { projectId }), [projectId], (n) => n.some((x) => x.projectId === projectId || x.entityKind.startsWith('workcal') || x.entityKind === 'workspace'));
  const calendars = useQuery(() => (changed ? loadCalendarsFor(projectId) : Promise.resolve(null)), [projectId, !!changed], planRefresh(projectId));
  const host = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const [scales, setScales] = useState<Scales | null>(null);

  useEffect(() => {
    let frame = 0;
    let tries = 0;
    let scroller: HTMLElement | null = null;
    const scalesNow = () => {
      const s = (api.current?.getState() as { _scales?: Partial<Scales> } | undefined)?._scales;
      return s?.start && typeof s.diff === 'function' ? (s as Scales) : null;
    };
    const read = () => {
      const s = scalesNow();
      if (s) setScales((had) => (had === s ? had : s));
      const box = chart.current?.getBoundingClientRect();
      const own = host.current?.getBoundingClientRect();
      if (!box || !own || !scroller) return;
      const next = { left: Math.round(box.left - own.left), width: Math.round(box.width), scroll: scroller.scrollLeft };
      setPlace((p) => (p && p.left === next.left && p.width === next.width && p.scroll === next.scroll ? p : next));
    };
    const size = new ResizeObserver(read);
    const attach = () => {
      scroller = chart.current?.querySelector<HTMLElement>('.wx-chart') ?? null;
      if (!scroller || !scalesNow()) {
        tries += 1;
        if (tries < 600) frame = requestAnimationFrame(attach);
        return;
      }
      scroller.addEventListener('scroll', read, { passive: true });
      if (chart.current) size.observe(chart.current);
      settle(30);
    };
    // SVAR prend une nouvelle échelle en plusieurs images : relue jusqu'à ce qu'elle ne bouge plus.
    const settle = (left: number) => {
      read();
      if (left > 0) frame = requestAnimationFrame(() => settle(left - 1));
    };
    attach();
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      scroller?.removeEventListener('scroll', read);
    };
  }, [api, chart, scale, chartKey]);

  const w = workload.data;
  const rows = useMemo(() => {
    if (!w) return [];
    const config = resolveFinanceConfig(def).config?.workload;
    const keys = config ? workloadDateKeys(def, config) : null;
    const iso = (v: unknown): string | null => (typeof v === 'string' ? v : null);
    const moved = new Map(
      ctx.items.flatMap((i) => {
        const k = changed?.has(i.id) ? keys?.get(i.typeKey) : undefined;
        return k ? [[i.id, { start: k.start ? iso(i.fields[k.start]) : null, end: k.end ? iso(i.fields[k.end]) : null }] as const] : [];
      }),
    );
    return loadRows(w, moved, calendars.data ? workloadDaysResolver({ calendars: calendars.data }) : null);
  }, [w, def, ctx.items, changed, calendars.data]);

  const x = (iso: string): number => (scales ? Math.round(scales.diff(localDay(iso), scales.start, 'hour') * scale.cellWidth) : 0);
  const over = rows.reduce((n, r) => n + r.cells.filter((c) => c.overload).length, 0);
  return (
    <div className="plan-load" ref={host} role="region" aria-label="Charge des personnes" data-testid="plan-load">
      {workload.error && <p className="muted small">La charge n’a pas pu être lue. {workload.error.message}</p>}
      {calendars.error && <p className="muted small">Les jours de travail n’ont pas pu être lus : la charge reste celle du projet, sans les dates de la variante.</p>}
      {w && !w.configured && <p className="muted small">La méthode de ce projet ne suit pas la charge : ajoutez une charge à ses tâches dans le Studio.</p>}
      {w?.configured && rows.length === 0 && <p className="muted small">Aucune charge datée : donnez une charge et des dates aux tâches.</p>}
      {rows.length > 0 && place && scales && (
        <>
          <p className="small plan-load-title" data-testid="plan-load-title">
            <strong>Charge</strong> en {w!.unit}, par {w!.period === 'month' ? 'mois' : 'semaine'}. {over === 0 ? 'Aucune surcharge.' : over === 1 ? 'Une surcharge.' : `${over} surcharges.`}
          </p>
          {rows.map((r) => (
            <div key={r.resource ?? ''} className="plan-load-row" role="list" aria-label={`Charge de ${r.label}`}>
              <span className="plan-load-name" style={{ width: place.left }} title={r.label}>
                {r.label}
              </span>
              <div className="plan-load-track" style={{ left: place.left, width: place.width }}>
                {r.cells.map((c) => {
                  const left = x(c.start);
                  const width = x(dayAfter(c.end) ?? c.end) - left;
                  const text = cellText(r.label, c, w!.unit);
                  return (
                    <span key={c.period} role="listitem" title={text} aria-label={text} className={`plan-load-cell${c.overload ? ' is-over' : ''}`} style={{ left: left - place.scroll, width: Math.max(2, width - 1) }}>
                      {width >= 28 ? `${formatAmount(c.load)}${c.overload && width >= 44 ? ' !' : ''}` : ''}
                    </span>
                  );
                })}
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
