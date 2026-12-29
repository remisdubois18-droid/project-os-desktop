/**
 * Page d'encarts que l'on compose à la souris (D-698) : on glisse un encart, on l'étire par son coin. Sert au tableau de bord d'un projet, aux
 * Rapports et au Studio ; l'écran donne les encarts et reçoit l'ordre ou la taille voulus, il enregistre. Au clavier : les flèches sur la
 * poignée déplacent, les flèches sur le coin étirent ; le menu de l'encart fait les mêmes gestes sans glisser.
 * Hors composition, seule la mise en place reste (`core/ui/block-layout.ts`).
 */
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { BLOCK_COLS, BLOCK_STEP, type BlockSize } from '../../../core/contracts/block-size';
import { BLOCK_GAP, BLOCK_WIDTHS, clampHeight, clampWidth, dropInto, dropSpot, placeBlocks, shownWidth, sizeText, stepBlock, stepsOf, stretched, type DropSpot } from '../../../core/ui/block-layout';
import { Sign } from '../icons';
import { MenuButton, type MenuEntry } from '../Menu';
import './blocks.css';

export interface GridBlock {
  id: string;
  /** Nom dit par les gestes, et écrit si l'encart n'a rien à montrer. */
  label: string;
  size: BlockSize;
  /** `room` : hauteur laissée au contenu, en points ; `null` si l'encart suit son contenu. */
  render: (room: number | null) => ReactNode;
  /** Gestes propres à l'écran (« Régler », « Retirer »), en tête du menu de l'encart. */
  entries?: MenuEntry[];
  /** Mention écrite à côté de la poignée pendant la composition (« Nouveau dans la méthode »). */
  mark?: string | undefined;
  className?: string | undefined;
  /** Identifiant du cadre dans la page, pour y mener la personne. */
  domId?: string | undefined;
}

export interface BlockGridProps {
  blocks: readonly GridBlock[];
  /** Nom de la page, dit aux lecteurs d'écran. */
  label: string;
  editing?: boolean;
  onOrder?: (ids: string[]) => void;
  onSize?: (id: string, size: BlockSize) => void;
}

const useLayoutEffectSafe = typeof window === 'undefined' ? useEffect : useLayoutEffect;
/** Marge intérieure et bordure du cadre d'un encart, haut et bas (`.block-frame`). */
const FRAME = 34;
/** Barre des gestes, pendant la composition (`.block-tools`). */
const TOOLS = 34;
/** Un appui qui ne bouge pas n'est pas un glisser. */
const DRAG_START = 5;
/** Étirer au clavier : une suite d'appuis fait un seul changement, enregistré après cette pause. */
const KEYS_PAUSE = 500;
/** Avant la première mesure (et dans un rendu sans écran). */
const FIRST_WIDTH = 1100;
const FIRST_HEIGHT = 200;

type Gesture =
  | { kind: 'move'; id: string; dx: number; dy: number; spot: DropSpot | null }
  | { kind: 'size'; id: string; size: BlockSize };

const gripOf = (id: string) => `[data-block="${CSS.escape(id)}"] .block-grip`;
const cornerOf = (id: string) => `[data-block="${CSS.escape(id)}"] .block-corner`;

const scrollerOf = (el: HTMLElement): HTMLElement => {
  for (let p = el.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight) return p;
  return document.documentElement;
};

