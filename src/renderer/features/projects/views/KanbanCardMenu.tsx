/**
 * Menu d'une carte du tableau (C6, audit du 18/12/2026, PIL-10 et GES-09) : un seul petit bouton « ⋯ » remplace les boutons
 * « Étiquettes » et « Archiver » qui se répétaient sur chaque carte. Le bouton reste **visible** et à sa place dans la carte (D-392 :
 * un bouton caché jusqu'au survol, posé sur la carte, prenait les clics destinés au titre) ; il ne recouvre jamais le titre.
 * Entrées : « Étiquettes… » (ou « Modifier les étiquettes… ») et « Archiver la carte » ; une entrée absente n'est pas montrée.
 * Les identifiants d'essai des entrées gardent ceux des anciens boutons (`kanban-labels-open`, `kanban-card-archive`).
 */
import type { MenuEntry } from '../../../components/Menu';
import { MenuButton } from '../../../components/Menu';
import './kanban-card-menu.css';
import { CARD_ARCHIVE_BUSY, CARD_ARCHIVE_ENTRY, CARD_MENU_BUTTON, cardLabelsEntry, cardMenuName } from './kanban-menu-messages';

export interface KanbanCardMenuProps {
  itemRef: string;
  title: string;
  /** « Étiquettes… » : absent sans le droit ou en lecture seule. */
  labels?: { hasLabels: boolean; onOpen: () => void } | undefined;
  /** « Archiver la carte » : absent sans le droit ou en lecture seule ; `busy` : archivage en cours, l'entrée dit pourquoi elle attend. */
  archive?: { busy: boolean; onArchive: () => void } | undefined;
  /** Pour l'essai de rendu statique : le menu est ouvert d'emblée. */
  defaultOpen?: boolean;
}

export function KanbanCardMenu({ itemRef, title, labels, archive, defaultOpen }: KanbanCardMenuProps) {
  const entries: MenuEntry[] = [];
  if (labels) entries.push({ key: 'labels', label: cardLabelsEntry(labels.hasLabels), testId: 'kanban-labels-open', onSelect: labels.onOpen });
  if (archive) entries.push({ key: 'archive', label: CARD_ARCHIVE_ENTRY, testId: 'kanban-card-archive', onSelect: archive.onArchive, ...(archive.busy ? { disabled: CARD_ARCHIVE_BUSY } : {}) });
  if (entries.length === 0) return null;
  return (
    <span className="kanban-card-menu">
      <MenuButton floating size="sm" label={CARD_MENU_BUTTON} ariaLabel={cardMenuName(itemRef, title)} testId="kanban-card-menu" entries={entries} {...(defaultOpen ? { defaultOpen } : {})} />
    </span>
  );
}
