/**
 * Glisser pour ranger (D-910) : une poignée à prendre, un trait où l'élément se posera, le nom qui suit la souris. Une page peut avoir
 * plusieurs zones (les sections d'une fiche) ; chacune dit ce qu'elle reçoit. Échap repose tout. Au clavier, les flèches sur la poignée
 * font le même geste, et la place obtenue est dite. L'écran reçoit le rang voulu, compté sans l'élément tenu, et enregistre.
 */
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { dropIndex, moveTo, zoneAt } from '../../../core/ui/drag-order';
import { Sign } from '../icons';
import './sort.css';

export interface SortSpot {
  zone: string;
  index: number;
}

export interface SortItem {
  id: string;
  /** Ce que c'est : une zone ne reçoit que les genres qu'elle accepte. */
  kind: string;
  /** Nom montré sous la souris et dit au clavier. */
  label: string;
}

interface Held extends SortItem {
  x: number;
  y: number;
  spot: SortSpot | null;
  /** Élément qui porte le trait, et de quel côté. */
  mark: { id: string; side: 'before' | 'after' } | null;
}

/** Un appui qui ne bouge pas reste un clic. */
const DRAG_START = 5;
/** Un peu à côté de la zone, on la vise encore. */
const REACH = 40;
const EDGE = 48;

export const scrollerOf = (el: HTMLElement): HTMLElement => {
  for (let p = el.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight) return p;
  return document.documentElement;
};

export interface SortOptions {
  /** L'élément est lâché ; la phrase rendue est dite aux lecteurs d'écran. */
  onDrop: (item: SortItem, spot: SortSpot) => string | void;
  /** Flèches sur la poignée : un cran vers le début ou la fin. */
  onStep?: ((item: SortItem, delta: -1 | 1) => string | void) | undefined;
  /** Poignée qui reprend le curseur après une flèche, quand la place de l'élément lui sert de nom. */
  idAfter?: ((item: SortItem, delta: -1 | 1) => string) | undefined;
}

