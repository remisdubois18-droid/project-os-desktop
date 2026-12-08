/**
 * Tranche l3-6 (D-293 Q28) : « déplacer une carte change son statut », au choix du chef de projet. **Seul fichier des vues qui appelle
 * `items.transition`** (garde de `klibre-ecrans.test.ts`) : c'est la même opération que la fiche (`ItemEditor.tsx`), avec les mêmes droits,
 * conditions, commentaire et exception justifiée ; aucun droit nouveau n'est lu pour le dépôt.
 *
 * - fonctions pures (essayées sans écran) : mode de la ligne, bandeau de la première utilisation, disposition lue du tableau ;
 * - `useStatusChoice` : enregistrer le choix (`board.setStatusChoice`) et « Plus tard » (état d'écran, rien n'est écrit) ;
 * - `useStatusDrop` : dépôt ou Alt + flèche vers une colonne-statut d'un autre statut. Lire les passages offerts ; refuser (non prévu,
 *   conditions non remplies : raisons du noyau, exception si la méthode la permet) ; commentaire exigé ; confirmation de limite ; puis
 *   `items.transition` avec le rang, et `board.placeCard` sans rang si le rangement brut diffère (pour un retour à « Non »). En cas
 *   d'échec, rien d'autre n'est appelé et la carte reste.
 * - `readColumnShown` : colonne lue de nouveau selon la règle d'affichage (tri et « Annuler » du tri), en mode « Oui ».
 */
import { useEffect, useState } from 'react';
import type { BoardState, BoardStatusChoice } from '../../../../core/contracts/api/boards';
import type { Item, TransitionOption } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { compareFreeColumns } from '../../../../core/domain/board';
import { intakeColumnId } from '../../../../core/domain/board-archive';
import { effectivePlacement, type StatusLayout } from '../../../../core/domain/board-status';
import { findType, roleDate } from '../../../../core/domain/method-model';
import { call, toApiError } from '../../../api/client';
import { publishStatusReached } from '../status-repeat/status-events';
import { choiceFailed, choiceSaved, notPlanned, statusFailed, statusMoved, statusNotPlaced } from './kanban-status-messages';
import { readColumn, type ArchiveView } from './use-sort-state';
import type { SortCard } from '../../../../core/domain/board-sort';
import type { KanbanTransitionDialogProps, TransitionDialogKind } from './KanbanTransitionDialog';

/* -------------------------------------------------------------------------------------------------------------- Pur */

export type FollowMode = 'oui' | 'non' | 'attente';

export const followMode = (choice: BoardStatusChoice | null | undefined): FollowMode => (!choice ? 'attente' : choice.followsStatus ? 'oui' : 'non');

/**
 * Le bandeau de la première utilisation : seulement pour un compte qui a le droit de régler le choix, sur un projet modifiable, hors copie
 * et lecture limitée, sur un tableau éligible (au moins une colonne-statut), tant que personne n'a répondu et sans « Plus tard ».
 */
export function statusQuestionVisible(a: { choice: BoardStatusChoice | null | undefined; canSet: boolean; writable: boolean; copy: boolean; limited: boolean; eligible: boolean; later: boolean }): boolean {
  return a.choice === null && a.canSet && a.writable && !a.copy && !a.limited && a.eligible && !a.later;
}

/** Disposition que lit la règle d'affichage, d'après l'état lu du tableau ; `null` : tableau sans statuts communs (ou non lu). */
export function layoutFromBoard(board: BoardState | null, archived: ReadonlySet<string>): StatusLayout | null {
  if (!board || !board.statusColumns) return null;
  const known = board.columns.map((c) => c.id);
  return {
    follows: board.statusChoice?.followsStatus === true,
    statusColumns: board.statusColumns.filter((c) => !archived.has(c.columnId)),
    visibleIds: new Set(known.filter((id) => !archived.has(id))),
    knownIds: new Set(known),
  };
}

/* ------------------------------------------------------------------------------------------------------- Le choix */

/**
 * « Plus tard » : projet dont la question est remise, gardé en mémoire de l'écran (jamais écrit) pour survivre au passage d'un onglet à
 * l'autre du projet (la vue Kanban est démontée) ; oublié dès qu'un tableau d'un autre projet s'ouvre, ou à la fermeture.
 */
