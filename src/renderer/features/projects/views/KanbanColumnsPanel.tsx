/**
 * Fenêtre « Colonnes » du tableau (D1B, K-LIBRE, UC-16, UC-37) : renommer, monter, descendre, retirer les colonnes du tableau,
 * quelle que soit la méthode du projet. Toute commande a une voie au clavier et sans glisser (boutons « Monter » et
 * « Descendre »). Les écritures sont des valeurs absolues ; un verrou évite le double envoi. Le retrait est définitif : la boîte
 * de retrait le dit. La première colonne reçoit les cartes nouvelles et ne se retire pas.
 */
import { useEffect, useRef, useState } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import { compareFreeColumns, freeBoardColumns, rankForColumnMove, validateColumnLabel, validateRemoveColumn, type FreeColumn } from '../../../../core/domain/board';
import { call, toApiError } from '../../../api/client';
import { useToast } from '../../../components/toast';
import { Button, FormField, Modal } from '../../../components/ui';
import { plural } from '../../../components/text';
import {
  COLUMNS_CLOSE,
  COLUMNS_TITLE,
  COLUMN_DOWN,
  COLUMN_RENAME,
  COLUMN_RENAME_CANCEL,
  COLUMN_RENAME_FIELD,
  COLUMN_RENAME_SAVE,
  COLUMN_REMOVE,
  COLUMN_UP,
  ORDER_IMPOSSIBLE,
  REMOVE_CANCEL,
  REMOVE_CONFIRM,
  REMOVE_DESTINATION,
  REMOVE_FINAL,
  removeAsk,
} from './kanban-columns-messages';

export interface KanbanColumnsPanelProps {
  projectId: string;
  viewKey: string;
  /** Éléments de la vue (pour compter les cartes de chaque colonne). */
  items: readonly Pick<Item, 'id'>[];
  /** Colonnes et rangements lus. */
  columns?: readonly { id: string; label: string; rank: string }[];
  placements?: readonly { itemId: string; columnId: string }[];
  onClose: () => void;
  /** Pour l'essai de rendu statique : la boîte de retrait de cette colonne est ouverte d'emblée. */
  defaultRemoving?: string;
}

export function KanbanColumnsPanel(props: KanbanColumnsPanelProps) {
  if ((props.columns?.length ?? 0) === 0) return null;
  return <ColumnsPanel {...props} columns={props.columns!} />;
}

