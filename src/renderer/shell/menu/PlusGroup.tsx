/**
 * Groupe « Plus » du menu (A1-MENU-SIMPLE ; D-59) : un groupe de clé `plus` est rendu **replié** (`details`), ouvert
 * d'office quand la rubrique affichée en fait partie. Convention de clé, pas un champ du schéma : un poste qui ne
 * la connaît pas lit ce groupe comme un groupe ordinaire. Aucune rubrique n'est retirée : tout reste à un clic ici,
 * dans « Toutes les rubriques » et par la recherche.
 */
import { useEffect, useState, type ReactNode } from 'react';
import './MenuPlus.css';
import type { ResolvedGroup } from '../../../core/ui/resolve';
import { PLUS_GROUP } from '../../../core/ui/templates';

export const isPlusGroup = (group: Pick<ResolvedGroup, 'key'>): boolean => group.key === PLUS_GROUP.key;

/**
 * Groupes à afficher : aucun tant que les préférences se chargent. Sans cela, un espace d'équipe montrerait un instant
 * le menu « Personne seule » (le mode n'est connu qu'à la fin de la lecture).
 */
export const groupsToShow = (groups: ResolvedGroup[], loading: boolean): ResolvedGroup[] => (loading ? [] : groups);

export function PlusGroup({
  group,
  activeKey,
  entryButton,
}: {
  group: ResolvedGroup;
  activeKey: string | null;
  entryButton: (key: string, label: string, isNew: boolean) => ReactNode;
}) {
  const holdsActive = group.entries.some((e) => e.key === activeKey);
  const [open, setOpen] = useState(holdsActive);
  // La rubrique affichée est dans « Plus » (lien depuis une autre page, recherche) : le groupe s'ouvre pour la montrer.
  useEffect(() => {
    if (holdsActive) setOpen(true);
  }, [holdsActive]);
  return (
    <details className="sidebar-more" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="sidebar-group-label" id={`menu-group-${group.key}`}>
        {group.label}
      </summary>
      <ul className="sidebar-group-entries" aria-labelledby={`menu-group-${group.key}`}>
        {group.entries.map((e) => (
          <li key={e.key}>{entryButton(e.key, e.label, e.isNew)}</li>
        ))}
      </ul>
    </details>
  );
}
