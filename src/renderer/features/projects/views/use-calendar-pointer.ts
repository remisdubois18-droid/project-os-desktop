/**
 * Souris sur la grille du calendrier (D-1387, UC-16) : tirer un bord d'une barre, ou glisser sur des jours vides. Le geste ne fait que montrer les
 * jours touchés ; il n'est rendu qu'au lâcher. Échap l'abandonne. Déplacer une barre entière reste le glisser de `useCalendarMove`.
 */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { rangeOf, stretchedBar, type CalendarEdge } from '../calendar-move/calendar-stretch-plan';

export interface DayRange {
  start: string;
  end: string;
}

/** Ce qui, dans une case, a son propre geste : la case elle-même ne commence alors rien. */
const TAKEN = 'li:not(.calendar-gap), button, form, a';

export function useCalendarPointer() {
  const [range, setRange] = useState<DayRange | null>(null);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  /** Suit la souris de jour en jour. `shown` : les jours à montrer ; `onDrop` : jour du lâcher, ou `null` si la souris n'a jamais quitté `from`. */
  const follow = (e: ReactPointerEvent<HTMLElement>, from: string, shown: (iso: string) => DayRange | null, onDrop: (iso: string | null) => void) => {
    // Au doigt, le geste fait défiler la page.
    if (e.button !== 0 || e.pointerType === 'touch') return;
    stop.current?.();
    const grid = e.currentTarget.closest('table');
    let at = from;
    let moved = false;
    const listeners = new AbortController();
    const end = () => {
      listeners.abort();
      stop.current = null;
      setRange(null);
    };
    stop.current = end;
    const on = { signal: listeners.signal };
    window.addEventListener(
      'pointermove',
      (ev) => {
        const cell = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>('td[data-date]');
        const iso = cell && grid?.contains(cell) ? cell.dataset.date! : at;
        if (iso === at) return;
        at = iso;
        moved = true;
        setRange(shown(iso));
      },
      on,
    );
    window.addEventListener(
      'pointerup',
      () => {
        end();
        onDrop(moved ? at : null);
      },
      on,
    );
    window.addEventListener('pointercancel', end, on);
    window.addEventListener('blur', end, on);
    window.addEventListener(
      'keydown',
      (ev) => {
        if (ev.key !== 'Escape') return;
        ev.preventDefault();
        ev.stopPropagation();
        end();
      },
      { ...on, capture: true },
    );
  };

  return {
    /** Jours touchés par le geste en cours. */
    range,
    /** Tire un bord de `bar`. Lâché sur place : `onStill`, comme un clic sur la barre. */
    pull: (e: ReactPointerEvent<HTMLElement>, bar: DayRange, edge: CalendarEdge, onPulled: (iso: string) => void, onStill: () => void) =>
      follow(e, bar[edge], (iso) => stretchedBar(bar, edge, iso), (iso) => {
        if (iso === null) return onStill();
        const next = stretchedBar(bar, edge, iso)[edge];
        if (next !== bar[edge]) onPulled(next);
      }),
    /** Glisse depuis le vide de la case `from`. Un seul jour touché : rien, le bouton « + » s'en charge. */
    pick: (e: ReactPointerEvent<HTMLElement>, from: string, onPicked: (days: DayRange, at: string) => void) => {
      if ((e.target as Element).closest(TAKEN)) return;
      follow(e, from, (iso) => (iso === from ? null : rangeOf(from, iso)), (iso) => {
        if (iso !== null && iso !== from) onPicked(rangeOf(from, iso), iso);
      });
    },
  };
}
