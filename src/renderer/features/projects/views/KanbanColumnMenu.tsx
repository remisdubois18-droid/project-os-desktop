/** Menu de la colonne (TL2) : « … » dans l'en-tête, entrées d'après le modèle `board-menu.ts`. Absent quand il n'a aucune entrée. */
import type { ColumnMenuKey } from '../../../../core/domain/board-menu';
import { Sign } from '../../../components/icons';
import { MenuButton } from '../../../components/Menu';
import { COLUMN_ENTRY, COLUMN_MENU_BUTTON, columnMenuName } from './kanban-menu-messages';
import './kanban-menu.css';

export function KanbanColumnMenu({ label, keys, onSelect, defaultOpen, disabled }: { label: string; keys: ColumnMenuKey[]; onSelect: (key: ColumnMenuKey) => void; defaultOpen?: boolean; disabled?: Partial<Record<ColumnMenuKey, string>> }) {
  if (keys.length === 0) return null;
  return (
    <MenuButton
      floating
      size="sm"
      {...(defaultOpen ? { defaultOpen } : {})}
      bare
      label={
        <>
          <Sign kind="more" />
          <span className="sr-only">{COLUMN_MENU_BUTTON}</span>
        </>
      }
      ariaLabel={columnMenuName(label)}
      testId="kanban-col-menu"
      entries={keys.map((k) => ({ key: k, label: COLUMN_ENTRY[k], testId: `kanban-col-menu-${k}`, onSelect: () => onSelect(k), ...(disabled?.[k] ? { disabled: disabled[k]! } : {}) }))}
    />
  );
}
