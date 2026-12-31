/**
 * Menu de gauche d'une partie de l'application. Présentation « Groupes à ouvrir » (D-815) : un seul groupe ouvert à la fois, celui de la
 * rubrique affichée au départ ; un groupe d'une seule rubrique la montre directement.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { SpaceKey, SpaceMenuGroup } from '../../../core/ui/spaces';
import { Sign } from '../../components/icons';
import { NewDot, newTitle } from '../../components/new-dot';

export interface MenuEntry {
  key: string;
  label: string;
  /** Favori d'un projet précis (D-1417) : le nom du projet, sous celui de la rubrique. */
  project?: string;
}

export function SpaceMenu({
  space,
  favorites,
  groups,
  marked,
  folding,
  fresh,
  entry,
  onChooseFavorites,
  children,
}: {
  space: SpaceKey;
  /** Rubriques favorites (D-1103), au-dessus des groupes ; elles restent aussi à leur place habituelle. */
  favorites: readonly MenuEntry[];
  groups: readonly SpaceMenuGroup<MenuEntry>[];
  /** Rubrique affichée. */
  marked: string | null;
  folding: boolean;
  /** Fonctions nouvelles, par rubrique (D-1415) : un groupe replié porte le point des siennes. */
  fresh?: ReadonlyMap<string, readonly string[]>;
  entry(e: MenuEntry, favorite?: boolean): ReactNode;
  /** Ouvre la fenêtre des favoris : en tête du menu dès qu'il y en a un. */
  onChooseFavorites(): void;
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
      {favorites.length > 0 && (
        <li className="sidebar-group" data-menu-favorites="">
          <div className="favorites-head">
            <span className="sidebar-group-label" id="menu-group-favoris">
              Favoris
            </span>
            <button type="button" className="sidebar-link" aria-label="Modifier mes favoris" onClick={onChooseFavorites}>
              Modifier
            </button>
          </div>
          <ul className="sidebar-group-entries" aria-labelledby="menu-group-favoris">
            {favorites.map((e) => (
              <li key={e.key}>{entry(e, true)}</li>
            ))}
          </ul>
        </li>
      )}
      {groups.map((g) => {
        const foldable = folding && g.label !== null && g.entries.length > 1;
        const shown = !foldable || g.key === open;
        const labelId = g.label && !(folding && !foldable) ? `menu-group-${g.key}` : undefined;
        return (
          <li key={g.key} className={foldable ? 'sidebar-group sidebar-group-fold' : 'sidebar-group'}>
            {foldable ? (
              <button type="button" className={!shown && g.key === home ? 'nav-item sidebar-group-toggle active' : 'nav-item sidebar-group-toggle'} aria-current={g.key === home ? 'true' : undefined} id={labelId} aria-expanded={shown} aria-controls={shown ? `menu-entries-${g.key}` : undefined} title={shown ? undefined : newTitle(g.entries.flatMap((e) => fresh?.get(e.key) ?? []))} onClick={() => setOpen(shown ? null : g.key)}>
                <span className="nav-label">{g.label}</span>
                {!shown && <NewDot of={g.entries.flatMap((e) => fresh?.get(e.key) ?? [])} />}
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