let postponedFor: string | null = null;

export function useStatusChoice(projectId: string, say: (text: string) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (postponedFor !== null && postponedFor !== projectId) postponedFor = null;
  const [later, setLater] = useState(postponedFor === projectId);
  useEffect(() => {
    setLater(postponedFor === projectId);
    setError(null);
  }, [projectId]);
  const set = async (follows: boolean): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await call('board.setStatusChoice', { projectId, followsStatus: follows });
      say(choiceSaved(follows));
      return true;
    } catch (e) {
      const message = choiceFailed(toApiError(e).message);
      setError(message);
      say(message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const postpone = () => {
    postponedFor = projectId;
    setLater(true);
  };
  return { busy, error, later, set, postpone, clearError: () => setError(null) };
}

/* ------------------------------------------------------------------------------------------------------- Le dépôt */

export interface StatusDropRequest {
  item: Item;
  /** Statut visé (celui de la colonne-statut d'arrivée). */
  to: string;
  stateLabels: Readonly<Record<string, string>>;
  /** Colonne d'arrivée. */
  column: { key: string; label: string };
  /** Colonne où la carte est affichée (elle y reste en cas de refus). */
  fromColumnLabel: string;
  /** Rangement brut de la carte (`null` : aucun). */
  rawColumn: string | null;
  /** Place dans la colonne d'arrivée (`planFilteredDrop` ou `planFilteredKeyMove`) ; `null` : la carte garde sa place. */
  rank: string | null;
  position: number;
  total: number;
  /** Phrase de la confirmation de limite de la colonne d'arrivée, ou `null`. */
  limitAsk: string | null;
  /** Phrase ajoutée à l'annonce (limite atteinte, colonne repliée sautée). */
  note: string | null;
}

interface Pending {
  req: StatusDropRequest;
  kind: TransitionDialogKind;
  option: TransitionOption | null;
  reasons: string[];
}

export function useStatusDrop(opts: {
  projectId: string;
  viewKey: string;
  say: (text: string) => void;
  toastError: (title: string, lines?: string[]) => void;
  askLimit: (sentence: string) => Promise<boolean>;
  /** La carte a changé de statut : la vue rend le focus au clavier. */
  onDone: (itemId: string) => void;
}) {
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setPending(null);
    setError(null);
  }, [opts.projectId, opts.viewKey]);
  const labelOf = (req: StatusDropRequest, key: string | null) => (key === null ? '' : (req.stateLabels[key] ?? key));

  const fail = (req: StatusDropRequest, option: TransitionOption | null, reasons: string[]) => {
    setPending({ req, kind: 'failed', option, reasons });
    opts.say(statusFailed(req.item.ref, reasons.join(' '), req.fromColumnLabel));
  };

  /** Écrit le passage (et le rangement), une fois les refus, le commentaire et la limite passés. */
  const execute = async (req: StatusDropRequest, option: TransitionOption | null, text?: string, derogation = false): Promise<boolean> => {
    if (req.limitAsk && !(await opts.askLimit(req.limitAsk))) {
      setPending(null);
      return false;
    }
    setBusy(true);
    setError(null);
    try {
      let moved: Item;
      try {
        moved = await call('items.transition', {
          id: req.item.id,
          rev: req.item.rev,
          to: req.to,
          ...(req.rank ? { rank: req.rank } : {}),
          ...(text && !derogation ? { comment: text } : {}),
          ...(text && derogation ? { derogation: { reason: text } } : {}),
        });
      } catch (e) {
        const err = toApiError(e);
        const reasons = [err.message, ...(err.reasons ?? []).filter((r) => r !== err.message)];
        if (pending && (pending.kind === 'comment' || pending.kind === 'derogation')) setError(reasons.join(' '));
        fail(req, option, reasons);
        return false;
      }
      setPending(null);
      if (req.rawColumn !== req.column.key) {
        try {
          await call('board.placeCard', { itemId: req.item.id, viewKey: opts.viewKey, columnId: req.column.key });
        } catch (e) {
          const message = statusNotPlaced(toApiError(e).message);
          opts.toastError(message);
          opts.say(message);
        }
      }
      publishStatusReached({ projectId: opts.projectId, itemId: moved.id, state: moved.state });
      opts.say([statusMoved(req.item.ref, labelOf(req, moved.state), req.position, req.total, req.column.label), req.note].filter(Boolean).join(' '));
      opts.onDone(moved.id);
      return true;
    } finally {
      setBusy(false);
    }
  };

  /** Dépôt vers une colonne-statut d'un autre statut. Rend `true` si le statut a changé tout de suite. */
  const start = async (req: StatusDropRequest): Promise<boolean> => {
    setError(null);
    let options: TransitionOption[];
    try {
      options = await call('items.availableTransitions', { id: req.item.id });
    } catch (e) {
      const err = toApiError(e);
      fail(req, null, [err.message, ...(err.reasons ?? [])]);
      return false;
    }
    const option = options.find((o) => o.to === req.to) ?? null;
    if (!option) {
      setPending({ req, kind: 'not-planned', option: null, reasons: [] });
      opts.say(notPlanned(req.item.ref, labelOf(req, req.item.state), labelOf(req, req.to), req.fromColumnLabel));
      return false;
    }
    if (!option.allowed) {
      setPending({ req, kind: 'refused', option, reasons: option.reasons });
      opts.say(statusFailed(req.item.ref, option.reasons.join(' '), req.fromColumnLabel));
      return false;
    }
    if (option.commentRequired) {
      setPending({ req, kind: 'comment', option, reasons: [] });
      return false;
    }
    return execute(req, option);
  };

  const dialog: KanbanTransitionDialogProps | null = pending
    ? {
        kind: pending.kind,
        cardRef: pending.req.item.ref,
        fromLabel: labelOf(pending.req, pending.req.item.state),
        toLabel: labelOf(pending.req, pending.req.to),
        optionLabel: pending.option?.label ?? labelOf(pending.req, pending.req.to),
        columnLabel: pending.req.fromColumnLabel,
        reasons: pending.reasons,
        derogable: pending.option?.derogable === true,
        busy,
        error,
        onSubmit: (text, derogation) => void execute(pending.req, pending.option, text, derogation),
        onDerogate: () => setPending({ ...pending, kind: 'derogation' }),
        onClose: () => {
          setPending(null);
          setError(null);
        },
      }
    : null;
  return { start, dialog, busy };
}

