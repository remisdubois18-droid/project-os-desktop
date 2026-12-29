/**
 * Un seul arrêt de tabulation par groupe de cartes (DSA-17, audit du 21/12/2026) : Tab entre dans le groupe sur la carte courante,
 * atteint ses commandes, puis sort ; les flèches passent d'une carte à l'autre. Les cartes ne savent rien du parcours : les
 * commandes des cartes non courantes reçoivent `tabindex="-1"` dans la page, relu à chaque changement du groupe. Elles restent
 * cliquables et atteintes par un lecteur d'écran. Toute touche accompagnée de Ctrl, Alt, Maj ou Cmd est laissée à l'écran
 * (Alt + flèches déplace une carte du Kanban).
 */
import { useEffect, useRef, type RefObject } from 'react';

export interface RovingOptions {
  /** Une carte. */
  card: string;
  /** Liste qui réunit les cartes d'un même arrêt (colonne du Kanban, section de la galerie). */
  group: string;
  /** `columns` : groupes côte à côte (gauche et droite changent de colonne) ; `grid` : cartes en lignes dans chaque groupe. */
  layout: 'columns' | 'grid';
}

/** Kanban : un arrêt par colonne. */
export const KANBAN_CARDS: RovingOptions = { card: '.kanban-card', group: '.kanban-cards', layout: 'columns' };
/** Galerie des méthodes : un arrêt par section. */
export const GALLERY_CARDS: RovingOptions = { card: '.studio-gallery-card', group: '.studio-gallery-cards', layout: 'grid' };

/** Grille d'un déploiement : un seul arrêt pour toutes ses cases (UXI-16). */
export const ROLLOUT_CELLS: RovingOptions = { card: 'td[data-open]', group: 'table[data-rollout="table"]', layout: 'grid' };

export interface CardBox {
  left: number;
  top: number;
  /** Rang du groupe parmi les groupes qui ont au moins une carte. */
  group: number;
}

const ARROWS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'] as const;
type Arrow = (typeof ARROWS)[number];

/** Écart en pixels sous lequel deux cartes sont sur la même ligne. */
const SAME_ROW = 4;

/**
 * Rang de la carte atteinte depuis `from`, ou `null` au bord. En grille, haut et bas gardent la colonne la plus proche ; gauche et
 * droite suivent l'ordre de lecture. En colonnes, gauche et droite vont à la carte la plus proche en hauteur du groupe voisin.
 */
export function nextCard(boxes: readonly CardBox[], from: number, arrow: Arrow, layout: RovingOptions['layout']): number | null {
  const here = boxes[from];
  if (!here) return null;
  const step = arrow === 'ArrowUp' || arrow === 'ArrowLeft' ? -1 : 1;
  const vertical = arrow === 'ArrowUp' || arrow === 'ArrowDown';
  const neighbour = boxes[from + step]?.group === here.group ? from + step : null;
  if (layout === 'columns' ? vertical : !vertical) return neighbour;
  let best: { index: number; near: number; far: number } | null = null;
  boxes.forEach((b, index) => {
    if (b.group !== (vertical ? here.group : here.group + step)) return;
    // Colonnes : la hauteur seule compte. Grille : la ligne la plus proche d'abord, puis la colonne la plus proche.
    const near = vertical ? (b.top - here.top) * step : 0;
    if (vertical && near <= SAME_ROW) return;
    const far = vertical ? Math.abs(b.left - here.left) : Math.abs(b.top - here.top);
    if (!best || near < best.near - SAME_ROW || (Math.abs(near - best.near) <= SAME_ROW && far < best.far)) best = { index, near, far };
  });
  return (best as { index: number } | null)?.index ?? null;
}

const CONTROLS = 'button, a[href], input, select, textarea, summary';
/** Dans ces champs et ces listes ouvertes, les flèches gardent leur rôle. */
const KEEPS_ARROWS = 'input:not([type="checkbox"]), select, textarea, [contenteditable="true"], [role="group"], [role="menu"], [role="dialog"]';

/** Même commande d'une carte à l'autre : son repère (`data-gallery-focus="copy:m3"`), sinon sa balise et ses classes. */
const commandOf = (el: HTMLElement): string => el.dataset.galleryFocus?.split(':')[0] ?? `${el.tagName} ${el.className}`;

function attach(root: HTMLElement, o: RovingOptions): () => void {
  const current = new WeakMap<Element, Element>();
  const cardsOf = (group: Element) => Array.from(group.querySelectorAll<HTMLElement>(o.card));
  const sync = () => {
    for (const group of root.querySelectorAll(o.group)) {
      const cards = cardsOf(group);
      const kept = current.get(group);
      const active = cards.find((c) => c === kept) ?? cards.find((c) => c.contains(document.activeElement)) ?? cards[0];
      if (active) current.set(group, active);
      for (const card of cards) {
        for (const el of card.querySelectorAll<HTMLElement>(CONTROLS)) {
          if (card === active) el.removeAttribute('tabindex');
          else if (el.getAttribute('tabindex') !== '-1') el.setAttribute('tabindex', '-1');
        }
      }
    }
  };
  const onFocus = (e: FocusEvent) => {
    const card = (e.target as Element).closest(o.card);
    const group = card?.closest(o.group);
    if (!card || !group || current.get(group) === card) return;
    current.set(group, card);
    sync();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.isComposing) return;
    const arrow = ARROWS.find((a) => a === e.key);
    const target = e.target as HTMLElement;
    const card = target.closest<HTMLElement>(o.card);
    const inside = target.closest(KEEPS_ARROWS);
    if (!arrow || !card || (inside && card.contains(inside))) return;
    const groups = Array.from(root.querySelectorAll(o.group)).filter((g) => cardsOf(g).length > 0);
    const cards = groups.flatMap((g, group) => cardsOf(g).map((el) => ({ el, group })));
    const boxes = cards.map(({ el, group }) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, group };
    });
    const to = nextCard(
      boxes,
      cards.findIndex((c) => c.el === card),
      arrow,
      o.layout,
    );
    if (to === null) return;
    e.preventDefault();
    // La même commande sur la carte suivante (cocher une suite de cartes) ; sinon sa première commande.
    const next = cards[to]!.el;
    const kind = commandOf(target);
    const same = Array.from(next.querySelectorAll<HTMLElement>(CONTROLS)).find((el) => commandOf(el) === kind);
    (same ?? next.querySelector<HTMLElement>(CONTROLS))?.focus();
  };
  const observer = new MutationObserver(sync);
  observer.observe(root, { childList: true, subtree: true });
  root.addEventListener('focusin', onFocus);
  root.addEventListener('keydown', onKey);
  sync();
  return () => {
    observer.disconnect();
    root.removeEventListener('focusin', onFocus);
    root.removeEventListener('keydown', onKey);
  };
}

/** Pose le parcours sur l'élément de `ref`, et le repose si cet élément est remplacé. `options` : une constante du module. */
export function useRovingCards(ref: RefObject<HTMLElement | null>, options: RovingOptions): void {
  const on = useRef<{ root: HTMLElement; off: () => void } | null>(null);
  useEffect(() => {
    if (on.current?.root === ref.current) return;
    on.current?.off();
    on.current = ref.current ? { root: ref.current, off: attach(ref.current, options) } : null;
  });
  useEffect(
    () => () => {
      on.current?.off();
      on.current = null;
    },
    [],
  );
}
