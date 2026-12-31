/**
 * Menu du projet ouvert (D-348, puis S6 de l'audit de simplicité, D-443) : dans la barre de gauche, les **espaces** du projet
 * (huit au plus : Tableau de bord, Tâches, Planning, Risques et décisions, Réunions et communication, Budget et achats, Documents,
 * Fiche projet ; `projectNavGroups`). Seul l'espace ouvert déplie ses rubriques, juste sous lui : on ne voit que ce qui touche au
 * sujet de l'espace. Un espace d'une seule rubrique n'a pas de sous-liste : son bouton ouvre directement la rubrique.
 *
 * Choisir un espace appelle `onSpace(espace)` (la page ouvre la dernière rubrique de l'espace dans la session, sinon la première) ;
 * choisir une rubrique appelle `onChange(clé)`, garde « saisie non enregistrée » UI-02 comprise, côté `ProjectPage`. La rubrique
 * affichée porte `aria-current="page"` ; le bouton de l'espace qui la contient porte `aria-current="true"` (ou `"page"` s'il est
 * lui-même la rubrique). Le nom du projet et « Autre projet » sont au-dessus, posés par le cadre de l'espace.
 *
 * Aide d'essai (`tests/e2e/helpers/onglets-projet.ts`) : chaque espace porte sa clé (`data-espace`) et la liste de ses rubriques
 * (`data-rubriques`, JSON `[{ key, label }]`) ; chaque bouton qui ouvre une rubrique porte sa clé (`data-tab`) et son nom
 * (`data-rubrique`).
 */
import { useEffect, useRef, useState } from 'react';
import { MenuIcon, Sign } from '../../../components/icons';
import { NewDot, newTitle } from '../../../components/new-dot';
import { seeTab, useNewMarks, useNewTabs } from '../../../shell/new-marks';
import { meaningInLabel } from '../../../../core/ui/lexique';
import './project-menu.css';

export interface ProjectMenuGroup<K extends string> {
  key: string;
  label: string;
  /** Phrase d'aide : ce que l'espace permet de faire (info-bulle). */
  purpose?: string;
  tabs: { key: K; label: string; /** Rangée sous « Voir N de plus » (D-1185). */ rare?: boolean }[];
}

/** Rubrique « Éléments supprimés » (module trash) : lien du même nom sous le menu (NOV-19). */
export const TRASH_TAB = 'tab:trash';