function ColumnsPanel({ projectId, viewKey, columns, placements = [], items, onClose, defaultRemoving }: KanbanColumnsPanelProps & { columns: readonly FreeColumn[] }) {
  const toast = useToast();
  const sorted = [...columns].sort(compareFreeColumns);
  const shown = freeBoardColumns(sorted, items.map((i) => ({ id: i.id, typeKey: '' })), placements).columns;
  const [renaming, setRenaming] = useState<{ id: string; text: string } | null>(null);
  // Message d'un nom refusé, lié au champ (aria-describedby) : le focus reste dans le champ.
  const [renameError, setRenameError] = useState('');
  const [removing, setRemoving] = useState<{ id: string; destination: string } | null>(() => {
    const first = [...columns].sort(compareFreeColumns).find((c) => c.id !== defaultRemoving);
    return defaultRemoving && first ? { id: defaultRemoving, destination: first.id } : null;
  });
  const [notice, setNotice] = useState('');
  const busy = useRef(false);
  const trigger = useRef<Element | null>(null);
  const closeRemove = () => {
    const back = trigger.current as HTMLElement | null;
    setRemoving(null);
    setTimeout(() => back?.isConnected && back.focus(), 0);
  };
  const [focusBack, setFocusBack] = useState<{ id: string; action: string; from: readonly FreeColumn[] } | null>(null);

  useEffect(() => {
    if (!focusBack) return;
    const focus = () => {
      const el = document.querySelector<HTMLElement>(`[data-col-row="${focusBack.id}"] [data-col-action="${focusBack.action}"]:not(:disabled)`);
      (el ?? document.querySelector<HTMLElement>('[data-col-row] [data-col-action]:not(:disabled)'))?.focus();
      setFocusBack(null);
    };
    if (columns !== focusBack.from) {
      focus();
      return;
    }
    const timer = setTimeout(focus, 700);
    return () => clearTimeout(timer);
  }, [focusBack, columns]);

  const guard = async (action: () => Promise<void>): Promise<boolean> => {
    if (busy.current) return false;
    busy.current = true;
    try {
      await action();
      return true;
    } catch (e) {
      const err = toApiError(e);
      toast.error(err.message, err.reasons);
      return false;
    } finally {
      busy.current = false;
    }
  };

  const cardsOf = (id: string): number => shown.find((c) => c.id === id)?.cardIds.length ?? 0;
  /** Lignes de placement de la colonne, cartes supprimées comprises : c'est l'ensemble que le service compare à la liste reçue. */
  const placedIn = (id: string): string[] => placements.filter((p) => p.columnId === id).map((p) => p.itemId);

  const move = (id: string, delta: -1 | 1) => {
    const at = sorted.findIndex((c) => c.id === id);
    const others = sorted.filter((c) => c.id !== id);
    const result = rankForColumnMove(others.map((c) => c.rank), at + delta);
    if (!result.ok) {
      toast.error(result.message === ORDER_IMPOSSIBLE ? ORDER_IMPOSSIBLE : result.message);
      return;
    }
    void guard(async () => {
      await call('board.updateColumn', { projectId, id, rank: result.rank });
      setFocusBack({ id, action: delta < 0 ? 'up' : 'down', from: columns });
    });
  };

  const startRename = (c: FreeColumn) => {
    setRenameError('');
    setRenaming({ id: c.id, text: c.label });
  };
  const stopRename = () => {
    setRenameError('');
    setRenaming(null);
  };

  const saveName = async () => {
    if (!renaming) return;
    const check = validateColumnLabel(renaming.text);
    if (!check.ok) {
      setRenameError(check.message);
      document.getElementById(`kanban-rename-${renaming.id}`)?.focus();
      return;
    }
    setRenameError('');
    const done = await guard(async () => {
      await call('board.updateColumn', { projectId, id: renaming.id, label: renaming.text });
      setFocusBack({ id: renaming.id, action: 'rename', from: columns });
    });
    if (done) stopRename();
  };

  const askRemove = (id: string) => {
    setNotice('');
    trigger.current = document.activeElement;
    const message = validateRemoveColumn(sorted, id, null, placedIn(id).length === 0 ? 0 : 1);
    // La première colonne reçoit les cartes nouvelles : refusée avant tout appel, avec sa phrase.
    if (message && sorted[0]!.id === id) {
      setRemoving(null);
      setNotice(message);
      return;
    }
    setRemoving({ id, destination: sorted.find((c) => c.id !== id)!.id });
  };

  const confirmRemove = () => {
    if (!removing) return;
    const cardIds = placedIn(removing.id);
    void guard(async () => {
      await call('board.removeColumn', { projectId, viewKey, id: removing.id, ...(cardIds.length > 0 ? { destinationId: removing.destination } : {}), cardIds });
      setRemoving(null);
      // La ligne retirée disparaît avec son bouton : le focus passe à la colonne voisine (celle d'avant, ou celle d'après pour la première).
      const at = sorted.findIndex((c) => c.id === removing.id);
      setFocusBack({ id: sorted[at > 0 ? at - 1 : at + 1]!.id, action: 'rename', from: columns });
    });
  };

  const target = removing ? sorted.find((c) => c.id === removing.id) : undefined;
  const removingCount = removing ? placedIn(removing.id).length : 0;

  return (
    <Modal
      title={COLUMNS_TITLE}
      onClose={onClose}
      wide
      footer={
        <Button variant="primary" onClick={onClose}>
          {COLUMNS_CLOSE}
        </Button>
      }
    >
      <ul className="kanban-columns-list" data-testid="kanban-columns-list">
        {sorted.map((c, index) => (
          <li key={c.id} className="kanban-columns-row" data-col-row={c.id}>
            <div className="kanban-columns-name">
              <strong>{c.label}</strong>
              <span className="small muted"> · {plural(cardsOf(c.id), 'carte', 'cartes')}</span>
            </div>
            {renaming?.id === c.id ? (
              <form
                className="kanban-columns-rename"
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveName();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.stopPropagation();
                    stopRename();
                  }
                }}
              >
                <FormField label={COLUMN_RENAME_FIELD} htmlFor={`kanban-rename-${c.id}`}>
                  <input
                    id={`kanban-rename-${c.id}`}
                    type="text"
                    value={renaming.text}
                    autoFocus
                    autoComplete="off"
                    aria-invalid={renameError ? true : undefined}
                    {...(renameError ? { 'aria-describedby': `kanban-rename-error-${c.id}` } : {})}
                    onChange={(e) => setRenaming({ id: c.id, text: e.target.value })}
                  />
                </FormField>
                {renameError && (
                  <p id={`kanban-rename-error-${c.id}`} className="kanban-quick-add-error small" role="alert" data-testid="kanban-rename-error">
                    {renameError}
                  </p>
                )}
                <Button type="submit" size="sm" variant="primary">
                  {COLUMN_RENAME_SAVE}
                </Button>
                <Button size="sm" onClick={stopRename}>
                  {COLUMN_RENAME_CANCEL}
                </Button>
              </form>
            ) : (
              <div className="kanban-columns-actions">
                <Button size="sm" data-col-action="up" disabled={index === 0} aria-label={`${COLUMN_UP} « ${c.label} »`} onClick={() => move(c.id, -1)}>
                  {COLUMN_UP}
                </Button>
                <Button size="sm" data-col-action="down" disabled={index === sorted.length - 1} aria-label={`${COLUMN_DOWN} « ${c.label} »`} onClick={() => move(c.id, 1)}>
                  {COLUMN_DOWN}
                </Button>
                <Button size="sm" data-col-action="rename" aria-label={`${COLUMN_RENAME} « ${c.label} »`} onClick={() => startRename(c)}>
                  {COLUMN_RENAME}
                </Button>
                <Button size="sm" data-col-action="remove" aria-label={`${COLUMN_REMOVE} « ${c.label} »`} onClick={() => askRemove(c.id)}>
                  {COLUMN_REMOVE}
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {notice && (
        <p className="kanban-columns-confirm" role="alert" data-testid="kanban-remove-refused">
          {notice}
        </p>
      )}
      {removing && target && (
        <div
          className="kanban-columns-confirm"
          role="alertdialog"
          aria-label={removeAsk(target.label, removingCount)}
          data-testid="kanban-remove-confirm"
          onKeyDown={(e) => {
            // Échap ferme la boîte de retrait seule et rend le focus à « Retirer » (la fenêtre « Colonnes » reste ouverte).
            if (e.key === 'Escape') {
              e.stopPropagation();
              closeRemove();
            }
          }}
        >
          <p>{removeAsk(target.label, removingCount)}</p>
          <p className="small muted" data-testid="kanban-remove-final">
            {REMOVE_FINAL}
          </p>
          {removingCount > 0 && (
            <FormField label={REMOVE_DESTINATION} htmlFor="kanban-remove-destination">
              <select id="kanban-remove-destination" value={removing.destination} onChange={(e) => setRemoving({ id: removing.id, destination: e.target.value })}>
                {sorted
                  .filter((c) => c.id !== removing.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
              </select>
            </FormField>
          )}
          <div className="kanban-columns-actions">
            <Button size="sm" variant="primary" autoFocus onClick={confirmRemove}>
              {REMOVE_CONFIRM}
            </Button>
            <Button size="sm" onClick={closeRemove}>
              {REMOVE_CANCEL}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
