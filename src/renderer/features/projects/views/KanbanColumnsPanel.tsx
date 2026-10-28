/**
 * Fenêtre « Colonnes » du tableau (D1B, UC-16, UC-37). Mode fixe : on règle l'**affichage** des étapes de la méthode pour ce
 * projet (nom, ordre, masquage) sans jamais en ajouter ni toucher la méthode. Toute commande a une voie au clavier et sans
 * glisser (boutons « Monter » et « Descendre »). Les écritures sont des valeurs absolues ; un verrou évite le double envoi.
 */
import { useEffect, useRef, useState } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { WorkflowDef } from '../../../../core/contracts/method';
import { compareFreeColumns, fixedBoardColumns, freeBoardColumns, rankForColumnMove, validateMerge, validateRemoveColumn, type DisplaySetting, type FixedColumn, type FreeColumn } from '../../../../core/domain/board';
import { call, toApiError } from '../../../api/client';
import { useToast } from '../../../components/toast';
import { Button, FormField, Modal } from '../../../components/ui';
import { plural } from '../../../components/text';
import {
  COLUMNS_CLOSE,
  COLUMNS_RESET,
  COLUMNS_TITLE,
  COLUMN_DOWN,
  COLUMN_HIDE,
  COLUMN_MERGE,
  COLUMN_MERGE_TARGET,
  COLUMN_MERGE_UNDO,
  COLUMN_RENAME,
  COLUMN_RENAME_CANCEL,
  COLUMN_RENAME_FIELD,
  COLUMN_RENAME_SAVE,
  COLUMN_SHOW,
  COLUMN_REMOVE,
  COLUMN_UP,
  ORDER_IMPOSSIBLE,
  REMOVE_CANCEL,
  REMOVE_CONFIRM,
  REMOVE_DESTINATION,
  removeAsk,
  MERGE_CONFIRM,
  hideAsk,
  hostsNote,
  mergeAsk,
  mergedWithNote,
  resetAsk,
  shownName,
  startColumnCannotHide,
} from './kanban-columns-messages';

export interface KanbanColumnsPanelProps {
  mode: 'fixed' | 'free';
  projectId: string;
  viewKey: string;
  /** Mode fixe : flux de la méthode et réglages lus. */
  workflow?: WorkflowDef | null;
  settings?: readonly DisplaySetting[];
  /** Éléments de la vue (pour compter les cartes de chaque colonne). */
  items: readonly Pick<Item, 'id' | 'state'>[];
  /** Mode libre : colonnes et placements lus. */
  columns?: readonly { id: string; label: string; rank: string }[];
  placements?: readonly { itemId: string; columnId: string }[];
  onClose: () => void;
}

type Confirming = { kind: 'hide'; key: string } | { kind: 'reset' } | { kind: 'merge'; key: string; host: string } | null;

export function KanbanColumnsPanel(props: KanbanColumnsPanelProps) {
  if (props.mode === 'fixed' && props.workflow) return <FixedPanel {...props} workflow={props.workflow} />;
  if (props.mode === 'free' && (props.columns?.length ?? 0) > 0) return <FreePanel {...props} columns={props.columns!} />;
  return null;
}