/* --------------------------------------------------------------------------------------------- Lecture d'une colonne */

/**
 * Cartes que le tableau affiche dans la colonne, lues de nouveau, **selon la règle d'affichage** quand le projet suit les statuts (les
 * contrôles du service comparent à cette liste-là) ; sinon `readColumn`, inchangée. Passage demandé : intégrer la règle à `readColumn`.
 */
export async function readColumnShown(projectId: string, viewKey: string, columnId: string, def: MethodDefinition, typeKeys: readonly string[], archive: ArchiveView): Promise<SortCard[]> {
  const [board, items] = await Promise.all([call('board.get', { projectId, viewKey }), call('items.list', { projectId })]);
  const layout = layoutFromBoard(board, archive.archivedColumns);
  if (!layout?.follows) return readColumn(projectId, viewKey, columnId, def, typeKeys, archive);
  const columns = [...board.columns].sort(compareFreeColumns);
  const intake = intakeColumnId(columns, archive.archivedColumns, archive.intakeId);
  const placed = new Map(board.placements.map((p) => [p.itemId, p.columnId]));
  return items
    .filter((i) => typeKeys.includes(i.typeKey) && !i.deletedAt && !archive.archivedCards.has(i.id))
    .filter((i) => {
      const at = effectivePlacement({ ...layout, raw: placed.get(i.id), state: i.state });
      return (at !== undefined && layout.knownIds.has(at) ? at : intake) === columnId;
    })
    .map((i) => ({ id: i.id, ref: i.ref, typeKey: i.typeKey, title: i.title, rank: i.rank, createdAt: i.createdAt, due: roleDate(findType(def, i.typeKey), i.fields, 'due', 'date') }));
}
