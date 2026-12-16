/**
 * Menu du projet ouvert (D-348) : à la place de la barre d'onglets et de son menu « Plus » (D-260), les rubriques du projet
 * sont un menu dans la barre de gauche, rangé en familles (Piloter, Gouverner, Produire ; `projectNavGroups`). Chaque
 * rubrique est un bouton ; celle qui est affichée porte `aria-current="page"`. Choisir une rubrique appelle `onChange(clé)`,
 * comme un clic d'onglet avant (garde « saisie non enregistrée » UI-02 comprise, côté `ProjectPage`). Le nom du projet et
 * « Changer de projet » sont au-dessus, posés par le cadre de l'espace.
 *
 * B2 de l'audit du 16/12 (UX-N01, D-370) : les rubriques d'usage plus rare (`secondary`) sont rangées derrière un bouton
 * « Plus (n) » à la fin de leur famille ; il déplie la famille entière, dans son ordre, et devient « Moins ». Les familles dépliées
 * sont gardées sur ce poste (préférence d'affichage, `localStorage`). La rubrique affichée reste toujours visible, même rangée.
 *
 * Aide d'essai (`tests/e2e/helpers/onglets-projet.ts`) : chaque rubrique porte sa clé (`data-tab`), sa famille
 * (`data-famille`) et son rang d'affichage (`data-rang`) ; chaque bouton « Plus » porte `data-plus` (clé de la famille).
 */
import { useId, useState } from 'react';
import './project-menu.css';

export interface ProjectMenuGroup<K extends string> {
  key: string;
  label: string;
  tabs: { key: K; label: string; secondary?: true }[];
}

/** Nom lu du menu du projet. */
export const PROJECT_MENU_LABEL = 'Menu du projet';

/** Clé de la préférence du poste : familles dépliées du menu du projet (tableau de clés de famille). */
export const PROJECT_MENU_UNFOLDED_KEY = 'project-os.menu-projet.familles-depliees';

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** Familles dépliées gardées sur le poste ; toute valeur illisible vaut « aucune ». */
export function readUnfolded(): Set<string> {
  try {
    const raw = storage()?.getItem(PROJECT_MENU_UNFOLDED_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === 'string') : []);
  } catch {
    return new Set();
  }
}

function writeUnfolded(keys: Set<string>): void {
  try {
    storage()?.setItem(PROJECT_MENU_UNFOLDED_KEY, JSON.stringify([...keys].sort()));
  } catch {
    // Préférence d'affichage seulement : un poste qui refuse l'écriture garde le choix pour la session.
  }
}

/**
 * Rubriques montrées d'une famille : toutes si elle est dépliée ; sinon les rubriques d'usage courant, plus la rubrique affichée
 * si elle est rangée. `hidden` : nombre de rubriques rangées derrière « Plus ».
 */
export function shownTabs<T extends { key: string; secondary?: true }>(tabs: readonly T[], unfolded: boolean, active: string): { shown: T[]; hidden: number } {
  if (unfolded) return { shown: [...tabs], hidden: 0 };
  const shown = tabs.filter((t) => !t.secondary || t.key === active);
  return { shown, hidden: tabs.length - shown.length };
}

export function ProjectMenu<K extends string>({ groups, active, onChange }: { groups: ProjectMenuGroup<K>[]; active: K; onChange: (key: K) => void }) {
  const base = useId();
  const [unfolded, setUnfolded] = useState<Set<string>>(readUnfolded);
  const toggle = (key: string) => {
    const next = new Set(unfolded);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    writeUnfolded(next);
    setUnfolded(next);
  };
  let rang = 0;
  return (
    <nav className="project-menu" aria-label={PROJECT_MENU_LABEL}>
      {groups
        .filter((g) => g.tabs.length > 0)
        .map((g) => {
          const foldable = g.tabs.some((t) => t.secondary);
          const open = unfolded.has(g.key);
          const { shown, hidden } = shownTabs(g.tabs, open || !foldable, active);
          const listId = `${base}-${g.key}-list`;
          return (
            <div key={g.key} className="sidebar-group" data-group={g.key}>
              <span className="sidebar-group-label" id={`${base}-${g.key}`}>
                {g.label}
              </span>
              <ul className="sidebar-group-entries" id={listId} aria-labelledby={`${base}-${g.key}`}>
                {shown.map((t) => (
                  <li key={t.key}>
                    <button
                      type="button"
                      className={t.key === active ? 'nav-item active' : 'nav-item'}
                      aria-current={t.key === active ? 'page' : undefined}
                      data-tab={t.key}
                      data-famille={g.label}
                      data-rang={rang++}
                      onClick={() => onChange(t.key)}
                    >
                      <span className="nav-label">{t.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {foldable && (open || hidden > 0) && (
                <button
                  type="button"
                  className="project-menu-more"
                  aria-expanded={open}
                  aria-controls={listId}
                  data-plus={g.key}
                  title={open ? `Ranger les rubriques moins courantes de « ${g.label} »` : `Afficher les autres rubriques de « ${g.label} »`}
                  onClick={() => toggle(g.key)}
                >
                  {open ? 'Moins' : `Plus (${hidden})`}
                  <span className="sr-only">{` : rubriques de « ${g.label} »`}</span>
                </button>
              )}
            </div>
          );
        })}
    </nav>
  );
}
