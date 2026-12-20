/**
 * Menu du tableau (TL2) : « Menu du tableau ▾ » dans la ligne du mode. Entrées d'après le modèle `board-menu.ts` : seulement des
 * gestes du tableau (C6, audit du 18/12/2026 : ni export, ni historique, ni clôture du projet, qui ont leur place ailleurs) ;
 * ni « Filtrer » ni « Exporter » (ils restent où ils sont). Un menu sans entrée n'est jamais affiché.
 */
import type { BoardMenuKey } from '../../../../core/domain/board-menu';
import { MenuButton } from '../../../components/Menu';
import { BOARD_ENTRY, BOARD_MENU_BUTTON, BOARD_MENU_NAME } from './kanban-menu-messages';
import { archiveEntryWithCount } from './kanban-archive-messages';
import { RULES_ENTRY_PAUSED } from './kanban-rules-messages';
import './kanban-menu.css';

export function KanbanBoardMenu({ keys, onSelect, defaultOpen, archivedCount, rulesPaused }: { keys: BoardMenuKey[]; onSelect: (key: BoardMenuKey) => void; defaultOpen?: boolean; archivedCount?: number; rulesPaused?: boolean }) {
  if (keys.length === 0) return null;
  return (
    <MenuButton
      floating
      size="sm"
      {...(defaultOpen ? { defaultOpen } : {})}
      label={BOARD_MENU_BUTTON}
      ariaLabel={BOARD_MENU_NAME}
      testId="kanban-board-menu"
      entries={keys.map((k) => ({ key: k, label: k === 'archive' && archivedCount !== undefined ? archiveEntryWithCount(archivedCount) : k === 'rules' && rulesPaused === true ? RULES_ENTRY_PAUSED : BOARD_ENTRY[k], testId: `kanban-board-menu-${k}`, onSelect: () => onSelect(k) }))}
    />
  );
}
