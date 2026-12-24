/**
 * Fenêtre « Colonnes » du tableau (D1B, K-LIBRE, UC-16, UC-37) : renommer, monter, descendre, retirer les colonnes du tableau,
 * quelle que soit la méthode du projet. Toute commande a une voie au clavier et sans glisser (boutons « Monter » et
 * « Descendre »). Les écritures sont des valeurs absolues ; un verrou évite le double envoi. T4b (D-87) : « Retirer » n'existe plus,
 * « Archiver la colonne » le remplace (la colonne se range avec ses cartes et se restaure) ; la colonne des cartes nouvelles et la
 * dernière colonne visible ne s'archivent pas, la raison est dite au lecteur d'écran.
 */
import { useEffect, useRef, useState } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import { compareFreeColumns, freeBoardColumns, validateColumnLabel, type FreeColumn } from '../../../../core/domain/board';
import { rankBeside } from '../../../../core/domain/board-arrange';
import { COLUMN_INTAKE_MESSAGE, COLUMN_LAST_MESSAGE, intakeColumnId } from '../../../../core/domain/board-archive';
import { call, toApiError } from '../../../api/client';
import { refusal } from '../../../api/refusal';
import { useToast } from '../../../components/toast';
import { Button, FormField, Modal } from '../../../components/ui';
import { INTAKE_BADGE, archiveColumnName, columnArchivedAnnouncement } from './kanban-archive-messages';
import { plural } from '../../../components/text';
import {
  COLUMN_ARCHIVE_HELP,
  COLUMN_ARCHIVE_WHERE,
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
} from './kanban-columns-messages';

export interface KanbanColumnsPanelProps {
  projectId: string;
  viewKey: string;
  /** Éléments de la vue (pour compter les cartes de chaque colonne). */
  items: readonly Pick<Item, 'id'>[];
  /** Colonnes et rangements lus. */
  columns?: readonly { id: string; label: string; rank: string }[];
  placements?: readonly { itemId: string; columnId: string }[];
  /** T6a : toutes les colonnes du tableau, archivées comprises (le rang d'un déplacement les compte) ; absent : `columns`. */
  allColumns?: readonly { id: string; label: string; rank: string }[];
  /** Colonne qui reçoit les cartes nouvelles (jamais archivée) ; absente : la première. */
  intakeId?: string | null;
  /**
   * T6a : déplace la colonne d'une place par le même chemin que le menu et le glisser (colonne des cartes nouvelles gardée quand la première
   * change) ; rend `true` quand c'est écrit. Absent : le rang est calculé ici et `board.updateColumn` appelé directement (essais de rendu).
   */
  onMove?: (id: string, delta: -1 | 1) => Promise<boolean>;
  /** Archive la colonne (T4b) ; absent : le bouton n'est pas offert. */
  onArchive?: (id: string) => Promise<void>;
  onClose: () => void;
}

export function KanbanColumnsPanel(props: KanbanColumnsPanelProps) {
  if ((props.columns?.length ?? 0) === 0) return null;
  return <ColumnsPanel {...props} columns={props.columns!} />;
}

/** Ordre et noms des colonnes : sert à savoir si un déplacement ou un renommage est arrivé à l’écran. */
const columnOrder = (cols: readonly FreeColumn[]): string => [...cols].sort(compareFreeColumns).map((c) => `${c.id}:${c.rank}:${c.label}`).join('|');

