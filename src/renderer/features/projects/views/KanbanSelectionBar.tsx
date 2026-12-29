/**
 * Barre d'actions du mode « Choisir des cartes » et enchaînement des actions groupées (T5a, UC-16, UC-37, UC-42). Quatre actions :
 * **Déplacer vers…**, **Étiqueter…** et **Archiver** s'appliquent à toutes les cartes choisies ou à aucune (une seule opération de
 * l'API, un seul « Annuler ») ; **Copier** les crée toutes ou aucune (jusqu'à 25, sans « Annuler »). À zéro carte choisie les actions sont présentes mais inactives, avec leur raison dite (`aria-disabled` : le focus
 * n'est jamais perdu). Aucune action ne change l'étape d'une carte ni un nombre du projet (D-66), sauf +1 carte par copie. La
 * barre ne reçoit que les cartes affichées.
 */
import { useEffect, useState } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { asNew } from '../../../../core/domain/happened-fields';
import { countedCards } from '../../../../core/domain/board-done';
import { COPY_MAX_CARDS, orderSelection, planMoveCards, type CardPlacement, type SelectionColumn } from '../../../../core/domain/board-selection';
import type { StatusLayout } from '../../../../core/domain/board-status';
import { RANK_OVERFLOW_MESSAGE } from '../../../../core/domain/rank';
import { call, toApiError, withBatch } from '../../../api/client';
import { useToast } from '../../../components/toast';
import { Sign } from '../../../components/icons';
import { Button } from '../../../components/ui';
import { copyStopped, copiedMessage } from './kanban-select-messages';
import { planCopyPlacements, type PlacementInput } from './card-copy-run';
import { undoGroupMove, type GroupMove } from './group-undo';
import { ChooseLabelDialog, ChooseMoveDialog } from './KanbanChooseDialogs';
import { groupedKept } from './kanban-status-messages';
import { groupBack } from './kanban-undo-messages';
import { reasonOf } from './kanban-card-copy-messages';
import {
  BAR_ARCHIVE,
  BAR_CLEAR,
  BAR_COPY,
  BAR_DONE,
  BAR_LABEL,
  BAR_MOVE,
  BAR_NAME,
  BAR_NEEDS_ONE,
  CLOSE_MESSAGE,
  COPYING,
  COPY_TOO_MANY,
  MOVE_NONE_CHANGED,
  SELECT_HELP,
  UNDO,
  archivedMany,
  cardsMoved,
  copiedIncomplete,
  copiesHidden,
  copyLimit,
  labelFailed,
  labelPosed,
  labelRemoved,
  labelUnchanged,
  moveFailed,
  selectedCount,
  undoFailed,
  undoLabelName,
  undoArchiveName,
  undoMoveName,
  undone,
} from './kanban-select-messages';
import type { LabelsUiState } from './use-labels-state';
import type { LimitGuard } from './use-limit-guard';
import { copyCards } from './use-card-copy';
import type { UndoStep } from './undo-stack';
import type { MoveUndo } from './use-move-undo';
import type { SelectionState, UndoAction } from './use-selection-state';
import { groupedMoveSplit } from './use-status-follow';

/** Une colonne du tableau avec **toutes** ses cartes (cartes masquées par un filtre comprises), dans l'ordre d'affichage. */
export interface ChooseColumn {
  key: string;
  label: string;
  provisional?: boolean | undefined;
  limit?: number | undefined;
  cards: Item[];
  done: ReadonlySet<string>;
}

export interface SelectionLayerProps {
  projectId: string;
  viewKey: string;
  def: MethodDefinition;
  select: SelectionState;
  /** Choix effectif : les cartes choisies qui sont encore affichées, dans l'ordre d'affichage. */
  selected: string[];
  columns: ChooseColumn[];
  placement: PlacementInput;
  /** Le statut suit-il la colonne ? (une carte d'un autre statut reste dans la sienne) */
  statusLayout: StatusLayout | null;
  /** Suite des gestes que Ctrl + Z défait. */
  undo: Pick<MoveUndo, 'push' | 'has'>;
  labels: LabelsUiState;
  canArchive: boolean;
  guard: LimitGuard;
  /** La carte est-elle masquée par le filtre actuel ? (phrase d'une copie masquée) */
  hiddenByFilter: (item: Item) => boolean;
  archiveMany: (ids: string[]) => Promise<void>;
  restoreMany: (ids: string[]) => Promise<void>;
  say: (text: string) => void;
}

