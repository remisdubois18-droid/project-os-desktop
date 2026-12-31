/**
 * Menu du clic droit, posé où la souris a cliqué (D-1389). Mêmes touches que `MenuButton`. Il passe devant tout (`popover`) : ni un tableau
 * qui défile ni une fiche ouverte ne le coupent. La page derrière reste en place ; un clic ailleurs, un défilement ou Échap le ferment.
 */
import { useEffect, useId, useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import { MenuEntries, moveInMenu, type MenuEntry } from './Menu';

const MARGIN = 8;

export interface ContextMenuProps {
  /** Endroit cliqué, dans la fenêtre. */
  at: { x: number; y: number };
  label: string;
  entries: readonly MenuEntry[];
  /** Ce qui reçoit le clavier quand le menu se ferme. */
  back: HTMLElement | null;
  onClose: () => void;
}

export function ContextMenu({ at, label, entries, back, onClose }: ContextMenuProps) {
  const list = useRef<HTMLUListElement>(null);
  const id = useId();
  const latest = useRef(onClose);
  latest.current = onClose;
  const items = () => [...(list.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];
  useLayoutEffect(() => {
    const el = list.current!;
    el.showPopover();
    const { offsetWidth: w, offsetHeight: h } = el;
    // Sans place à droite ou dessous, il s'ouvre de l'autre côté du curseur.
    const fit = (from: number, size: number, room: number) => Math.max(MARGIN, from + size + MARGIN <= room ? from : from - size);
    el.style.left = `${fit(at.x, w, window.innerWidth)}px`;
    el.style.top = `${fit(at.y, h, window.innerHeight)}px`;
    items()[0]?.focus({ preventScroll: true });
  }, [at.x, at.y]);
  useEffect(() => {
    const away = (e: Event) => {
      if (!(e.target instanceof Node && list.current?.contains(e.target))) latest.current();
    };
    const gone = () => latest.current();
    document.addEventListener('mousedown', away, true);
    // Un défilement d'avant l'ouverture s'annonce à l'image suivante : il ne ferme pas le menu.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => window.addEventListener('scroll', away, true));
    });
    window.addEventListener('resize', gone);
    window.addEventListener('blur', gone);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('mousedown', away, true);
      window.removeEventListener('scroll', away, true);
      window.removeEventListener('resize', gone);
      window.removeEventListener('blur', gone);
    };
  }, []);
  const close = () => {
    if (back?.isConnected) back.focus({ preventScroll: true });
    onClose();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    // Une touche du menu n'est pas pour la page.
    e.stopPropagation();
    if (e.key === 'Escape' || e.key === 'Tab') {
      if (e.key === 'Escape') e.preventDefault();
      return close();
    }
    moveInMenu(e, items());
  };
  return (
    <ul ref={list} popover="manual" className="menu context-menu" role="menu" aria-label={label} onKeyDown={onKeyDown} onContextMenu={(e) => e.preventDefault()}>
      <MenuEntries
        entries={entries}
        listId={id}
        onPick={(entry) => {
          close();
          entry.onSelect();
        }}
      />
    </ul>
  );
}