function ColumnsPanel({ projectId, columns, allColumns, onMove, placements = [], items, intakeId = null, onArchive, onClose }: KanbanColumnsPanelProps & { columns: readonly FreeColumn[] }) {
  const toast = useToast();
  const sorted = [...columns].sort(compareFreeColumns);
  const shown = freeBoardColumns(sorted, items.map((i) => ({ id: i.id, typeKey: '' })), placements, undefined, intakeId).columns;
  const [renaming, setRenaming] = useState<{ id: string; text: string } | null>(null);
  // Message d'un nom refusé, lié au champ (aria-describedby) : le focus reste dans le champ.
  const [renameError, setRenameError] = useState('');
  const [notice, setNotice] = useState('');
  const busy = useRef(false);
  const [focusBack, setFocusBack] = useState<{ id: string; action: string; from: readonly FreeColumn[] } | null>(null);

  useEffect(() => {
    if (!focusBack) return;
    const focus = () => {
      const el = document.querySelector<HTMLElement>(`[data-col-row="${focusBack.id}"] [data-col-action="${focusBack.action}"]:not(:disabled)`);
      (el ?? document.querySelector<HTMLElement>('[data-col-row] [data-col-action]:not(:disabled)'))?.focus();
      setFocusBack(null);
    };
    // Comparer l'ordre, pas la référence : une relecture qui rend encore l'ordre d'avant (lancée avant l'écriture) ne
    // doit pas consommer le retour du focus, qui irait sur la commande juste avant qu'elle se désactive.
    if (columnOrder(columns) !== columnOrder(focusBack.from)) {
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
      const { title, lines } = refusal(toApiError(e));
      toast.error(title, lines);
      return false;
    } finally {
      busy.current = false;
    }
  };

  const cardsOf = (id: string): number => shown.find((c) => c.id === id)?.cardIds.length ?? 0;
  const move = (id: string, delta: -1 | 1) => {
    const at = sorted.findIndex((c) => c.id === id);
    const neighbour = sorted[at + delta];
    if (!neighbour) return;
    // Une seule règle de rang pour tous les gestes de déplacement (`board-arrange.ts`), calculée sur tous les rangs, archivées comprises.
    if (onMove) {
      // File de l'écran (`use-column-moves`) : chaque appui est joué sur l'ordre relu du précédent, aucun n'est ignoré (D-383).
      void onMove(id, delta).then((moved) => {
        if (moved) setFocusBack({ id, action: delta < 0 ? 'up' : 'down', from: columns });
      });
      return;
    }
    const result = rankBeside(allColumns ?? columns, neighbour.id, delta < 0 ? 'before' : 'after', id);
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

  const intake = intakeColumnId(sorted, new Set(), intakeId);
  /** Raison pour laquelle « Archiver la colonne » est inactif, ou `null`. */
  const archiveBlocked = (id: string): string | null => (sorted.length <= 1 ? COLUMN_LAST_MESSAGE : id === intake ? COLUMN_INTAKE_MESSAGE : null);

  const archiveOne = (c: FreeColumn) => {
    if (!onArchive) return;
    setNotice('');
    void guard(async () => {
      await onArchive(c.id);
      // La ligne archivée disparaît avec son bouton : le focus passe à la colonne voisine (celle d'avant, ou celle d'après pour la première).
      const at = sorted.findIndex((x) => x.id === c.id);
      setFocusBack({ id: sorted[at > 0 ? at - 1 : at + 1]!.id, action: 'rename', from: columns });
      setNotice(columnArchivedAnnouncement(c.label));
    });
  };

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
              <span className="small muted">
                {' '}
                · {plural(cardsOf(c.id), 'carte', 'cartes')}
                {c.id === intake ? ` · ${INTAKE_BADGE}` : ''}
              </span>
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
                {onArchive && (
                  <>
                    <Button
                      size="sm"
                      data-col-action="archive"
                      disabled={archiveBlocked(c.id) !== null}
                      aria-label={archiveColumnName(c.label)}
                      {...(archiveBlocked(c.id) !== null ? { 'aria-describedby': `kanban-archive-why-${c.id}` } : {})}
                      onClick={() => archiveOne(c)}
                    >
                      {COLUMN_REMOVE}
                    </Button>
                    {archiveBlocked(c.id) !== null && (
                      <span id={`kanban-archive-why-${c.id}`} className="sr-only">
                        {archiveBlocked(c.id)}
                      </span>
                    )}
                  </>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {onArchive && (
        <p className="small muted" data-testid="kanban-archive-help">
          {COLUMN_ARCHIVE_HELP} {COLUMN_ARCHIVE_WHERE}
        </p>
      )}
      {notice && (
        <p className="kanban-columns-confirm" role="status" aria-live="polite" data-testid="kanban-archive-notice">
          {notice}
        </p>
      )}
    </Modal>
  );
}