function FixedPanel({ projectId, viewKey, workflow, settings = [], items, onClose }: KanbanColumnsPanelProps & { workflow: WorkflowDef }) {
  const toast = useToast();
  const all = fixedBoardColumns(workflow, settings).all;
  const [renaming, setRenaming] = useState<{ key: string; text: string } | null>(null);
  const [confirming, setConfirming] = useState<Confirming>(null);
  const busy = useRef(false);
  // Commande qui a ouvert une confirmation : le focus lui revient quand la confirmation se ferme (elle disparaît avec son bouton).
  const trigger = useRef<Element | null>(null);
  const openConfirm = (next: NonNullable<Confirming>) => {
    trigger.current = document.activeElement;
    setConfirming(next);
  };
  const closeConfirm = () => {
    const back = trigger.current as HTMLElement | null;
    setConfirming(null);
    setTimeout(() => back?.isConnected && back.focus(), 0);
  };
  // Après une action, le focus revient à la commande utilisée (la ligne a pu changer de place).
  const [focusBack, setFocusBack] = useState<{ key: string; action: string; from: readonly DisplaySetting[] } | null>(null);

  useEffect(() => {
    if (!focusBack) return;
    const focus = () => {
      const el = document.querySelector<HTMLElement>(`[data-col-row="${focusBack.key}"] [data-col-action="${focusBack.action}"]:not(:disabled)`);
      (el ?? document.querySelector<HTMLElement>(`[data-col-row="${focusBack.key}"] [data-col-action]:not(:disabled)`))?.focus();
      setFocusBack(null);
    };
    // Une fois les nouveaux réglages affichés (la ligne a pu changer de place) ; à défaut, après un court délai (rien n'a changé).
    if (settings !== focusBack.from) {
      focus();
      return;
    }
    const timer = setTimeout(focus, 700);
    return () => clearTimeout(timer);
  }, [focusBack, settings]);

  const cardsOf = (c: FixedColumn): number => items.filter((i) => i.state === c.key).length;
  const guestsOf = (c: FixedColumn): FixedColumn[] => all.filter((x) => x.mergedInto === c.key);
  /** Colonnes qui peuvent accueillir `c` : ni elle-même, ni une colonne masquée ou déjà regroupée ; jamais de chaîne ni de cycle. */
  const mergeHosts = (c: FixedColumn): FixedColumn[] => (c.hidden ? [] : all.filter((x) => x.key !== c.key && validateMerge(workflow, settings, c.key, x.key) === null));

  const write = async (key: string, action: string, patch: { label?: string | null; hidden?: boolean; rank?: string | null; mergedInto?: string | null }): Promise<boolean> => {
    if (busy.current) return false;
    busy.current = true;
    try {
      await call('board.setDisplay', { projectId, viewKey, stateKey: key, ...patch });
      setFocusBack({ key, action, from: settings });
      return true;
    } catch (e) {
      const err = toApiError(e);
      toast.error(err.message, err.reasons);
      return false;
    } finally {
      busy.current = false;
    }
  };

  const move = (c: FixedColumn, delta: -1 | 1) => {
    const at = all.findIndex((x) => x.key === c.key);
    const others = all.filter((x) => x.key !== c.key);
    const result = rankForColumnMove(others.map((x) => x.rank), at + delta);
    if (!result.ok) {
      toast.error(result.message === ORDER_IMPOSSIBLE ? ORDER_IMPOSSIBLE : result.message);
      return;
    }
    void write(c.key, delta < 0 ? 'up' : 'down', { rank: result.rank });
  };

  const hide = (c: FixedColumn) => {
    if (cardsOf(c) > 0) openConfirm({ kind: 'hide', key: c.key });
    else void write(c.key, 'hide', { hidden: true });
  };

  const saveName = async () => {
    if (!renaming) return;
    const column = all.find((x) => x.key === renaming.key)!;
    const typed = renaming.text.trim();
    // Un nom vide, ou le nom de la méthode, rétablit le nom de la méthode.
    const label = typed === '' || typed === column.methodLabel ? null : typed;
    if (await write(renaming.key, 'rename', { label })) setRenaming(null);
  };

  const reset = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      await call('board.resetDisplay', { projectId, viewKey });
      closeConfirm();
    } catch (e) {
      const err = toApiError(e);
      toast.error(err.message, err.reasons);
    } finally {
      busy.current = false;
    }
  };

  const confirmHide = confirming?.kind === 'hide' ? all.find((x) => x.key === confirming.key) : undefined;
  const mergeGuest = confirming?.kind === 'merge' ? all.find((x) => x.key === confirming.key) : undefined;
  const mergeHost = confirming?.kind === 'merge' ? all.find((x) => x.key === confirming.host) : undefined;

  return (
    <Modal
      title={COLUMNS_TITLE}
      onClose={onClose}
      wide
      footer={
        <>
          <Button data-testid="kanban-columns-reset" onClick={() => openConfirm({ kind: 'reset' })}>
            {COLUMNS_RESET}
          </Button>
          <Button variant="primary" onClick={onClose}>
            {COLUMNS_CLOSE}
          </Button>
        </>
      }
    >
      <ul className="kanban-columns-list" data-testid="kanban-columns-list">
        {all.map((c, index) => (
          <li key={c.key} className={`kanban-columns-row${c.hidden ? ' is-hidden' : ''}`} data-col-row={c.key} data-hidden={c.hidden ? 'true' : undefined}>
            <div className="kanban-columns-name">
              <strong>{c.renamed ? shownName(c) : c.label}</strong>
              <span className="small muted"> · {plural(cardsOf(c), 'carte', 'cartes')}</span>
              {c.isInitial && <p className="small muted kanban-columns-note">{startColumnCannotHide(c.label)}</p>}
              {c.mergedInto && <p className="small muted kanban-columns-note">{mergedWithNote(all.find((x) => x.key === c.mergedInto)?.label ?? c.mergedInto)}</p>}
              {guestsOf(c).length > 0 && <p className="small muted kanban-columns-note">{hostsNote(guestsOf(c).map((g) => g.label))}</p>}
            </div>
            {renaming?.key === c.key ? (
              <form
                className="kanban-columns-rename"
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveName();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.stopPropagation();
                    setRenaming(null);
                  }
                }}
              >
                <FormField label={COLUMN_RENAME_FIELD} htmlFor={`kanban-rename-${c.key}`}>
                  <input id={`kanban-rename-${c.key}`} type="text" value={renaming.text} autoFocus autoComplete="off" onChange={(e) => setRenaming({ key: c.key, text: e.target.value })} />
                </FormField>
                <Button type="submit" size="sm" variant="primary">
                  {COLUMN_RENAME_SAVE}
                </Button>
                <Button size="sm" onClick={() => setRenaming(null)}>
                  {COLUMN_RENAME_CANCEL}
                </Button>
              </form>
            ) : (
              <div className="kanban-columns-actions">
                <Button size="sm" data-col-action="up" disabled={index === 0} aria-label={`${COLUMN_UP} « ${c.label} »`} onClick={() => move(c, -1)}>
                  {COLUMN_UP}
                </Button>
                <Button size="sm" data-col-action="down" disabled={index === all.length - 1} aria-label={`${COLUMN_DOWN} « ${c.label} »`} onClick={() => move(c, 1)}>
                  {COLUMN_DOWN}
                </Button>
                <Button size="sm" data-col-action="rename" aria-label={`${COLUMN_RENAME} « ${c.label} »`} onClick={() => setRenaming({ key: c.key, text: c.label })}>
                  {COLUMN_RENAME}
                </Button>
                {c.hidden ? (
                  <Button size="sm" data-col-action="show" aria-label={`${COLUMN_SHOW} « ${c.label} »`} onClick={() => void write(c.key, 'show', { hidden: false })}>
                    {COLUMN_SHOW}
                  </Button>
                ) : (
                  !c.isInitial &&
                  !c.mergedInto &&
                  guestsOf(c).length === 0 && (
                    <Button size="sm" data-col-action="hide" aria-label={`${COLUMN_HIDE} « ${c.label} »`} onClick={() => hide(c)}>
                      {COLUMN_HIDE}
                    </Button>
                  )
                )}
                {c.mergedInto ? (
                  <Button size="sm" data-col-action="unmerge" aria-label={`${COLUMN_MERGE_UNDO} « ${c.label} »`} onClick={() => void write(c.key, 'unmerge', { mergedInto: null })}>
                    {COLUMN_MERGE_UNDO}
                  </Button>
                ) : (
                  mergeHosts(c).length > 0 && (
                    <Button size="sm" data-col-action="merge" aria-label={`${COLUMN_MERGE} « ${c.label} »`} onClick={() => openConfirm({ kind: 'merge', key: c.key, host: mergeHosts(c)[0]!.key })}>
                      {COLUMN_MERGE}
                    </Button>
                  )
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {confirmHide && (
        <div className="kanban-columns-confirm" role="alertdialog" aria-label={hideAsk(confirmHide.label, cardsOf(confirmHide))} data-testid="kanban-hide-confirm">
          <p>{hideAsk(confirmHide.label, cardsOf(confirmHide))}</p>
          <div className="kanban-columns-actions">
            <Button size="sm" variant="primary" autoFocus onClick={() => void write(confirmHide.key, 'hide', { hidden: true }).then((done) => done && closeConfirm())}>
              {COLUMN_HIDE}
            </Button>
            <Button size="sm" onClick={closeConfirm}>
              {COLUMN_RENAME_CANCEL}
            </Button>
          </div>
        </div>
      )}
      {mergeGuest && mergeHost && confirming?.kind === 'merge' && (
        <div className="kanban-columns-confirm" role="alertdialog" aria-label={mergeAsk(mergeGuest.label, mergeHost.label)} data-testid="kanban-merge-confirm">
          <FormField label={COLUMN_MERGE_TARGET} htmlFor="kanban-merge-host">
            <select id="kanban-merge-host" value={confirming.host} onChange={(e) => setConfirming({ kind: 'merge', key: confirming.key, host: e.target.value })}>
              {mergeHosts(mergeGuest).map((x) => (
                <option key={x.key} value={x.key}>
                  {x.label}
                </option>
              ))}
            </select>
          </FormField>
          <p>{mergeAsk(mergeGuest.label, mergeHost.label)}</p>
          <div className="kanban-columns-actions">
            <Button size="sm" variant="primary" autoFocus onClick={() => void write(mergeGuest.key, 'unmerge', { mergedInto: mergeHost.key }).then((done) => done && closeConfirm())}>
              {MERGE_CONFIRM}
            </Button>
            <Button size="sm" onClick={closeConfirm}>
              {COLUMN_RENAME_CANCEL}
            </Button>
          </div>
        </div>
      )}
      {confirming?.kind === 'reset' && (
        <div className="kanban-columns-confirm" role="alertdialog" aria-label={resetAsk()} data-testid="kanban-reset-confirm">
          <p>{resetAsk()}</p>
          <div className="kanban-columns-actions">
            <Button size="sm" variant="primary" autoFocus onClick={() => void reset()}>
              {COLUMNS_RESET}
            </Button>
            <Button size="sm" onClick={closeConfirm}>
              {COLUMN_RENAME_CANCEL}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

/** Mode libre : renommer, monter, descendre, retirer les colonnes construites. La première colonne ne se retire pas. */
function FreePanel({ projectId, viewKey, columns, placements = [], items, onClose }: KanbanColumnsPanelProps & { columns: readonly FreeColumn[] }) {
  const toast = useToast();
  const sorted = [...columns].sort(compareFreeColumns);
  const shown = freeBoardColumns(sorted, items.map((i) => ({ id: i.id, typeKey: '' })), placements).columns;
  const [renaming, setRenaming] = useState<{ id: string; text: string } | null>(null);
  const [removing, setRemoving] = useState<{ id: string; destination: string } | null>(null);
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

  const saveName = async () => {
    if (!renaming) return;
    const done = await guard(async () => {
      await call('board.updateColumn', { projectId, id: renaming.id, label: renaming.text });
      setFocusBack({ id: renaming.id, action: 'rename', from: columns });
    });
    if (done) setRenaming(null);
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
      // La ligne retirée disparaît avec son bouton : le focus passe à la première colonne restante.
      setFocusBack({ id: sorted.find((c) => c.id !== removing.id)!.id, action: 'rename', from: columns });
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
                    setRenaming(null);
                  }
                }}
              >
                <FormField label={COLUMN_RENAME_FIELD} htmlFor={`kanban-rename-${c.id}`}>
                  <input id={`kanban-rename-${c.id}`} type="text" value={renaming.text} autoFocus autoComplete="off" onChange={(e) => setRenaming({ id: c.id, text: e.target.value })} />
                </FormField>
                <Button type="submit" size="sm" variant="primary">
                  {COLUMN_RENAME_SAVE}
                </Button>
                <Button size="sm" onClick={() => setRenaming(null)}>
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
                <Button size="sm" data-col-action="rename" aria-label={`${COLUMN_RENAME} « ${c.label} »`} onClick={() => setRenaming({ id: c.id, text: c.label })}>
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
        <div className="kanban-columns-confirm" role="alertdialog" aria-label={removeAsk(target.label, removingCount)} data-testid="kanban-remove-confirm">
          <p>{removeAsk(target.label, removingCount)}</p>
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
