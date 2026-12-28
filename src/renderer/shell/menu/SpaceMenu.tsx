/**
 * Menu de gauche d'une partie de l'application. Présentation « Groupes à ouvrir » (D-815) : un seul groupe ouvert à la fois, celui de la
 * rubrique affichée au départ ; un groupe d'une seule rubrique la montre directement.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { SpaceKey, SpaceMenuGroup } from '../../../core/ui/spaces';
import { Sign } from '../../components/icons';

export interface MenuEntry {
  key: string;
  label: string;
}

export function SpaceMenu({
  space,
  groups,
  marked,
  folding,
  entry,
  children,
}: {
  space: SpaceKey;
  groups: readonly SpaceMenuGroup<MenuEntry>[];
  /** Rubrique affichée. */
  marked: string | null;
  folding: boolean;
  entry(e: MenuEntry): ReactNode;
  children?: ReactNode;
}) {
  const home = groups.find((g) => g.entries.some((e) => e.key === marked))?.key;
  const [open, setOpen] = useState<string | null>(home ?? groups[0]?.key ?? null);
  // Une rubrique ouverte d'ailleurs (recherche, lien, autre partie) ouvre son groupe.
  // « Aide » n'est dans aucun groupe : le groupe ouvert le reste.
  const shownSpace = useRef(space);
  const first = groups[0]?.key ?? null;
  useEffect(() => {
    if (home) setOpen(home);
    else if (shownSpace.current !== space) setOpen(first);
    shownSpace.current = space;
  }, [home, marked, space, first]);
  return (
    <ul className="sidebar-nav" data-space-menu={space}>
      {groups.map((g) => {
        const foldable = folding && g.label !== null && g.entries.length > 1;
        const shown = !foldable || g.key === open;
        const labelId = g.label && !(folding && !foldable) ? `menu-group-${g.key}` : undefined;
        return (
          <li key={g.key} className={foldable ? 'sidebar-group sidebar-group-fold' : 'sidebar-group'}>
            {foldable ? (
              <button type="button" className={!shown && g.key === home ? 'nav-item sidebar-group-toggle active' : 'nav-item sidebar-group-toggle'} aria-current={g.key === home ? 'true' : undefined} id={labelId} aria-expanded={shown} aria-controls={shown ? `menu-entries-${g.key}` : undefined} onClick={() => setOpen(shown ? null : g.key)}>
                <span className="nav-label">{g.label}</span>
                <Sign kind="open" />
              </button>
            ) : (
              labelId && (
                <span className="sidebar-group-label" id={labelId}>
                  {g.label}
                </span>
              )
            )}
            {shown && (
              <ul className="sidebar-group-entries" id={`menu-entries-${g.key}`} {...(labelId ? { 'aria-labelledby': labelId } : {})}>
                {g.entries.map((e) => (
                  <li key={e.key}>{entry(e)}</li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
      {children}
    </ul>
  );
}
