/**
 * Fenêtre « Colonnes » du tableau (D1B, UC-16, UC-37). Mode fixe : on règle l'**affichage** des étapes de la méthode pour ce
 * projet (nom, ordre, masquage) sans jamais en ajouter ni toucher la méthode. Toute commande a une voie au clavier et sans
 * glisser (boutons « Monter » et « Descendre »). Les écritures sont des valeurs absolues ; un verrou évite le double envoi.
 */
import { useEffect, useRef, useState } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { WorkflowDef } from '../../../../core/contracts/method';
import { fixedBoardColumns, rankForColumnMove, type DisplaySetting, type FixedColumn } from '../../../../core/domain/board';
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
  COLUMN_RENAME,
  COLUMN_RENAME_CANCEL,
  COLUMN_RENAME_FIELD,
  COLUMN_RENAME_SAVE,
  COLUMN_SHOW,
  COLUMN_UP,
  ORDER_IMPOSSIBLE,
  hideAsk,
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

type Confirming = { kind: 'hide'; key: string } | { kind: 'reset' } | null;

export function KanbanColumnsPanel(props: KanbanColumnsPanelProps) {
  if (props.mode === 'fixed' && props.workflow) return <FixedPanel {...props} workflow={props.workflow} />;
  return null;
}

function FixedPanel({ projectId, viewKey, workflow, settings = [], items, onClose }: KanbanColumnsPanelProps & { workflow: WorkflowDef }) {
  const toast = useToast();
  const all = fixedBoardColumns(workflow, settings).all;
  const [renaming, setRenaming] = useState<{ key: string; text: string } | null>(null);
  const [confirming, setConfirming] = useState<Confirming>(null);
  const busy = useRef(false);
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

  const write = async (key: string, action: string, patch: { label?: string | null; hidden?: boolean; rank?: string | null }): Promise<boolean> => {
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
    if (cardsOf(c) > 0) setConfirming({ kind: 'hide', key: c.key });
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
      setConfirming(null);
    } catch (e) {
      const err = toApiError(e);
      toast.error(err.message, err.reasons);
    } finally {
      busy.current = false;
    }
  };

  const confirmHide = confirming?.kind === 'hide' ? all.find((x) => x.key === confirming.key) : undefined;

  return (
    <Modal
      title={COLUMNS_TITLE}
      onClose={onClose}
      wide
      footer={
        <>
          <Button data-testid="kanban-columns-reset" onClick={() => setConfirming({ kind: 'reset' })}>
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
                  !c.isInitial && (
                    <Button size="sm" data-col-action="hide" aria-label={`${COLUMN_HIDE} « ${c.label} »`} onClick={() => hide(c)}>
                      {COLUMN_HIDE}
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
            <Button
              size="sm"
              variant="primary"
              data-autofocus
              onClick={() => void write(confirmHide.key, 'hide', { hidden: true }).then((done) => done && setConfirming(null))}
            >
              {COLUMN_HIDE}
            </Button>
            <Button size="sm" onClick={() => setConfirming(null)}>
              {COLUMN_RENAME_CANCEL}
            </Button>
          </div>
        </div>
      )}
      {confirming?.kind === 'reset' && (
        <div className="kanban-columns-confirm" role="alertdialog" aria-label={resetAsk()} data-testid="kanban-reset-confirm">
          <p>{resetAsk()}</p>
          <div className="kanban-columns-actions">
            <Button size="sm" variant="primary" data-autofocus onClick={() => void reset()}>
              {COLUMNS_RESET}
            </Button>
            <Button size="sm" onClick={() => setConfirming(null)}>
              {COLUMN_RENAME_CANCEL}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