export function useSortDrag({ onDrop, onStep, idAfter }: SortOptions) {
  const root = useRef<HTMLElement | null>(null);
  const [held, setHeld] = useState<Held | null>(null);
  const [said, setSaid] = useState('');
  const stop = useRef<(() => void) | null>(null);
  const dragged = useRef(false);
  const refocus = useRef<string | null>(null);
  const latest = useRef({ onDrop, onStep });
  latest.current = { onDrop, onStep };

  useEffect(() => () => stop.current?.(), []);
  // Déplacé dans la page, un bouton perd le curseur : la poignée le reprend.
  useEffect(() => {
    if (!refocus.current) return;
    root.current?.querySelector<HTMLElement>(`[data-sort-grip="${CSS.escape(refocus.current)}"]`)?.focus();
    refocus.current = null;
  });

  const setRoot = useCallback((el: HTMLElement | null) => {
    root.current = el;
  }, []);

  /** Zone et rang visés ; les listes imbriquées d'un autre rangement ne comptent pas. */
  const aim = (item: SortItem, x: number, y: number): Pick<Held, 'spot' | 'mark'> => {
    const el = root.current;
    const own = (n: Element, of: string) => n.parentElement?.closest(of) ?? null;
    const zones = !el ? [] : [...el.querySelectorAll<HTMLElement>('[data-sort-zone]'), ...(el.matches('[data-sort-zone]') ? [el] : [])].filter((z) => z.closest('[data-sort-root]') === el && z.dataset.sortAccept!.split(' ').includes(item.kind));
    const at = zoneAt(zones.map((z) => z.getBoundingClientRect()), x, y, REACH);
    const zone = zones[at];
    if (!zone) return { spot: null, mark: null };
    const others = [...zone.querySelectorAll<HTMLElement>('[data-sort-item]')].filter((n) => own(n, '[data-sort-zone]') === zone && n.dataset.sortItem !== item.id);
    const index = dropIndex(others.map((n) => n.getBoundingClientRect()), zone.getBoundingClientRect(), x, y);
    const next = others[index];
    const last = others.at(-1);
    return { spot: { zone: zone.dataset.sortZone!, index }, mark: next ? { id: next.dataset.sortItem!, side: 'before' } : last ? { id: last.dataset.sortItem!, side: 'after' } : null };
  };

  const start = (e: PointerEvent<HTMLElement>, item: SortItem) => {
    dragged.current = false;
    if (e.button !== 0 || !e.isPrimary) return;
    const { pointerId } = e;
    const from = { x: e.clientX, y: e.clientY };
    let last = from;
    let moving = false;
    let frame = 0;
    const show = () => setHeld({ ...item, ...last, ...aim(item, last.x, last.y) });
    const creep = () => {
      const scroller = root.current && scrollerOf(root.current);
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
        if (Math.hypot(last.x - from.x, last.y - from.y) < DRAG_START) return;
        moving = true;
        dragged.current = true;
        window.getSelection()?.removeAllRanges();
        document.documentElement.classList.add('is-sorting');
        frame = requestAnimationFrame(creep);
      }
      show();
    };
    const end = () => {
      stop.current = null;
      cancelAnimationFrame(frame);
      document.documentElement.classList.remove('is-sorting');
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
      const { spot } = moving ? aim(item, ev.clientX, ev.clientY) : { spot: null };
      end();
      if (spot) setSaid(latest.current.onDrop(item, spot) || '');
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

  /** Ce que l'on prend à la souris : la poignée, ou la case entière. */
  const grab = (item: SortItem) => ({
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      const target = e.target as HTMLElement;
      const inner = target.closest('button, input, select, textarea, a, summary, [data-sort-item]');
      // Une case se prend partout, sauf par ses propres boutons et par une case plus petite posée dedans.
      if (inner && inner !== e.currentTarget && e.currentTarget.contains(inner) && !inner.matches('[data-sort-grip], [data-sort-through]')) return;
      e.stopPropagation();
      start(e, item);
    },
  });

  const stepKey = (item: SortItem, alt: boolean) => (e: KeyboardEvent) => {
    const delta = e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : 0;
    if (delta === 0 || !latest.current.onStep || e.altKey !== alt || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const back = idAfter?.(item, delta) ?? item.id;
    const words = latest.current.onStep(item, delta) || '';
    // Rien n'a bougé : la poignée garde le curseur, il n'y a rien à lui rendre plus tard.
    if (words) refocus.current = back;
    setSaid(words);
  };

  const grip = (item: SortItem, name = `Déplacer « ${item.label} »`) => (
    <button
      type="button"
      className="sort-grip"
      data-sort-grip={item.id}
      aria-label={name}
      title={onStep ? 'Glisser pour déplacer (au clavier : les flèches)' : 'Glisser pour déplacer'}
      {...grab(item)}
      onKeyDown={stepKey(item, false)}
    >
      <Sign kind="grip" />
    </button>
  );

  return {
    held,
    grab,
    grip,
    /** Un bouton qui se prend lui-même, sans poignée : il glisse, Alt et une flèche le déplacent, un clic garde son geste. */
    handle: (item: SortItem) => ({ 'data-sort-grip': item.id, ...grab(item), onKeyDown: stepKey(item, true) }),
    say: setSaid,
    /** Sur le bloc qui contient toutes les zones. */
    rootProps: { ref: setRoot, 'data-sort-root': '' },
    zoneProps: (zone: string, accept: string) => ({ 'data-sort-zone': zone, 'data-sort-accept': accept, 'data-sort-over': held?.spot?.zone === zone || undefined }),
    itemProps: (id: string) => ({ 'data-sort-item': id, 'data-sort-held': held?.id === id || undefined, 'data-sort-drop': held?.mark?.id === id ? held.mark.side : undefined }),
    /** Le clic qui suit un glissement n'ouvre rien ; Entrée et Espace (`detail` à zéro) ouvrent toujours. */
    unlessDragged: (act: () => void) => (e: MouseEvent) => {
      if (!dragged.current || e.detail === 0) act();
      dragged.current = false;
    },
    /** Nom sous la souris et place dite : à poser une fois dans le bloc. */
    layer: (
      <>
        <span className="sr-only" role="status">
          {said}
        </span>
        {held &&
          createPortal(
            <div className="sort-ghost" aria-hidden="true" data-lost={!held.spot || undefined} style={{ left: held.x + 12, top: held.y + 10 }}>
              {held.label}
            </div>,
            document.body,
          )}
      </>
    ) as ReactNode,
  };
}

/** Une seule liste à ranger : lignes, tableau ou en-têtes. */
export function useRowSort<T>({ items, keyOf, labelOf, onOrder }: { items: readonly T[]; keyOf: (item: T, index: number) => string; labelOf: (item: T) => string; onOrder: (items: T[], moved: T) => void }) {
  const place = (item: SortItem, from: number, to: number): string | void => {
    if (from < 0 || to < 0 || to >= items.length || to === from) return;
    onOrder(moveTo(items, from, to), items[from]!);
    return `« ${item.label} » : place ${to + 1} sur ${items.length}.`;
  };
  const rank = (id: string) => items.findIndex((x, i) => keyOf(x, i) === id);
  const sort = useSortDrag({
    onDrop: (item, { index }) => place(item, rank(item.id), index),
    onStep: (item, delta) => place(item, rank(item.id), rank(item.id) + delta),
    idAfter: ({ id }, delta) => {
      const from = rank(id);
      const to = from + delta;
      return from < 0 || to < 0 || to >= items.length ? id : keyOf(items[from]!, to);
    },
  });
  const itemOf = (index: number): SortItem => ({ id: keyOf(items[index]!, index), kind: 'row', label: labelOf(items[index]!) });
  return {
    layer: sort.layer,
    unlessDragged: sort.unlessDragged,
    /** Sur la liste, le corps du tableau ou la ligne d'en-têtes. */
    listProps: { ...sort.rootProps, ...sort.zoneProps('list', 'row') },
    rowProps: (index: number) => sort.itemProps(keyOf(items[index]!, index)),
    handle: (index: number) => sort.handle(itemOf(index)),
    grip: (index: number, name?: string) => sort.grip(itemOf(index), name),
  };
}
