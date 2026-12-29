/**
 * Tranche l3-6 (D-293 Q28) : « déplacer une carte change son statut », au choix du chef de projet. **Seul fichier des vues qui appelle
 * `items.transition`** (garde de `klibre-ecrans.test.ts`) : c'est la même opération que la fiche (`ItemEditor.tsx`), avec les mêmes
 * conditions, commentaire et exception justifiée.
 *
 * - fonctions pures (essayées sans écran) : mode de la ligne, disposition lue du tableau ;
 * - `useStatusChoice` : enregistrer le choix (`board.setStatusChoice`). Audit US-029 : sans réponse, le statut suit la colonne ;
 *   aucune question n'est posée, « Changer… » sur la ligne du tableau permet de choisir « Non » ;
 * - `useStatusDrop` : dépôt ou Alt + flèche vers une colonne-statut d'un autre statut. Lire les passages offerts ; refuser (non prévu,
 *   conditions non remplies : raisons du noyau, exception si la méthode la permet) ; commentaire exigé ; confirmation de limite ; puis
 *   `items.transition` avec le rang, et `board.placeCard` sans rang si le rangement brut diffère (pour un retour à « Non »), dans un
 *   seul lot (D-314, D-420) ; un rangement refusé n'annule pas le passage. En cas d'échec du passage, rien d'autre n'est appelé et
 *   la carte reste.
 */
import { useEffect, useState } from 'react';
import type { BoardStatusChoice } from '../../../../core/contracts/api/boards';
import type { FieldValues, Item, TransitionOption } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { effectivePlacement, effectivePlacements, followsStatusOf, layoutFromBoard, type StatusLayout } from '../../../../core/domain/board-status';
import { findType, findWorkflow } from '../../../../core/domain/method-model';
import { referenceChoices } from '../../../../core/domain/reference-choices';
import { call, toApiError, withBatch, type CallFn } from '../../../api/client';
import { refusal } from '../../../api/refusal';
import { publishStatusReached, publishUndoable } from '../status-repeat/status-events';
import type { StatusUndoInfo } from '../status-repeat/status-repeat-run';
import { publishCardMoved } from './rules-events';
import { CARD_CHANGED_CONFIRM, choiceFailed, choiceSaved, notPlanned, statusFailed, statusMoved, statusNotPlaced, statusRelayed } from './kanban-status-messages';
import type { KanbanTransitionDialogProps, TransitionDialogKind } from './KanbanTransitionDialog';

/* -------------------------------------------------------------------------------------------------------------- Pur */

export type FollowMode = 'oui' | 'non';

/** Audit US-029 : sans réponse, le statut suit la colonne (règle unique `followsStatusOf`) ; « non » seulement après un choix explicite. */
export const followMode = (choice: BoardStatusChoice | null | undefined): FollowMode => (followsStatusOf(choice) ? 'oui' : 'non');

export { layoutFromBoard };

/**
 * Rangements tels que le tableau les affiche : en « Oui », les rangements effectifs de la règle unique (`effectivePlacements`) ; sinon
 * les rangements lus. Pour les consommateurs qui recomptent les cartes d'une colonne (fenêtre « Colonnes… »).
 */
export function shownPlacements(
  items: readonly { id: string; state: string | null }[],
  placements: readonly { itemId: string; columnId: string }[],
  layout: StatusLayout | null,
): { itemId: string; columnId: string }[] {
  return layout?.follows ? effectivePlacements(items, placements, layout) : [...placements];
}

/**
 * Geste groupé (« Déplacer vers… », « Déplacer toutes les cartes ») vers la colonne `targetKey` : combien de cartes y sont vraiment
 * affichées ensuite, et combien sont seulement rangées (en « Oui », une carte d'un autre statut est dans la colonne de son statut, D-66
 * pour les gestes groupés). Même règle que l'affichage (`effectivePlacement`).
 */
