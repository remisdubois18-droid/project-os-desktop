/**
 * Menu du tableau (TL2) : « Menu du tableau ▾ » dans la ligne du mode. Entrées d'après le modèle `board-menu.ts` (étiquettes,
 * historique du projet, clôturer ou rouvrir le projet) ; ni « Filtrer » ni « Exporter » (ils restent où ils sont). Un menu sans
 * entrée n'est jamais affiché ; un projet archivé dit pourquoi aucune entrée de clôture n'est proposée.
 */
import { boardMenuNote, type BoardMenuKey } from '../../../../core/domain/board-menu';
import { MenuButton } from '../../../components/Menu';
import { Button, Modal } from '../../../components/ui';
import type { ProjectContext } from '../../types';
import { ClosureDialog, PHASES_FIRST_NOTE, ReopenDialog, closureBlockedNote, closureKinds, closureLines, closureWhy } from '../ClosurePanel';
import { CheckList } from '../PhasesTab';
import { BOARD_ARCHIVED_NOTE, BOARD_ENTRY, BOARD_MENU_BUTTON, BOARD_MENU_NAME, CLOSE_CHECKS_UNREADABLE, CLOSE_DISMISS, CLOSE_SEE_CHECKS, CLOSE_TITLE } from './kanban-menu-messages';
import { archiveEntryWithCount } from './kanban-archive-messages';
import { RULES_ENTRY_PAUSED } from './kanban-rules-messages';
import type { ClosureEntry } from './use-closure-entry';
import './kanban-menu.css';

export function KanbanBoardMenu({ keys, status, copy, onSelect, defaultOpen, archivedCount, rulesPaused }: { keys: BoardMenuKey[]; status: 'active' | 'closed' | 'archived'; copy: boolean; onSelect: (key: BoardMenuKey) => void; defaultOpen?: boolean; archivedCount?: number; rulesPaused?: boolean }) {
  if (keys.length === 0) return null;
  const note = boardMenuNote({ status, copy });
  return (
    <>
      <MenuButton
        floating
        size="sm"
        {...(defaultOpen ? { defaultOpen } : {})}
        label={BOARD_MENU_BUTTON}
        ariaLabel={BOARD_MENU_NAME}
        testId="kanban-board-menu"
        entries={keys.map((k) => ({ key: k, label: k === 'archive' && archivedCount !== undefined ? archiveEntryWithCount(archivedCount) : k === 'rules' && rulesPaused === true ? RULES_ENTRY_PAUSED : BOARD_ENTRY[k], testId: `kanban-board-menu-${k}`, onSelect: () => onSelect(k) }))}
      />
      {note && (
        <span className="small muted" data-testid="kanban-board-menu-note">
          {BOARD_ARCHIVED_NOTE}
        </span>
      )}
    </>
  );
}

/** Fenêtres des entrées de clôture : celles de la fiche du projet ; si la clôture n'est pas possible, la fenêtre dit pourquoi avec les mots de la fiche. */
export function ClosureEntryDialogs({ ctx, entry }: { ctx: ProjectContext; entry: ClosureEntry }) {
  const { shown, close } = entry;
  if (!shown) return null;
  if (shown.kind === 'reopen') return <ReopenDialog project={ctx.project} onClose={close} />;
  const o = shown.overview;
  const kinds = o ? closureKinds(o) : [];
  if (o && kinds.length > 0) return <ClosureDialog project={ctx.project} kinds={kinds} why={closureWhy(o, kinds)} remaining={closureLines(ctx)} onClose={close} />;
  return (
    <Modal
      title={CLOSE_TITLE}
      onClose={close}
      footer={
        <>
          <Button
            onClick={() => {
              close();
              ctx.showTab('sheet');
            }}
          >
            {CLOSE_SEE_CHECKS}
          </Button>
          <Button variant="primary" onClick={close}>
            {CLOSE_DISMISS}
          </Button>
        </>
      }
    >
      {o ? (
        <>
          {!o.phasesComplete && <p className="small">{PHASES_FIRST_NOTE}</p>}
          <CheckList checks={o.checks} ctx={ctx} />
          {/* Approbation réservée à un autre compte (mandat D-288) : la raison du noyau, pas la phrase des prérequis. */}
          <p className="small muted">{closureBlockedNote(o)}</p>
        </>
      ) : (
        <p className="small">{CLOSE_CHECKS_UNREADABLE}</p>
      )}
    </Modal>
  );
}