type Dialog = 'move' | 'label' | null;

export function KanbanSelectionLayer(p: SelectionLayerProps) {
  const { select, selected, columns } = p;
  const toast = useToast();
  const [dialog, setDialog] = useState<Dialog>(null);
  const count = selected.length;
  const none = count === 0;
  // Une carte qui n'est plus affichée sort du choix, et une phrase le dit (l'état brut est aligné sur le choix effectif).
  useEffect(() => {
    if (select.active && selected.length !== select.raw.length) select.sync(selected);
  });
  const allCards = columns.flatMap((c) => c.cards);
  const selColumns: SelectionColumn[] = columns.map((c) => ({ id: c.key, cards: c.cards.map((i) => ({ id: i.id, rank: i.rank })) }));

  const focusAction = (testId: string) => window.setTimeout(() => document.querySelector<HTMLElement>(`[data-testid="${testId}"]`)?.focus(), 0);
  const closeDialog = (returnTo: string) => {
    setDialog(null);
    focusAction(returnTo);
  };
  const fail = (build: (m: string) => string, e: unknown) => {
    const message = e instanceof Error && e.message === RANK_OVERFLOW_MESSAGE ? RANK_OVERFLOW_MESSAGE : toApiError(e).message;
    p.say(build(message));
    toast.error(build(message));
  };
  const guarded = async (fn: () => Promise<void>) => {
    select.setBusy(true);
    try {
      await fn();
    } finally {
      select.setBusy(false);
    }
  };

  /* ------------------------------------------------------------------------------------------------ Déplacer vers… */
  const doMove = async (destKey: string) => {
    const dest = columns.find((c) => c.key === destKey);
    if (!dest) return;
    await guarded(async () => {
      try {
        const plan = planMoveCards(selColumns, selected, destKey);
        if (!plan) return;
        const result = await call('board.moveCards', { projectId: p.projectId, viewKey: p.viewKey, cards: plan.moves });
        const changed = new Set(result.changedIds);
        setDialog(null);
        if (changed.size === 0) {
          p.say(MOVE_NONE_CHANGED);
          select.focusDone();
          return;
        }
        // En « Oui », une carte d'un autre statut que la colonne n'y paraît pas : l'annonce le dit (D-66).
        const { moved, kept } = groupedMoveSplit(allCards.filter((c) => changed.has(c.id)), dest.key, p.statusLayout);
        const text = [moved > 0 ? cardsMoved(moved, dest.label) : null, kept > 0 ? groupedKept(kept, dest.label) : null].filter(Boolean).join(' ');
        const own = (list: readonly CardPlacement[]) => list.filter((c) => changed.has(c.itemId));
        const move: GroupMove = { projectId: p.projectId, viewKey: p.viewKey, after: own(plan.moves), before: own(plan.undo) };
        // Le bouton de la barre et Ctrl + Z défont le même geste, par la même suite : jamais deux fois, et l'un retire l'autre.
        const step: UndoStep = {
          viewKey: p.viewKey,
          undo: async () => {
            const result = await undoGroupMove(move, withBatch);
            select.dropUndo(bar);
            return { done: result.back > 0, text: groupBack(result) };
          },
        };
        const bar: UndoAction = {
          text,
          name: undoMoveName(changed.size),
          run: async () => {
            await undoStep();
            if (!p.undo.has(step)) select.dropUndo(bar);
            return null;
          },
        };
        const undoStep = p.undo.push(step);
        select.setUndo(bar);
        p.say(text);
        select.clear();
        select.focusDone();
      } catch (e) {
        fail(moveFailed, e);
      }
    });
  };

  /* ------------------------------------------------------------------------------------------------ Étiqueter… */
  const doLabel = async (labelId: string, attached: boolean) => {
    const label = p.labels.state?.labels.find((l) => l.id === labelId);
    if (!label) return;
    await guarded(async () => {
      try {
        const result = await call('label.setOnCards', { projectId: p.projectId, labelId, itemIds: selected, attached });
        p.labels.reload();
        setDialog(null);
        if (result.changedIds.length === 0) {
          p.say(labelUnchanged(label.name, attached));
          select.focusDone();
          return;
        }
        const text = attached ? labelPosed(result.changedIds.length, label.name) : labelRemoved(result.changedIds.length, label.name);
        const ids = result.changedIds;
        select.setUndo({
          text,
          name: undoLabelName(ids.length, label.name, attached),
          run: async () => {
            await call('label.setOnCards', { projectId: p.projectId, labelId, itemIds: ids, attached: !attached });
            p.labels.reload();
            return undone();
          },
        });
        p.say(text);
        select.clear();
        select.focusDone();
      } catch (e) {
        fail(labelFailed, e);
      }
    });
  };

  /* ------------------------------------------------------------------------------------------------ Archiver */
  const doArchive = async () => {
    const ids = [...selected];
    await guarded(async () => {
      try {
        await p.archiveMany(ids);
        const text = archivedMany(ids.length);
        select.setUndo({
          text,
          name: undoArchiveName(ids.length),
          run: async () => {
            await p.restoreMany(ids);
            return undone();
          },
        });
        p.say(text);
        select.clear();
        select.focusDone();
      } catch (e) {
        fail((m) => `Les cartes n’ont pas été archivées. ${m}`, e);
      }
    });
  };

  /* ------------------------------------------------------------------------------------------------ Copier */
  const doCopy = async () => {
    if (count > COPY_MAX_CARDS) {
      p.say(COPY_TOO_MANY);
      toast.error(COPY_TOO_MANY);
      return;
    }
    const ordered = orderSelection(selColumns, selected);
    const entries = ordered
      .map((id) => p.placement.items.find((i) => i.id === id))
      .filter((i): i is Item => !!i)
      .map((item) => ({ item: asNew(p.def, item), type: p.def.objectTypes.find((t) => t.key === item.typeKey)! }));
    const plan = planCopyPlacements(p.placement, ordered);
    if (plan.overLimit.length > 0 && !(await p.guard.ask(copyLimit(plan.overLimit.map((o) => ({ column: o.label, count: o.count, limit: o.limit })))))) return;
    await guarded(async () => {
      p.say(COPYING);
      const results = await copyCards(entries, plan);
      const done = results.filter((r) => r.item).length;
      const last = results[results.length - 1];
      const stoppedAt = last && !last.item ? entries[results.length - 1] : undefined;
      const incomplete = results.filter((r) => r.item && r.failures.length > 0).length;
      const hidden = results.filter((r) => r.item && p.hiddenByFilter(r.item)).length;
      const parts = [stoppedAt ? copyStopped(stoppedAt.item.ref, last ? ((f) => (f ? reasonOf(f) : 'échec inattendu'))(last.failures.find((x) => x.stage !== 'place') ?? last.failures[0]) : 'échec inattendu') : copiedMessage(done, entries.length)];
      if (incomplete > 0) parts.push(copiedIncomplete(incomplete));
      if (hidden > 0) parts.push(copiesHidden(hidden));
      const text = parts.join(' ');
      p.say(text);
      if (stoppedAt || incomplete > 0) toast.error(text);
      else toast.success(text);
      select.clear();
      select.focusDone();
    });
  };

  /* ------------------------------------------------------------------------------------------------ Rendu */
  const destinations = columns
    .filter((c) => !c.provisional)
    .map((c) => ({ id: c.key, label: c.label, counted: countedCards(c.cards.map((x) => x.id), c.done), limit: c.limit }));
  /** 1 : la carte n'y paraîtra pas, son statut n'est pas celui de la colonne. */
  const staysOut = (card: Item, columnId: string): number => groupedMoveSplit([card], columnId, p.statusLayout).kept;
  const keptBy = (columnId: string): number => allCards.reduce((n, c) => n + (selected.includes(c.id) ? staysOut(c, columnId) : 0), 0);
  const addedTo = (columnId: string): number => {
    const col = columns.find((c) => c.key === columnId);
    return allCards.filter((c) => selected.includes(c.id) && !col?.cards.includes(c) && !col?.done.has(c.id) && staysOut(c, columnId) === 0).length;
  };
  const disabledProps = (testId: string) => ({ 'aria-disabled': none || select.busy, 'aria-describedby': none ? 'kanban-select-why' : undefined, 'data-testid': testId });
  const act = (fn: () => void) => () => {
    if (none || select.busy) return;
    fn();
  };

  return (
    <>
      {select.active && (
        <div className="kanban-select-bar" role="region" aria-label={BAR_NAME} data-testid="kanban-select-bar">
          <p className="kanban-select-count" role="status" aria-live="polite" data-testid="kanban-select-count">
            {selectedCount(count)}
          </p>
          <div className="kanban-select-actions">
            <Button size="sm" onClick={act(() => setDialog('move'))} {...disabledProps('kanban-select-move')}>
              {BAR_MOVE}
            </Button>
            {p.labels.state !== null && (
              <Button size="sm" onClick={act(() => setDialog('label'))} {...disabledProps('kanban-select-label')}>
                {BAR_LABEL}
              </Button>
            )}
            {p.canArchive && (
              <Button size="sm" onClick={act(() => void doArchive())} {...disabledProps('kanban-select-archive')}>
                {BAR_ARCHIVE}
              </Button>
            )}
            <Button size="sm" onClick={act(() => void doCopy())} {...disabledProps('kanban-select-copy')}>
              {BAR_COPY}
            </Button>
            <Button size="sm" onClick={() => count > 0 && select.clear()} aria-disabled={none} data-testid="kanban-select-clear">
              {BAR_CLEAR}
            </Button>
            <Button size="sm" variant="primary" onClick={() => select.leave()} data-testid="kanban-select-done">
              {BAR_DONE}
            </Button>
          </div>
          {none && (
            <span id="kanban-select-why" className="small muted" data-testid="kanban-select-why">
              {BAR_NEEDS_ONE}
            </span>
          )}
          <p className="kanban-select-help small muted">{SELECT_HELP}</p>
        </div>
      )}
      {select.undo && (
        <div className="kanban-select-undo" role="status" aria-live="polite" data-testid="kanban-select-undo-bar">
          <p>{select.undo.text}</p>
          <Button
            size="sm"
            aria-label={select.undo.name}
            data-testid="kanban-select-undo"
            onClick={async () => {
              const action = select.undo;
              if (!action) return;
              select.setBusy(true);
              try {
                const text = await action.run();
                if (text !== null) {
                  select.setUndo(null);
                  p.say(text);
                }
                select.focusDone();
              } catch (e) {
                const message = undoFailed(toApiError(e).message);
                p.say(message);
                toast.error(message);
              } finally {
                select.setBusy(false);
              }
            }}
          >
            {UNDO}
          </Button>
          <Button size="sm" aria-label={CLOSE_MESSAGE} data-testid="kanban-select-undo-close" onClick={() => select.setUndo(null)}>
            <Sign kind="no" />
          </Button>
        </div>
      )}
      {dialog === 'move' && <ChooseMoveDialog count={count} destinations={destinations} busy={select.busy} addedTo={addedTo} keptBy={keptBy} onConfirm={(id) => void doMove(id)} onClose={() => closeDialog('kanban-select-move')} />}
      {dialog === 'label' && p.labels.state && <ChooseLabelDialog count={count} labels={p.labels.state.labels} busy={select.busy} onConfirm={(id, attached) => void doLabel(id, attached)} onClose={() => closeDialog('kanban-select-label')} />}
    </>
  );
}