export function BlockGrid({ blocks, label, editing = false, onOrder, onSize }: BlockGridProps) {
  const page = useRef<HTMLDivElement>(null);
  const helpId = useId();
  const [width, setWidth] = useState(FIRST_WIDTH);
  const [natural, setNatural] = useState<Record<string, number>>({});
  const [gesture, setGesture] = useState<Gesture | null>(null);
  const [said, setSaid] = useState('');
  const stop = useRef<(() => void) | null>(null);
  /** Bouton à reprendre après un déplacement au clavier : changer de place lui fait perdre le curseur. */
  const refocus = useRef<string | null>(null);
  /** Taille choisie au clavier, pas encore rendue à l'écran qui enregistre. */
  const typed = useRef<{ size: BlockSize; timer: number; done: () => void } | null>(null);

  const ids = blocks.map((b) => b.id);
  const sizeOf = (b: GridBlock): BlockSize => (gesture?.kind === 'size' && gesture.id === b.id ? gesture.size : b.size);

  // Hauteur de ce que montre chaque encart, relue à chaque changement de contenu ou de largeur.
  const idsKey = JSON.stringify(ids);
  useLayoutEffectSafe(() => {
    const el = page.current;
    if (!el || typeof ResizeObserver !== 'function') return;
    const read = () => {
      setWidth(el.clientWidth || FIRST_WIDTH);
      const next: Record<string, number> = {};
      for (const body of el.querySelectorAll<HTMLElement>(':scope > [data-block] .block-fit')) next[body.closest<HTMLElement>('[data-block]')!.dataset.block!] = body.offsetHeight;
      setNatural((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };
    const observer = new ResizeObserver(read);
    observer.observe(el);
    for (const body of el.querySelectorAll(':scope > [data-block] .block-fit')) observer.observe(body);
    read();
    return () => observer.disconnect();
  }, [idsKey, editing]);

  useEffect(
    () => () => {
      typed.current?.done();
      stop.current?.();
    },
    [],
  );
  const latest = useRef(ids);
  latest.current = ids;
  const seen = useRef({ ids, editing });
  useEffect(() => {
    const now = latest.current;
    const before = seen.current;
    seen.current = { ids: now, editing };
    const to = (selector: string) => page.current?.querySelector<HTMLElement>(selector)?.focus();
    if (refocus.current) to(refocus.current);
    refocus.current = null;
    if (!editing || !before.editing) return;
    // Un encart ajouté est montré et prend le curseur ; un encart retiré le laisse à son voisin. Après la fermeture d'une fenêtre ou d'un menu.
    const added = now.filter((id) => !before.ids.includes(id));
    const gone = before.ids.findIndex((id) => !now.includes(id));
    const next = added.length === 1 ? added[0]! : gone >= 0 ? now[Math.min(gone, now.length - 1)] : undefined;
    if (next === undefined) return;
    const frame = requestAnimationFrame(() => {
      // Revenu par « Annuler » : le curseur reste sur le bouton, pour annuler encore.
      if (document.activeElement?.closest('.undo-pair')) return;
      if (added.length === 1 || document.activeElement === null || document.activeElement === document.body) to(gripOf(next));
    });
    return () => cancelAnimationFrame(frame);
  }, [idsKey, editing]);

  // Un encart sans rien à montrer ne prend pas de place ; pendant la composition, il se voit pour pouvoir être rangé.
  const isEmpty = (id: string) => natural[id] === 0;
  const placed = placeBlocks(
    blocks
      .filter((b) => editing || !isEmpty(b.id))
      .map((b) => {
        const size = sizeOf(b);
        const own = isEmpty(b.id) ? 40 : (natural[b.id] ?? FIRST_HEIGHT);
        return { id: b.id, w: shownWidth(size.w, width), height: size.h === undefined ? own + FRAME + (editing ? TOOLS : 0) : size.h * BLOCK_STEP, fixed: size.h !== undefined };
      }),
  );
  const boxOf = new Map(placed.blocks.map((p) => [p.id, p]));
  const col = (width + BLOCK_GAP) / BLOCK_COLS;

  const order = (next: string[], id: string) => {
    if (next.join('\n') === ids.join('\n')) return;
    onOrder?.(next);
    setSaid(`« ${blocks.find((b) => b.id === id)?.label ?? ''} » : place ${next.indexOf(id) + 1} sur ${next.length}.`);
  };
  const resize = (b: GridBlock, size: BlockSize) => {
    if (size.w === b.size.w && size.h === b.size.h) return;
    onSize?.(b.id, size);
    setSaid(`« ${b.label} ». ${sizeText(size)}`);
  };

  /** Suit le pointeur jusqu'à ce qu'il soit relâché ; Échap ou une interruption remet tout en place. */
  const follow = (e: PointerEvent<HTMLElement>, handle: string, onMove: (x: number, y: number) => void, onDone: () => void, scrolls: boolean) => {
    const { pointerId } = e;
    const scroller = scrollerOf(page.current!);
    let last = { x: e.clientX, y: e.clientY };
    let frame = 0;
    // Près du haut ou du bas de la fenêtre, la page défile pour atteindre les encarts plus loin.
    const creep = () => {
      const top = Math.max(0, scroller.getBoundingClientRect().top);
      const step = last.y < top + 48 ? -12 : last.y > window.innerHeight - 48 ? 12 : 0;
      if (step !== 0) {
        scroller.scrollBy(0, step);
        onMove(last.x, last.y);
      }
      frame = requestAnimationFrame(creep);
    };
    const move = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      last = { x: ev.clientX, y: ev.clientY };
      onMove(last.x, last.y);
    };
    const end = () => {
      stop.current = null;
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', end);
      window.removeEventListener('blur', end);
      window.removeEventListener('keydown', key, true);
      setGesture(null);
    };
    const up = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      end();
      onDone();
    };
    const key = (ev: globalThis.KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      ev.preventDefault();
      ev.stopPropagation();
      end();
    };
    stop.current?.();
    stop.current = end;
    page.current!.querySelector<HTMLElement>(handle)?.focus({ preventScroll: true });
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', end);
    window.addEventListener('blur', end);
    window.addEventListener('keydown', key, true);
    if (scrolls) frame = requestAnimationFrame(creep);
  };

  const startMove = (e: PointerEvent<HTMLElement>, b: GridBlock) => {
    // L'encart entier se prend à la souris, sauf par ses boutons.
    if (e.button !== 0 || (e.target as HTMLElement).closest('button:not(.block-grip), [role="menu"]')) return;
    e.preventDefault();
    const at = () => page.current!.getBoundingClientRect();
    const origin = at();
    const from = { x: e.clientX - origin.left, y: e.clientY - origin.top };
    let spot: DropSpot | null = null;
    let started = false;
    const rects = placed.blocks.map((p) => ({ id: p.id, left: p.x * col, top: p.y, right: (p.x + p.w) * col - BLOCK_GAP, bottom: p.y + p.height }));
    follow(
      e,
      gripOf(b.id),
      (cx, cy) => {
        const now = at();
        const x = cx - now.left;
        const y = cy - now.top;
        started ||= Math.hypot(x - from.x, y - from.y) >= DRAG_START;
        if (!started) return;
        spot = dropSpot(rects, b.id, x, y, width);
        setGesture({ kind: 'move', id: b.id, dx: x - from.x, dy: y - from.y, spot });
      },
      () => {
        if (spot) order(dropInto(ids, b.id, spot), b.id);
      },
      true,
    );
  };

  const startSize = (e: PointerEvent<HTMLElement>, b: GridBlock) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const from = { x: e.clientX, y: e.clientY };
    const box = boxOf.get(b.id)!;
    // Page étroite : la largeur montrée n'est pas celle de la personne ; seul un geste en hauteur a un sens.
    const wide = box.w === b.size.w;
    let size = b.size;
    follow(
      e,
      cornerOf(b.id),
      (cx, cy) => {
        size = stretched(b.size, box.height, wide ? cx - from.x : 0, cy - from.y, col);
        size = { ...size, w: wide ? Math.min(size.w, BLOCK_COLS - box.x) : b.size.w };
        setGesture({ kind: 'size', id: b.id, size });
      },
      () => resize(b, size),
      false,
    );
  };

  const moveBy = (b: GridBlock, step: -1 | 1, back: string) => {
    const next = stepBlock(ids, b.id, step);
    // Déjà au bout : rien ne bouge, le curseur reste où il est.
    if (next.join('\n') === ids.join('\n')) return;
    refocus.current = back;
    order(next, b.id);
  };

  const moveKey = (e: KeyboardEvent, b: GridBlock) => {
    const step = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : 0;
    if (step === 0) return;
    e.preventDefault();
    moveBy(b, step, gripOf(b.id));
  };

  const sizeKey = (e: KeyboardEvent, b: GridBlock) => {
    const from = typed.current?.size ?? b.size;
    const { w, h } = from;
    const tall = h ?? stepsOf(boxOf.get(b.id)!.height);
    const next: Record<string, BlockSize> = {
      ArrowLeft: { ...from, w: clampWidth(w - 1) },
      ArrowRight: { ...from, w: clampWidth(w + 1) },
      ArrowUp: { w, h: clampHeight(tall - 1) },
      ArrowDown: { w, h: clampHeight(tall + 1) },
      Home: { w },
    };
    const size = next[e.key];
    // Toute autre touche (Tab, Ctrl+S…) enregistre d'abord la taille en cours.
    if (!size) return typed.current?.done();
    e.preventDefault();
    window.clearTimeout(typed.current?.timer);
    const done = () => {
      window.clearTimeout(typed.current?.timer);
      typed.current = null;
      setGesture(null);
      resize(b, size);
    };
    typed.current = { size, done, timer: window.setTimeout(done, KEYS_PAUSE) };
    setGesture({ kind: 'size', id: b.id, size });
    setSaid(`« ${b.label} ». ${sizeText(size)}`);
  };

  const entriesOf = (b: GridBlock): MenuEntry[] => {
    const go = (step: -1 | 1) => () => moveBy(b, step, `[data-block="${CSS.escape(b.id)}"] [aria-haspopup="menu"]`);
    return [
      ...(b.entries ?? []),
      ...(ids[0] === b.id ? [] : [{ key: 'before', label: 'Avancer', separatorBefore: !!b.entries?.length, onSelect: go(-1) }]),
      ...(ids.at(-1) === b.id ? [] : [{ key: 'after', label: 'Reculer', separatorBefore: !!b.entries?.length && ids[0] === b.id, onSelect: go(1) }]),
      ...BLOCK_WIDTHS.filter(([w]) => w !== b.size.w).map(([w, name], i) => ({ key: `w${w}`, label: `Largeur : ${name}`, separatorBefore: i === 0, onSelect: () => resize(b, { ...b.size, w }) })),
      ...(b.size.h === undefined ? [] : [{ key: 'auto', label: 'Hauteur selon le contenu', onSelect: () => resize(b, { w: b.size.w }) }]),
    ];
  };

  const styleOf = (b: GridBlock): CSSProperties => {
    const p = boxOf.get(b.id);
    // Rien à montrer : sans place ni voix, mais toujours mesuré, pour reparaître dès qu'il a quelque chose à dire.
    if (!p) return { left: 0, top: 0, width: shownWidth(b.size.w, width) * col - BLOCK_GAP, height: 0, overflow: 'hidden', visibility: 'hidden' };
    const moving = gesture?.kind === 'move' && gesture.id === b.id;
    return {
      left: p.x * col,
      top: p.y,
      width: p.w * col - BLOCK_GAP,
      height: p.height,
      '--block-w': b.size.w,
      ...(moving ? { transform: `translate(${gesture.dx}px, ${gesture.dy}px)` } : {}),
    } as CSSProperties;
  };

  return (
    <div className={`blocks${editing ? ' is-editing' : ''}${gesture ? ` is-${gesture.kind === 'move' ? 'moving' : 'sizing'}` : ''}`} ref={page} role="group" aria-label={label} style={{ height: placed.height }}>
      {editing && (
        <p id={helpId} className="sr-only">
          Sur la poignée, les flèches déplacent l’encart. Sur le coin, elles l’étirent ; la touche Début rend la hauteur au contenu.
        </p>
      )}
      {blocks.map((b) => {
        const size = sizeOf(b);
        const spot = gesture?.kind === 'move' && gesture.spot?.id === b.id ? gesture.spot : null;
        const room = size.h === undefined ? null : size.h * BLOCK_STEP - FRAME - (editing ? TOOLS : 0);
        const empty = isEmpty(b.id);
        return (
          <div key={b.id} className={`block${gesture?.id === b.id ? ' is-held' : ''}${boxOf.has(b.id) ? '' : ' is-empty'}${b.className ? ` ${b.className}` : ''}`} id={b.domId} data-block={b.id} data-size={`${size.w}${size.h === undefined ? '' : `x${size.h}`}`} style={styleOf(b)} {...(spot ? { 'data-drop': `${spot.side}-${spot.line}` } : {})}>
            <div className={`block-frame${room === null ? '' : ' is-fixed'}`} onPointerDown={editing ? (e) => startMove(e, b) : undefined}>
              {editing && (
                <div className="block-tools">
                  <button type="button" className="block-grip" aria-label={`Déplacer « ${b.label} »`} aria-describedby={helpId} title="Glisser pour déplacer" onKeyDown={(e) => moveKey(e, b)}>
                    <Sign kind="grip" />
                  </button>
                  {empty && <strong className="block-name">{b.label}</strong>}
                  {b.mark && <span className="block-mark">{b.mark}</span>}
                  <MenuButton size="sm" bare floating label={<Sign kind="more" />} ariaLabel={`Gestes pour « ${b.label} »`} entries={entriesOf(b)} />
                </div>
              )}
              {/* Pendant la composition, le contenu se regarde : un clic déplace l'encart, il n'ouvre pas une tâche. */}
              <div className="block-body" inert={editing} {...(room !== null && !editing && (natural[b.id] ?? 0) > room ? { tabIndex: 0, role: 'region', 'aria-label': b.label } : {})}>
                <div className="block-fit">{b.render(room)}</div>
              </div>
              {editing && empty && <p className="block-empty">Rien à montrer pour l’instant.</p>}
            </div>
            {editing && (
              <button type="button" className="block-corner" aria-label={`Étirer « ${b.label} »`} aria-describedby={helpId} title="Tirer pour étirer" onPointerDown={(e) => startSize(e, b)} onKeyDown={(e) => sizeKey(e, b)} onBlur={() => typed.current?.done()} />
            )}
          </div>
        );
      })}
      <p className="sr-only" role="status">
        {said}
      </p>
    </div>
  );
}
