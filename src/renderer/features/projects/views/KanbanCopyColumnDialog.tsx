/**
 * Fenêtre « Copier la colonne » (T6c, UC-16, UC-37). Affichage pur : l'écran du tableau calcule le rang, appelle `board.copyColumn`
 * puis, pour « avec ses cartes », le moteur de copie d'une carte de T5 carte par carte. Le focus initial est le champ du nom ; Échap ferme et
 * le tableau rend le focus à « Menu ». « La colonne avec ses cartes » est inactive **avec sa raison dite** (plus de cartes que la borne de T5,
 * aucune carte). La phrase du filtre ignoré n'est dite que quand un filtre est actif.
 */
import { useState } from 'react';
import { validateColumnLabel } from '../../../../core/domain/board';
import { copyColumnName, copyWithCardsProblem } from '../../../../core/domain/board-arrange';
import { COPY_MAX_CARDS } from '../../../../core/domain/board-selection';
import { Button, FormField, Modal } from '../../../components/ui';
import {
  COPY_ARCHIVED_STAY,
  COPY_CANCEL,
  COPY_CARDS_HELP,
  COPY_CHOICE,
  COPY_CONDITION_IGNORED,
  COPY_FILTER_IGNORED,
  COPY_LIMIT_KEPT,
  COPY_NAME_FIELD,
  COPY_ONLY,
  COPY_PLACE,
  COPY_SUBMIT,
  COPY_WITH,
  copyTitle,
} from './kanban-copy-messages';
import './kanban-sort.css';

export interface KanbanCopyColumnDialogProps {
  label: string;
  /** Cartes de la colonne, archivées exclues, filtre ignoré. */
  cardCount: number;
  /** Pourquoi les cartes ne peuvent pas être copiées dans un projet partagé (D-535) ; `null` : elles le peuvent. */
  cardsNote?: string | null;
  filtering: boolean;
  /** C'est la condition de la vue qui en cache, pas un filtre (D-597). */
  byView?: boolean;
  busy: boolean;
  error?: string | null;
  onConfirm: (choice: { name: string; withCards: boolean }) => void;
  onClose: () => void;
}

export function KanbanCopyColumnDialog({ label, cardCount, cardsNote = null, filtering, byView = false, busy, error, onConfirm, onClose }: KanbanCopyColumnDialogProps) {
  const [name, setName] = useState(() => copyColumnName(label));
  const [withCards, setWithCards] = useState(false);
  const [problem, setProblem] = useState('');
  const why = cardsNote ?? copyWithCardsProblem(cardCount, COPY_MAX_CARDS)?.reason ?? null;
  const submit = () => {
    const check = validateColumnLabel(name);
    if (!check.ok) {
      setProblem(check.message);
      return;
    }
    onConfirm({ name: check.label, withCards: withCards && why === null });
  };
  return (
    <Modal
      title={copyTitle(label)}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{COPY_CANCEL}</Button>
          <Button variant="primary" onClick={submit} {...(busy ? { 'aria-busy': true } : {})} data-testid="kanban-copy-submit">
            {COPY_SUBMIT}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <FormField label={COPY_NAME_FIELD} htmlFor="kanban-copy-name">
          <input id="kanban-copy-name" type="text" value={name} data-autofocus="" autoComplete="off" aria-invalid={problem ? true : undefined} data-testid="kanban-copy-name" onChange={(e) => { setName(e.target.value); setProblem(''); }} />
        </FormField>
        {problem && (
          <p className="kanban-quick-add-error small" role="alert" data-testid="kanban-copy-problem">
            {problem}
          </p>
        )}
        <fieldset className="kanban-sort-choices" data-testid="kanban-copy-choices">
          <legend>{COPY_CHOICE}</legend>
          <label className="kanban-sort-choice">
            <input type="radio" name="kanban-copy-kind" checked={!withCards} data-testid="kanban-copy-only" onChange={() => setWithCards(false)} /> {COPY_ONLY}
          </label>
          <label className="kanban-sort-choice">
            <input
              type="radio"
              name="kanban-copy-kind"
              checked={withCards && why === null}
              disabled={why !== null}
              {...(why !== null ? { 'aria-describedby': 'kanban-copy-why' } : {})}
              data-testid="kanban-copy-with"
              onChange={() => setWithCards(true)}
            />{' '}
            {COPY_WITH}
          </label>
        </fieldset>
        {why !== null && (
          <p id="kanban-copy-why" className="small muted" data-testid="kanban-copy-why">
            {why}
          </p>
        )}
        <p className="small muted">{COPY_PLACE}</p>
        <p className="small muted">{COPY_LIMIT_KEPT}</p>
        <p className="small muted">{COPY_ARCHIVED_STAY}</p>
        {filtering && (
          <p className="small muted" data-testid="kanban-copy-filter-note">
            {byView ? COPY_CONDITION_IGNORED : COPY_FILTER_IGNORED}
          </p>
        )}
        {withCards && why === null && (
          <p className="small muted" data-testid="kanban-copy-cards-help">
            {COPY_CARDS_HELP}
          </p>
        )}
        {error && (
          <p className="kanban-quick-add-error small" role="alert" data-testid="kanban-copy-error">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
