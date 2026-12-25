/**
 * Fenêtres « Déplacer vers… » et « Étiqueter… » du choix de plusieurs cartes (T5a, UC-16, UC-37). Affichage pur : l'écran décide et
 * appelle l'API (une seule opération « tout ou rien »). « Déplacer vers… » réemploie la liste des destinations de « Déplacer toutes
 * les cartes… » (T4b) ; la limite de la colonne d'arrivée est **dite dans la fenêtre même** avant toute écriture (une seule fenêtre,
 * jamais un refus). « Étiqueter… » : une étiquette du projet, posée ou enlevée sur toutes les cartes choisies. Le focus initial est
 * le premier choix ; à la fermeture, il revient à l'action de la barre qui a ouvert la fenêtre (c'est l'écran qui le rend).
 */
import { useState } from 'react';
import { limitState } from '../../../../core/domain/board-limits';
import type { LabelRecord } from '../../../../core/domain/labels';
import { Button, FormField, Modal } from '../../../components/ui';
import { KanbanLabelChip } from './KanbanLabelChips';
import { DestinationField, type MoveAllDestination } from './KanbanMoveAllDialog';
import {
  LABEL_CANCEL,
  LABEL_FIELD,
  LABEL_HELP,
  LABEL_NONE,
  LABEL_POSE,
  LABEL_REMOVE,
  MOVE_CANCEL,
  MOVE_FIELD,
  MOVE_HELP,
  MOVE_NO_DESTINATION,
  labelTitle,
  moveConfirm,
  moveLimit,
  moveTitle,
} from './kanban-select-messages';
import { groupedWillKeep } from './kanban-status-messages';

export function ChooseMoveDialog({
  count,
  destinations,
  busy,
  addedTo,
  keptBy,
  onConfirm,
  onClose,
}: {
  count: number;
  destinations: readonly MoveAllDestination[];
  busy: boolean;
  /** Nombre de cartes qui arrivent réellement dans la colonne `id` (celles qui y sont déjà ne comptent pas deux fois). */
  addedTo: (columnId: string) => number;
  /** Nombre de cartes qui seront dans la colonne de leur statut, pas dans celle-ci. */
  keptBy: (columnId: string) => number;
  onConfirm: (destinationId: string) => void;
  onClose: () => void;
}) {
  const [to, setTo] = useState(destinations[0]?.id ?? '');
  const target = destinations.find((d) => d.id === to);
  const kept = target ? keptBy(target.id) : 0;
  const after = target ? target.counted + addedTo(target.id) : 0;
  const state = target?.limit !== undefined ? limitState(after, target.limit) : 'none';
  const note = target && target.limit !== undefined && (state === 'reached' || state === 'exceeded') ? moveLimit(target.label, after, target.limit) : null;
  return (
    <Modal
      title={moveTitle(count)}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{MOVE_CANCEL}</Button>
          <Button variant="primary" disabled={!target || busy} onClick={() => target && onConfirm(target.id)} {...(busy ? { 'aria-busy': true } : {})} data-testid="select-move-confirm">
            {moveConfirm(count)}
          </Button>
        </>
      }
    >
      {destinations.length === 0 ? (
        <p>{MOVE_NO_DESTINATION}</p>
      ) : (
        <>
          <DestinationField destinations={destinations} value={to} onChange={setTo} field={MOVE_FIELD} />
          <p className="small muted">{MOVE_HELP}</p>
          {target && kept > 0 && (
            <p role="status" className="kanban-archive-mention small" data-testid="select-move-kept">
              {groupedWillKeep(kept, target.label)}
            </p>
          )}
          {note && (
            <p role="status" className="kanban-archive-mention small" data-testid="select-move-limit">
              {note}
            </p>
          )}
        </>
      )}
    </Modal>
  );
}

export function ChooseLabelDialog({
  count,
  labels,
  busy,
  onConfirm,
  onClose,
}: {
  count: number;
  labels: readonly LabelRecord[];
  busy: boolean;
  onConfirm: (labelId: string, attached: boolean) => void;
  onClose: () => void;
}) {
  const [id, setId] = useState(labels[0]?.id ?? '');
  const chosen = labels.find((l) => l.id === id);
  return (
    <Modal
      title={labelTitle(count)}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{LABEL_CANCEL}</Button>
          <Button disabled={!chosen || busy} onClick={() => chosen && onConfirm(chosen.id, false)} {...(busy ? { 'aria-busy': true } : {})} data-testid="select-label-remove">
            {LABEL_REMOVE}
          </Button>
          <Button variant="primary" disabled={!chosen || busy} onClick={() => chosen && onConfirm(chosen.id, true)} {...(busy ? { 'aria-busy': true } : {})} data-testid="select-label-pose">
            {LABEL_POSE}
          </Button>
        </>
      }
    >
      {labels.length === 0 ? (
        <p>{LABEL_NONE}</p>
      ) : (
        <>
          <FormField label={LABEL_FIELD} htmlFor="select-label-choice">
            <select id="select-label-choice" value={id} data-autofocus="" onChange={(e) => setId(e.target.value)} data-testid="select-label-choice">
              {labels.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </FormField>
          {chosen && <KanbanLabelChip label={chosen} />}
          <p className="small muted">{LABEL_HELP}</p>
        </>
      )}
    </Modal>
  );
}
