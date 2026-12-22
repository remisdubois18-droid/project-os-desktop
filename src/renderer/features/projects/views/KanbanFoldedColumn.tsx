/**
 * Colonne repliée et fenêtre d'insertion d'une colonne (T6a, UC-16). La bande repliée est un bouton à texte visible (« Déplier la
 * colonne « X » (N cartes) » en nom accessible, le nom, le nombre et l'état de la limite écrits) : jamais la couleur ni une icône seule.
 * Elle ne reçoit pas de carte au glisser ; elle reçoit une colonne glissée (gérée par le tableau). La fenêtre d'insertion demande le nom de
 * la colonne neuve ; c'est le tableau qui calcule le rang et écrit (`board-arrange.ts`).
 */
import { useState, type HTMLAttributes } from 'react';
import { cutColumnName, validateColumnLabel } from '../../../../core/domain/board';
import { Button, FormField, Modal } from '../../../components/ui';
import { FOLD_HELP, foldedLimitWords, unfoldName } from './kanban-fold-messages';
import { INSERT_CANCEL, INSERT_FIELD, INSERT_SUBMIT, insertTitle } from './kanban-arrange-messages';
import { Sign } from '../../../components/icons';
import './kanban-fold.css';
import './kanban-arrange.css';

export interface KanbanFoldedColumnProps {
  columnId: string;
  label: string;
  /** Cartes de la colonne, filtre ignoré (le repli n'est pas un filtre). */
  cards: number;
  limit: number | null;
  /** Cartes de la colonne qui comptent dans sa limite (les terminées n'y comptent pas). */
  counted: number;
  done: number;
  className?: string;
  onUnfold: () => void;
  /** Propriétés du glisser d'une colonne (la bande se glisse comme une colonne), ou rien. */
  dragProps?: HTMLAttributes<HTMLElement> & { draggable?: boolean };
  /** Position de l'insertion en cours de glisser (trait porté par la bande). */
  dropSpot?: 'before' | 'after' | undefined;
  onKeyDown?: (e: React.KeyboardEvent<HTMLElement>) => void;
}

export function KanbanFoldedColumn({ columnId, label, cards, limit, counted, done, className = '', onUnfold, dragProps, dropSpot, onKeyDown }: KanbanFoldedColumnProps) {
  const limitWords = foldedLimitWords(counted, limit, done);
  const name = unfoldName(label, cards);
  return (
    <section
      className={`kanban-col kanban-col-folded ${className}${dropSpot ? ` col-drop-${dropSpot}` : ''}`}
      aria-label={`Colonne ${cutColumnName(label)} (repliée)`}
      data-column-id={columnId}
      data-folded=""
      {...(dragProps ?? {})}
    >
      <button type="button" className="kanban-fold-open" data-testid="kanban-fold-open" aria-label={name} aria-describedby={`kanban-fold-help-${columnId}`} onClick={onUnfold} {...(onKeyDown ? { onKeyDown } : {})}>
        <span className="kanban-fold-chevron" aria-hidden="true">
          <Sign kind="closed" />
        </span>
        <span className="kanban-fold-label">{label}</span>
        <span className="kanban-fold-count">{cards}</span>
        {limitWords && <span className="kanban-fold-limit">{limitWords}</span>}
      </button>
      <span id={`kanban-fold-help-${columnId}`} className="sr-only">
        {FOLD_HELP}
      </span>
    </section>
  );
}

export interface InsertColumnDialogProps {
  side: 'before' | 'after';
  anchorLabel: string;
  busy: boolean;
  /** Le nom saisi ; rend la phrase d'un refus (la fenêtre reste ouverte), ou `null` quand c'est écrit. */
  onSubmit: (name: string) => Promise<string | null> | string | null;
  onClose: () => void;
}

export function InsertColumnDialog({ side, anchorLabel, busy, onSubmit, onClose }: InsertColumnDialogProps) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const submit = async () => {
    const check = validateColumnLabel(name);
    if (!check.ok) {
      setError(check.message);
      return;
    }
    const refused = await onSubmit(check.label);
    if (refused) setError(refused);
  };
  return (
    <Modal
      title={insertTitle(side, anchorLabel)}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{INSERT_CANCEL}</Button>
          <Button variant="primary" onClick={() => void submit()} {...(busy ? { 'aria-busy': true } : {})} data-testid="kanban-insert-submit">
            {INSERT_SUBMIT}
          </Button>
        </>
      }
    >
      <form
        className="kanban-insert-column-form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <FormField label={INSERT_FIELD} htmlFor="kanban-insert-field">
          <input id="kanban-insert-field" type="text" value={name} data-autofocus="" autoComplete="off" aria-invalid={error ? true : undefined} data-testid="kanban-insert-field" onChange={(e) => { setName(e.target.value); setError(''); }} />
        </FormField>
        {error && (
          <p className="kanban-quick-add-error small" role="alert" data-testid="kanban-insert-error">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