/** Espaces du menu dont la personne a demandé toutes les rubriques (D-1185) : gardé sur ce poste, pour tous les projets. */
const MORE_KEY = 'projectos.ui.project-menu.more';
function readMore(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(MORE_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Rubriques rangées d'un espace : rien si une seule serait cachée (le bouton prendrait sa place) ; jamais la rubrique affichée. */
export function foldedTabs<K extends string>(group: ProjectMenuGroup<K>, active: K): ProjectMenuGroup<K>['tabs'] {
  const rare = group.tabs.filter((t) => t.rare && t.key !== active);
  return rare.length > 1 && rare.length < group.tabs.length ? rare : [];
}

/** Nom lu du menu du projet. */
export const PROJECT_MENU_LABEL = 'Menu du projet';

export function ProjectMenu<K extends string>({
  groups,
  active,
  onChange,
  onSpace,
  onAddSpace,
  favorite,
}: {
  groups: ProjectMenuGroup<K>[];
  active: K;
  onChange: (key: K) => void;
  onSpace: (group: ProjectMenuGroup<K>) => void;
  /** D-783 : ouvre « Ajouter une rubrique » ; absent quand la personne ne peut pas changer la méthode du projet. */
  onAddSpace?: (() => void) | undefined;
  /** Étoile de la rubrique ouverte (D-1417) ; absente quand cette rubrique ne peut pas être un favori. */
  favorite?: { on: boolean; toggle(): void } | undefined;
}) {
  const fresh = useNewTabs(groups);
  const marks = useNewMarks();
  useEffect(() => seeTab(groups, active), [groups, active, marks]);
  const star = favorite && (
    <button type="button" className="project-menu-star" aria-pressed={favorite.on} aria-label="Rubrique favorite" title={favorite.on ? 'Retirer cette rubrique de vos favoris' : 'Mettre cette rubrique dans vos favoris'} onClick={favorite.toggle}>
      <Sign kind={favorite.on ? 'starred' : 'star'} />
    </button>
  );
  // D-644 : l'espace ouvert qui la liste déjà la montre seul, le lien du bas ferait doublon.
  const [more, setMore] = useState(readMore);
  const toggleMore = (space: string) => {
    const next = more.includes(space) ? more.filter((s) => s !== space) : [...more, space];
    setMore(next);
    try {
      localStorage.setItem(MORE_KEY, JSON.stringify(next));
    } catch {
      // Stockage indisponible : le choix vaut jusqu'à la fermeture.
    }
  };
  const visibleTabs = (g: ProjectMenuGroup<K>) => (more.includes(g.key) ? g.tabs : g.tabs.filter((t) => !foldedTabs(g, active).includes(t)));
  const trashListed = groups.some((g) => g.tabs.length > 1 && visibleTabs(g).some((t) => t.key === TRASH_TAB) && g.tabs.some((t) => t.key === active));
  const trash = trashListed ? undefined : groups.flatMap((g) => g.tabs).find((t) => t.key === TRASH_TAB);
  // Le lien du bas s'en va quand son espace s'ouvre : le focus suit, sur la rubrique du même nom.
  const nav = useRef<HTMLElement>(null);
  const fromTrashLink = useRef(false);
  useEffect(() => {
    if (!fromTrashLink.current || active !== TRASH_TAB) return;
    fromTrashLink.current = false;
    nav.current?.querySelector<HTMLElement>(`[data-tab="${TRASH_TAB}"]`)?.focus();
  }, [active]);
  return (
    <nav ref={nav} className="project-menu project-spaces" aria-label={PROJECT_MENU_LABEL}>
      <ul className="project-spaces-list">
        {groups
          .filter((g) => g.tabs.length > 0)
          .map((g) => {
            const single = g.tabs.length === 1 ? g.tabs[0]! : null;
            const open = g.tabs.some((t) => t.key === active);
            const current = open ? (single ? 'page' : 'true') : undefined;
            const folded = foldedTabs(g, active);
            // Fonctions nouvelles de l'espace fermé ; ouvert, chaque rubrique porte la sienne.
            const dots = single || !open ? g.tabs.flatMap((t) => fresh.get(t.key) ?? []) : undefined;
            return (
              <li key={g.key} className={open ? 'project-space open' : 'project-space'}>
                <button
                  type="button"
                  className={current === 'page' ? 'nav-item project-space-button active' : 'nav-item project-space-button'}
                  aria-current={current}
                  data-espace={g.key}
                  data-rubriques={JSON.stringify(g.tabs.map((t) => ({ key: t.key, label: t.label })))}
                  {...(single ? { 'data-tab': single.key, 'data-rubrique': single.label } : {})}
                  {...(single ? {} : { 'aria-expanded': open, ...(open ? { 'aria-controls': `project-space-${g.key}` } : {}) })}
                  title={newTitle(dots, g.purpose)}
                  // Reclic sur l'espace déjà ouvert : rien ne change (sa rubrique ouverte garde son point et sa saisie).
                  onClick={() => (single ? onChange(single.key) : open ? onChange(active) : onSpace(g))}
                >
                  <MenuIcon entryKey={`projet:${g.key}`} />
                  <span className="nav-label">{g.label}</span>
                  <NewDot of={dots} />
                </button>
                {open && single && star}
                {open && !single && (
                  <ul className="project-space-tabs" id={`project-space-${g.key}`} aria-label={`Rubriques de « ${g.label} »`}>
                    {visibleTabs(g).map((t) => (
                      <li key={t.key}>
                        <button
                          type="button"
                          className={t.key === active ? 'nav-item project-space-tab active' : 'nav-item project-space-tab'}
                          aria-current={t.key === active ? 'page' : undefined}
                          data-tab={t.key}
                          data-rubrique={t.label}
                          title={newTitle(fresh.get(t.key), meaningInLabel(t.label))}
                          onClick={() => onChange(t.key)}
                        >
                          <span className="nav-label">{t.label}</span>
                          <NewDot of={fresh.get(t.key)} />
                        </button>
                        {t.key === active && star}
                      </li>
                    ))}
                    {folded.length > 0 && (
                      <li>
                        <button
                          type="button"
                          className="sidebar-link project-space-more"
                          data-testid="project-menu-more"
                          aria-expanded={more.includes(g.key)}
                          title={newTitle(more.includes(g.key) ? undefined : folded.flatMap((t) => fresh.get(t.key) ?? []), folded.map((t) => t.label).join(', '))}
                          onClick={() => toggleMore(g.key)}
                        >
                          {more.includes(g.key) ? 'Voir moins' : `Voir ${folded.length} de plus`}
                          {!more.includes(g.key) && <NewDot of={folded.flatMap((t) => fresh.get(t.key) ?? [])} />}
                        </button>
                      </li>
                    )}
                  </ul>
                )}
              </li>
            );
          })}
      </ul>
      {onAddSpace && (
        <button type="button" className="sidebar-link project-menu-add" data-testid="project-menu-add-space" onClick={onAddSpace}>
          Ajouter une rubrique…
        </button>
      )}
      {/* Audit du 21/12/2026 (NOV-19) : la corbeille du projet à un clic, en bas du menu — seulement si la rubrique existe
          (pas sur une copie de projet, qui n'a pas d'onglets de modules). */}
      {trash && (
        <button
          type="button"
          className="sidebar-link project-menu-trash"
          data-testid="project-menu-trash"
          aria-current={trash.key === active ? 'page' : undefined}
          onClick={() => {
            fromTrashLink.current = true;
            onChange(trash.key);
          }}
        >
          Éléments supprimés
        </button>
      )}
    </nav>
  );
}
