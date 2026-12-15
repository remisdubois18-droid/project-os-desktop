/**
 * Menu du projet ouvert (D-348) : à la place de la barre d'onglets et de son menu « Plus » (D-260), les rubriques du projet
 * sont un menu dans la barre de gauche, rangé en familles (Piloter, Gouverner, Produire ; `projectNavGroups`). Chaque
 * rubrique est un bouton ; celle qui est affichée porte `aria-current="page"`. Choisir une rubrique appelle `onChange(clé)`,
 * comme un clic d'onglet avant (garde « saisie non enregistrée » UI-02 comprise, côté `ProjectPage`). Le nom du projet et
 * « Changer de projet » sont au-dessus, posés par le cadre de l'espace.
 *
 * Aide d'essai (`tests/e2e/helpers/onglets-projet.ts`) : chaque rubrique porte sa clé (`data-tab`), sa famille
 * (`data-famille`) et son rang d'affichage (`data-rang`).
 */
import { useId } from 'react';

export interface ProjectMenuGroup<K extends string> {
  key: string;
  label: string;
  tabs: { key: K; label: string }[];
}

/** Nom lu du menu du projet. */
export const PROJECT_MENU_LABEL = 'Menu du projet';

export function ProjectMenu<K extends string>({ groups, active, onChange }: { groups: ProjectMenuGroup<K>[]; active: K; onChange: (key: K) => void }) {
  const base = useId();
  let rang = 0;
  return (
    <nav className="project-menu" aria-label={PROJECT_MENU_LABEL}>
      {groups
        .filter((g) => g.tabs.length > 0)
        .map((g) => (
          <div key={g.key} className="sidebar-group" data-group={g.key}>
            <span className="sidebar-group-label" id={`${base}-${g.key}`}>
              {g.label}
            </span>
            <ul className="sidebar-group-entries" aria-labelledby={`${base}-${g.key}`}>
              {g.tabs.map((t) => (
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
          </div>
        ))}
    </nav>
  );
}
