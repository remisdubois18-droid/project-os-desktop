/**
 * Glisser une ligne sur les heures (D-1391) : la prendre dans « Sans heure » ou déjà posée, la poser, l'allonger par le bas. Échap repose tout.
 * Le même geste au clavier se fait par les flèches (`DayHours`) et par « Choisir l'heure » dans le menu de la ligne.
 */
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { DAY_END, SNAP, snapped, type Span } from '../../../core/domain/day-hours';
import { scrollerOf } from '../../components/sort/use-sort-drag';

/** Un appui qui ne bouge pas reste un clic. */
const DRAG_START = 5;
/** Un peu à côté de la grille, on la vise encore. */
const REACH = 24;
const EDGE = 48;

export interface Grabbed {
  id: string;
  /** Début actuel ; `null` : la ligne est dans « Sans heure ». */
  from: number | null;
  length: number;
  /** Par le bas : la durée change, pas l'heure. */
  stretch: boolean;
}
/** Où la ligne se poserait : une heure, « sans heure », ou nulle part (elle revient à sa place). */
export type HourSpot = Span | 'none' | null;

export function useHoursDrag(hours: Span, onDrop: (what: Grabbed, spot: Span | 'none') => void) {
  /** Partie qui porte les heures, de `hours.from` à `hours.to`. */
  const body = useRef<HTMLDivElement>(null);
  const side = useRef<HTMLDivElement>(null);
  const [held, setHeld] = useState<(Grabbed & { spot: HourSpot }) | null>(null);
  const stop = useRef<(() => void) | null>(null);
  /** Un glisser vient de finir : le clic qui suit n'ouvre pas la fiche. */
  const moved = useRef(false);
  const latest = useRef({ hours, onDrop });
  latest.current = { hours, onDrop };
  useEffect(() => () => stop.current?.(), []);

  const spotAt = (what: Grabbed, x: number, y: number, hold: number): HourSpot => {
    const rect = body.current?.getBoundingClientRect();
    if (!rect || rect.height === 0) return null;
    const { from, to } = latest.current.hours;
    const minute = from + ((y - rect.top) / rect.height) * (to - from);
    if (what.stretch) {
      const start = what.from!;
      const end = Math.min(DAY_END, Math.max(start + SNAP, Math.round(minute / SNAP) * SNAP));
      return { from: start, to: end };
    }
    if (x >= rect.left - REACH && x <= rect.right + REACH && y >= rect.top - REACH && y <= rect.bottom + REACH) {
      const start = snapped(Math.max(from, Math.min(to - SNAP, minute - hold)), what.length);
      return { from: start, to: Math.min(DAY_END, start + what.length) };
    }
    const none = side.current?.getBoundingClientRect();
    return what.from !== null && none && x >= none.left && x <= none.right && y >= none.top && y <= none.bottom ? 'none' : null;
  };

  const grab = (e: PointerEvent<HTMLElement>, what: Grabbed) => {
    moved.current = false;
    if (e.button !== 0 || !e.isPrimary) return;
    // Case, menu et durée gardent leur clic ; le titre se prend aussi.
    const inner = (e.target as HTMLElement).closest('input, button, a, summary');
    if (inner && !inner.matches('[data-hours-name]')) return;
    e.stopPropagation();
    const { pointerId } = e;
    const start = { x: e.clientX, y: e.clientY };
    const rect = body.current?.getBoundingClientRect();
    const span = latest.current.hours;
    // La ligne reste sous la souris là où on l'a prise.
    const hold = what.from !== null && rect ? span.from + ((start.y - rect.top) / rect.height) * (span.to - span.from) - what.from : 0;
    let last = start;
    let moving = false;
    let frame = 0;
    const show = () => setHeld({ ...what, spot: spotAt(what, last.x, last.y, hold) });
    const creep = () => {
      const scroller = body.current && scrollerOf(body.current);
      if (scroller) {
        const step = last.y < Math.max(0, scroller.getBoundingClientRect().top) + EDGE ? -10 : last.y > window.innerHeight - EDGE ? 10 : 0;
        const before = scroller.scrollTop;
        if (step !== 0) scroller.scrollBy(0, step);
        if (scroller.scrollTop !== before) show();
      }
      frame = requestAnimationFrame(creep);
    };
    const move = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      last = { x: ev.clientX, y: ev.clientY };
      if (!moving) {
        if (Math.hypot(last.x - start.x, last.y - start.y) < DRAG_START) return;
        moving = true;
        moved.current = true;
        window.getSelection()?.removeAllRanges();
        document.documentElement.classList.add('is-placing');
        frame = requestAnimationFrame(creep);
      }
      show();
    };
    const end = () => {
      stop.current = null;
      cancelAnimationFrame(frame);
      document.documentElement.classList.remove('is-placing');
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', end);
      window.removeEventListener('blur', end);
      window.removeEventListener('keydown', key, true);
      setHeld(null);
    };
    const up = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      // Lu là où le bouton se relâche : un geste rapide finit avant que l'écran ait suivi.
      const spot = moving ? spotAt(what, ev.clientX, ev.clientY, hold) : null;
      end();
      // Le clic du relâchement arrive juste après ; une touche Entrée plus tard doit ouvrir la fiche.
      window.setTimeout(() => (moved.current = false));
      if (spot) latest.current.onDrop(what, spot);
    };
    const key = (ev: globalThis.KeyboardEvent) => {
      if (ev.key !== 'Escape' || !moving) return;
      ev.preventDefault();
      ev.stopPropagation();
      end();
    };
    stop.current?.();
    stop.current = end;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', end);
    window.addEventListener('blur', end);
    window.addEventListener('keydown', key, true);
  };
  /** À lire au clic du titre : vrai si ce clic finit un glisser. */
  return { body, side, held, grab, wasDragged: () => moved.current };
}
