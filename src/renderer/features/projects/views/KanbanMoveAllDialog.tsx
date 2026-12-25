/**
 * Fenêtres de « Archiver toutes les cartes de cette colonne » et de « Déplacer toutes les cartes… » (T4b, UC-16, UC-37). Affichage
 * pur : l'écran du tableau décide, appelle l'API (une seule opération, une ligne de Journal par carte) et rend le focus à l'entrée du
 * menu de la colonne à la fermeture. « Déplacer » : le focus initial est le choix de la colonne d'arrivée ; la limite de la colonne
 * d'arrivée est **dite dans la fenêtre même** avant toute écriture (une seule fenêtre, jamais un refus : une limite signale) ; un
 * bouton inactif dit sa raison au lecteur d'écran. Les cartes gardent leur étape (D-66).
 */
import { useState } from 'react';
import { limitState } from '../../../../core/domain/board-limits';
import { Button, FormField, Modal } from '../../../components/ui';
import {
  ARCHIVE_ALL_CANCEL,
  ARCHIVE_ALL_CLOSE,
  MOVE_ALL_CANCEL,
  MOVE_ALL_FIELD,
  MOVE_ALL_HELP,
  MOVE_ALL_NONE,
  archiveAllAsk,
  archiveAllConfirm,
  archiveAllTitle,
  archiveAllTooMany,
  moveAllConfirm,
  moveAllLimit,
  moveAllTitle,
  moveAllTooMany,
} from './kanban-archive-messages';
import { groupedWillKeep } from './kanban-status-messages';

/** Plafond d'une opération (celui du contrat : 500 cartes). */
export const BULK_MAX = 500;

export function ArchiveAllDialog({ label, count, busy, onConfirm, onClose }: { label: string; count: number; busy: boolean; onConfirm: () => void; onClose: () => void }) {
  const tooMany = count > BULK_MAX;
  return (
    <Modal
      title={archiveAllTitle(label)}
      onClose={onClose}
      footer={
        tooMany ? (
          <Button variant="primary" onClick={onClose}>
            {ARCHIVE_ALL_CLOSE}
          </Button>
        ) : (
          <>
            <Button onClick={onClose}>{ARCHIVE_ALL_CANCEL}</Button>
            <Button variant="primary" onClick={onConfirm} {...(busy ? { 'aria-busy': true } : {})} data-testid="archive-all-confirm">
              {archiveAllConfirm(count)}
            </Button>
          </>
        )
      }
    >
      <p data-testid="archive-all-ask">{tooMany ? archiveAllTooMany(count) : archiveAllAsk(count, label)}</p>
    </Modal>
  );
}

export interface MoveAllDestination {
  id: string;
  label: string;
  /** Cartes de la colonne qui comptent dans sa limite (les cartes terminées ne comptent pas). */
  counted: number;
  limit?: number | undefined;
}

/** Choix de la colonne d'arrivée (liste des destinations), partagé par « Déplacer toutes les cartes… » et « Déplacer vers… » (T5a). */
export function DestinationField({ destinations, value, onChange, field = MOVE_ALL_FIELD }: { destinations: readonly MoveAllDestination[]; value: string; onChange: (id: string) => void; field?: string }) {
  return (
    <FormField label={field} htmlFor="move-all-to">
      <select id="move-all-to" value={value} data-autofocus="" onChange={(e) => onChange(e.target.value)} data-testid="move-all-to">
        {destinations.map((d) => (
          <option key={d.id} value={d.id}>
            {d.label}
          </option>
        ))}
      </select>
    </FormField>
  );
}

export function MoveAllDialog({
  label,
  count,
  addedTo,
  destinations,
  keptBy,
  busy,
  onConfirm,
  onClose,
}: {
  label: string;
  count: number;
  /** Nombre de cartes qui comptent dans la limite de la colonne `id` une fois arrivées (les cartes terminées ne comptent pas). */
  addedTo: (columnId: string) => number;
  destinations: readonly MoveAllDestination[];
  /** Nombre de cartes qui seront dans la colonne de leur statut, pas dans celle-ci. */
  keptBy: (columnId: string) => number;
  busy: boolean;
  onConfirm: (destinationId: string) => void;
  onClose: () => void;
}) {
  const [to, setTo] = useState(destinations[0]?.id ?? '');
  const tooMany = count > BULK_MAX;
  const target = destinations.find((d) => d.id === to);
  const kept = target ? keptBy(target.id) : 0;
  const after = target ? target.counted + addedTo(target.id) : 0;
  const state = target?.limit !== undefined ? limitState(after, target.limit) : 'none';
  const note = target && target.limit !== undefined && (state === 'reached' || state === 'exceeded') ? moveAllLimit(target.label, after, target.limit, state) : null;
  const blocked = tooMany ? moveAllTooMany(count) : destinations.length === 0 ? MOVE_ALL_NONE : null;
  return (
    <Modal
      title={moveAllTitle(label)}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{MOVE_ALL_CANCEL}</Button>
          <Button
            variant="primary"
            disabled={blocked !== null || !target}
            onClick={() => target && onConfirm(target.id)}
            {...(blocked !== null ? { 'aria-describedby': 'move-all-why' } : {})}
            {...(busy ? { 'aria-busy': true } : {})}
            data-testid="move-all-confirm"
          >
            {moveAllConfirm(count)}
          </Button>
        </>
      }
    >
      {blocked !== null ? (
        <p id="move-all-why" data-testid="move-all-why">
          {blocked}
        </p>
      ) : (
        <>
          <DestinationField destinations={destinations} value={to} onChange={setTo} />
          <p className="small muted">{MOVE_ALL_HELP}</p>
          {target && kept > 0 && (
            <p role="status" className="kanban-archive-mention small" data-testid="move-all-kept">
              {groupedWillKeep(kept, target.label)}
            </p>
          )}
          {note && (
            <p role="status" className="kanban-archive-mention small" data-testid="move-all-limit">
              {note}
            </p>
          )}
        </>
      )}
    </Modal>
  );
}
