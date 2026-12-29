/** Gestes sur le diagramme lui-même : attendre sa mesure, faire suivre des barres, aller à aujourd'hui. Aucune donnée, aucune écriture. */
import type { IApi } from '@svar-ui/react-gantt';

export type ChartApi = IApi;

/**
 * Attend que SVAR ait mesuré le diagramme. Avant, il ne borne pas le défilement : sur un planning qui commence plus tard, « aujourd'hui » le menait
 * loin à gauche du diagramme, qui restait alors sans dates ni flèches (vu sur une machine lente).
 */
export function onceMeasured(api: IApi, go: () => void, tries = 600): void {
  if (((api.getState() as { _chartWidth?: number })._chartWidth ?? 0) > 0) go();
  else if (tries > 0) requestAnimationFrame(() => onceMeasured(api, go, tries - 1));
}

/** Barres qui suivent celle que la souris tire (D-942) : décalées de `dx` points ; les autres reviennent à leur place. SVAR écrit `:<id>`. */
export function followDrag(chart: HTMLElement, ids: readonly string[], dx: number): void {
  const wanted = new Set(dx === 0 ? [] : ids);
  for (const bar of chart.querySelectorAll<HTMLElement>('.wx-bar[data-task-id]')) {
    const to = wanted.has((bar.dataset.taskId ?? '').replace(/^:/, '')) ? `${dx}px 0` : '';
    if (bar.style.translate !== to) bar.style.translate = to;
  }
}

/** Fait défiler le diagramme jusqu'à aujourd'hui moins sept jours (UX-N10) ; par mois, jusqu'au début du mois, pour voir sa colonne entière. */
export function scrollToToday(api: IApi, level: string | null): void {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(level === 'month' ? 1 : d.getDate() - 7);
  api.exec('scroll-chart', { date: d });
}
