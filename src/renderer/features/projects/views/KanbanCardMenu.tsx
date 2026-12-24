/** Menu « … » d'une carte (D-554) : les gestes courants sans ouvrir la fiche. Le clic droit sur la carte ouvre le même menu. */
import { Sign } from '../../../components/icons';
import { MenuButton } from '../../../components/Menu';

export type CardMenuKey = 'open' | 'edit' | 'move' | 'labels' | 'cover' | 'copy' | 'archive';

export const CARD_ENTRY: Record<CardMenuKey, string> = {
  open: 'Ouvrir',
  edit: 'Modifier rapidement…',
  move: 'Déplacer vers…',
  labels: 'Étiquettes…',
  cover: 'Couverture…',
  copy: 'Copier la carte',
  archive: 'Archiver',
};
export const cardMenuName = (itemRef: string): string => `Menu de ${itemRef}`;

/** Entrées d'une carte, dans l'ordre d'affichage ; une carte qui ne se modifie pas n'a pas de menu. */
export function cardMenuKeys(can: { write: boolean; labels: boolean; cover: boolean; archive: boolean }): CardMenuKey[] {
  if (!can.write) return [];
  return ['open', 'edit', 'move', ...(can.labels ? (['labels'] as const) : []), ...(can.cover ? (['cover'] as const) : []), 'copy', ...(can.archive ? (['archive'] as const) : [])];
}

export function KanbanCardMenu({ itemRef, keys, onSelect }: { itemRef: string; keys: readonly CardMenuKey[]; onSelect: (key: CardMenuKey) => void }) {
  return (
    <MenuButton
      floating
      bare
      testId="kanban-card-menu"
      ariaLabel={cardMenuName(itemRef)}
      label={<Sign kind="more" />}
      entries={keys.map((key) => ({ key, label: CARD_ENTRY[key], testId: `kanban-card-menu-${key}`, separatorBefore: key === 'copy', onSelect: () => onSelect(key) }))}
    />
  );
}
