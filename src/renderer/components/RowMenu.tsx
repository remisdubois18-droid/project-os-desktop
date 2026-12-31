/**
 * Clic droit sur une ligne de registre qui n'est pas un élément du projet ouvert (D-1541) : une demande, une personne, un projet, un élément d'un autre
 * projet. Mêmes touches et mêmes exceptions que le menu d'un élément (`ItemMenu`).
 */
import { useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { ContextMenu } from './ContextMenu';
import type { MenuEntry } from './Menu';
import { spotIn, useTextTarget } from './menu-spot';
import { useCopyLink, type CopyLink } from './use-copy-link';

type Entries = (copyLink: CopyLink) => readonly MenuEntry[];

interface Open {
  at: { x: number; y: number };
  back: HTMLElement | null;
  label: string;
  entries: Entries;
}

export interface RowMenu {
  /** À donner à `onContextMenu` de la ligne. `label` : ce que la ligne porte. */
  on: (label: string, entries: Entries) => (e: MouseEvent<HTMLElement>) => void;
  /** Le menu ouvert, à poser à côté du tableau. */
  menu: ReactNode;
}

export function useRowMenu(): RowMenu {
  const [open, setOpen] = useState<Open | null>(null);
  const onText = useTextTarget();
  const count = useRef(0);
  return {
    on: (label, entries) => (e) => {
      const el = e.currentTarget;
      if (e.defaultPrevented || !(e.target instanceof Element) || !el.contains(e.target) || onText(e.target)) return;
      // Une fenêtre ouverte par la ligne est dans la ligne : son clic droit n'est pas pour elle.
      const dialog = e.target.closest('[role="dialog"]');
      if (dialog && el.contains(dialog)) return;
      e.preventDefault();
      const active = document.activeElement;
      count.current += 1;
      setOpen({ at: spotIn(el, e), back: active instanceof HTMLElement && el.contains(active) ? active : el.querySelector<HTMLElement>('.link-button, button'), label, entries });
    },
    menu: open && <OpenMenu key={count.current} {...open} onClose={() => setOpen(null)} />,
  };
}

function OpenMenu({ entries, label, ...at }: Open & { onClose: () => void }) {
  return <ContextMenu {...at} label={`Menu de ${label}`} entries={entries(useCopyLink())} />;
}