export function groupedMoveSplit(cards: readonly { state: string | null }[], targetKey: string, layout: StatusLayout | null): { moved: number; kept: number } {
  const kept = layout ? cards.filter((c) => effectivePlacement({ ...layout, raw: targetKey, state: c.state }) !== targetKey).length : 0;
  return { moved: cards.length - kept, kept };
}

/* ------------------------------------------------------------------------------------------------------- Le choix */

export function useStatusChoice(projectId: string, say: (text: string) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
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
  return { busy, error, set, clearError: () => setError(null) };
}

/* ------------------------------------------------------------------------------------------------------- Le dépôt */

/**
 * Phrase d'un dépôt dont le statut a changé : une seule annonce. Rangement échoué ensuite : une phrase qui dit les deux (le statut a
 * changé, la carte n'a pas pu être rangée), aussi montrée en message d'erreur.
 */
export function dropOutcome(
  req: Pick<StatusDropRequest, 'item' | 'column' | 'position' | 'total' | 'note'>,
  stateLabel: string,
  notPlaced: string | null,
  relayed = false,
): { say: string; error: string | null } {
  if (relayed) return { say: [statusRelayed(req.item.ref, stateLabel), req.note].filter(Boolean).join(' '), error: null };
  const main = notPlaced !== null ? statusNotPlaced(req.item.ref, stateLabel, notPlaced) : statusMoved(req.item.ref, stateLabel, req.position, req.total, req.column.label);
  return { say: [main, req.note].filter(Boolean).join(' '), error: notPlaced !== null ? main : null };
}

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
  /** Écrit avec le passage : les valeurs du groupe d'arrivée d'un tableau regroupé (D-550) ; un refus annule tout. */
  also?: { write: (call: CallFn, item: Item) => Promise<Item>; written: () => void } | undefined;
  /**
   * Une fois le passage validé : le geste peut être annulé (D-605). `before` : la carte dont le passage est parti, relue si elle avait changé ;
   * `after` : telle qu'elle est arrivée, automatismes compris ; `next` : l'action suivante que le passage a fait créer (D-564).
   */
  onWritten?: (before: Item, after: Item, next: Promise<StatusUndoInfo | null>) => void;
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
  /** Méthode et éléments du projet : champs demandés au passage (D-596). */
  def: MethodDefinition;
  items: readonly Item[];
  say: (text: string) => void;
  /** Phrase quand la carte, une fois le passage écrit, sort de la condition de la vue (D-597). */
  leavesView: (now: Item, next: Item) => string | null;
  toastError: (title: string, lines?: string[]) => void;
  askLimit: (sentence: string) => Promise<boolean>;
  /** La carte a changé de statut : la vue rend le focus au clavier. */
  onDone: (itemId: string) => void;
  /** Le panneau ou la fenêtre est fermé : la vue rend le focus à la carte. */
  onClosed?: (itemId: string) => void;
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
  const execute = async (req: StatusDropRequest, option: TransitionOption | null, text?: string, derogation = false, fields?: FieldValues): Promise<boolean> => {
    if (req.limitAsk && !(await opts.askLimit(req.limitAsk))) {
      setPending(null);
      return false;
    }
    setBusy(true);
    setError(null);
    try {
      let moved: Item;
      let notPlaced: string | null = null;
      try {
        // DATA-N10 (D-420) : passage et rangement dans un seul lot (D-314) ; un arrêt entre les deux ne laisse plus une carte au bon
        // statut mais mal rangée. Le rangement refusé reste sans effet sur le passage (comme avant) : son appel est annulé seul
        // (point de reprise du lot), le passage est validé.
        moved = await withBatch(async (inBatch) => {
          const passed = await inBatch('items.transition', {
            id: req.item.id,
            rev: req.item.rev,
            to: req.to,
            ...(req.rank ? { rank: req.rank } : {}),
            ...(text && !derogation ? { comment: text } : {}),
            ...(text && derogation ? { derogation: { reason: text } } : {}),
            ...(fields ? { fields } : {}),
          });
          const done = req.also ? await req.also.write(inBatch, passed) : passed;
          // Emmenée ailleurs par un automatisme : elle se montre dans la colonne de son vrai statut, pas rangée dans celle-ci.
          if (done.state === req.to && req.rawColumn !== req.column.key) {
            try {
              await inBatch('board.placeCard', { itemId: req.item.id, viewKey: opts.viewKey, columnId: req.column.key });
            } catch (e) {
              notPlaced = toApiError(e).message;
            }
          }
          return done;
        });
      } catch (e) {
        const err = toApiError(e);
        const { title, lines } = refusal(err);
        const reasons = [title, ...lines];
        // Commentaire, motif ou champs déjà saisis : la fenêtre reste ouverte avec sa saisie, et dit ce qui manque.
        if (pending && (pending.kind === 'comment' || pending.kind === 'derogation')) {
          // Carte modifiée ailleurs : relue, pour que l'essai suivant parte de sa version actuelle.
          const fresh = err.code === 'CONFLICT' ? await call('items.get', { id: req.item.id }).catch(() => null) : null;
          if (fresh) setPending((now) => (now?.req === req ? { ...now, req: { ...req, item: fresh } } : now));
          // Dit une seule fois : la fenêtre porte déjà une alerte.
          setError(fresh ? CARD_CHANGED_CONFIRM : reasons.join(' '));
          return false;
        }
        fail(req, option, reasons);
        return false;
      }
      setPending(null);
      // Une publication de chaque, après les écritures : « statut atteint » (comme la fiche) et « carte déplacée » (T12a, comme `place`) —
      // la carte est arrivée dans la colonne de son statut même si son rangement n'a pas pu être écrit.
      // Un document ou une réunion n'a pas d'« Annuler » ici (D-605) : l'annonce de son action suivante garde le sien.
      const reached = { projectId: opts.projectId, itemId: moved.id, state: moved.state ?? req.to };
      const traits = findType(opts.def, moved.typeKey)?.traits ?? [];
      let next: Promise<StatusUndoInfo | null> = Promise.resolve(null);
      if (traits.includes('document') || traits.includes('meeting')) publishStatusReached(reached);
      else next = publishUndoable(reached);
      publishCardMoved(opts.projectId, moved.id);
      req.also?.written();
      req.onWritten?.(req.item, moved, next);
      const outcome = dropOutcome(req, labelOf(req, moved.state), notPlaced, moved.state !== req.to);
      if (outcome.error) opts.toastError(outcome.error);
      // Une réponse ou une mise à jour automatique a pu sortir la carte de la vue : ce que `note` ne pouvait pas prévoir.
      const left = opts.leavesView(req.item, moved);
      opts.say(left && !req.note?.includes(left) ? `${outcome.say} ${left}` : outcome.say);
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
      const { title, lines } = refusal(toApiError(e));
      fail(req, null, [title, ...lines]);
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
    if (option.commentRequired || option.ask?.length || option.warning) {
      setPending({ req, kind: 'comment', option, reasons: [] });
      return false;
    }
    return execute(req, option);
  };

  const askOf = ({ req: { item }, option }: Pending): KanbanTransitionDialogProps['ask'] => {
    const type = findType(opts.def, item.typeKey);
    if (!type || (!option?.ask?.length && !option?.warning)) return undefined;
    return { workflow: findWorkflow(opts.def, item.typeKey), item, type, option, referenceOptions: (refType) => referenceChoices(opts.items, refType, item.id) };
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
        ask: askOf(pending),
        onSubmit: (text, derogation, fields) => void execute(pending.req, pending.option, text, derogation, fields),
        onDerogate: () => setPending({ ...pending, kind: 'derogation' }),
        onClose: () => {
          setPending(null);
          setError(null);
          opts.onClosed?.(pending.req.item.id);
        },
      }
    : null;
  /** Retire le panneau de refus (un autre geste a réussi depuis). */
  const dismiss = () => {
    if (pending && (pending.kind === 'not-planned' || pending.kind === 'refused' || pending.kind === 'failed')) setPending(null);
  };
  return { start, dialog, busy, dismiss };
}
