/**
 * Dépôt d'une carte qui change son statut (tranche l3-6, D-293 Q28) : panneau de refus (passage non prévu, passage refusé avec les
 * raisons du noyau, échec de l'écriture) et fenêtre de champs demandés (D-596), de commentaire ou d'exception justifiée, avec les libellés de la fiche
 * (`ItemEditor.tsx`). La carte reste à sa place tant que le passage n'est pas écrit. Rendu une fois au niveau du tableau.
 */
import { useState } from 'react';
import type { FieldValues, Item, TransitionOption } from '../../../../core/contracts/entities';
import type { ObjectTypeDef, WorkflowDef } from '../../../../core/contracts/method';
import type { ReferenceOption } from '../../../components/FieldInput';
import { Button, FormField, Modal } from '../../../components/ui';
import './kanban-status.css';
import { TransitionAskFields, useTransitionAnswers } from '../transition-ask';
import { DEROGATE_BUTTON, DEROGATION_HINT, SUBMIT_COMMENT, SUBMIT_DEROGATION, commentLabel, derogationLabel } from '../status-texts';
import { TRANSITION_CANCEL, TRANSITION_CLOSE, dialogTitle, notPlanned, refusedTitle, stays } from './kanban-status-messages';

export type TransitionDialogKind = 'not-planned' | 'refused' | 'failed' | 'comment' | 'derogation';

export interface KanbanTransitionDialogProps {
  kind: TransitionDialogKind;
  cardRef: string;
  /** Statut de la carte et statut visé (noms de la méthode). */
  fromLabel: string;
  toLabel: string;
  /** Nom du passage dans la méthode (« Terminer »), ou le nom du statut visé. */
  optionLabel: string;
  /** Colonne où la carte reste. */
  columnLabel: string;
  /** Raisons du noyau (refus), ou la phrase de l'échec. */
  reasons: readonly string[];
  /** La méthode permet l'exception justifiée. */
  derogable: boolean;
  busy: boolean;
  error: string | null;
  /** Champs demandés (D-596) : la carte, sa sorte, le passage, et les éléments proposés à un champ « référence ». Absent : aucun. */
  ask?: { workflow: WorkflowDef | undefined; item: Item; type: ObjectTypeDef; option: TransitionOption; referenceOptions: (refType: string | undefined) => ReferenceOption[] } | undefined;
  /** Commentaire ou motif saisi (`derogation` : motif d'exception), et réponses aux champs demandés. */
  onSubmit: (text: string, derogation: boolean, fields: FieldValues | undefined) => void;
  /** Ouvrir la saisie du motif d'exception. */
  onDerogate: () => void;
  onClose: () => void;
}

export function KanbanTransitionDialog(p: KanbanTransitionDialogProps) {
  const [text, setText] = useState('');
  const answers = useTransitionAnswers(p.ask?.workflow, p.ask?.type, p.ask?.item, p.ask?.option);
  if (p.kind === 'comment' || p.kind === 'derogation') {
    const derogation = p.kind === 'derogation';
    const needsText = derogation || !p.ask || p.ask.option.commentRequired;
    return (
      <Modal
        title={dialogTitle(p.cardRef, p.toLabel)}
        onClose={p.onClose}
        footer={
          <>
            <Button onClick={p.onClose}>{TRANSITION_CANCEL}</Button>
            {p.derogable && !derogation && (
              <Button variant="ghost" disabled={p.busy} data-testid="kanban-transition-derogate" onClick={p.onDerogate}>
                {DEROGATE_BUTTON}
              </Button>
            )}
            <Button variant="primary" disabled={(needsText && !text.trim()) || answers.incomplete || p.busy} data-testid="kanban-transition-submit" onClick={() => p.onSubmit(text.trim(), derogation, answers.fields)}>
              {derogation ? SUBMIT_DEROGATION : SUBMIT_COMMENT}
            </Button>
          </>
        }
      >
        {derogation && p.reasons.length > 0 && (
          <ul className="small" data-testid="kanban-transition-reasons">
            {p.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        )}
        {p.ask && <TransitionAskFields type={p.ask.type} referenceOptions={p.ask.referenceOptions} answers={answers} idPrefix="kanban-transition-f" />}
        {needsText && <FormField label={derogation ? derogationLabel(p.optionLabel) : commentLabel(p.optionLabel)} htmlFor="kanban-transition-text" required hint={derogation ? DEROGATION_HINT : undefined}>
          <textarea id="kanban-transition-text" rows={3} value={text} data-testid="kanban-transition-text" onChange={(e) => setText(e.target.value)} />
        </FormField>}
        {p.error && (
          <p className="small kanban-status-error" role="alert">
            {p.error}
          </p>
        )}
      </Modal>
    );
  }
  return (
    <div className="kanban-status-refusal" role="alert" data-testid="kanban-transition-refusal">
      {p.kind === 'not-planned' ? (
        <p>{notPlanned(p.cardRef, p.fromLabel, p.toLabel, p.columnLabel)}</p>
      ) : (
        <>
          {p.kind === 'refused' && <p>{refusedTitle(p.cardRef, p.toLabel)}</p>}
          <ul>
            {p.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          <p>{stays(p.columnLabel)}</p>
        </>
      )}
      <div className="kanban-status-actions">
        {p.kind === 'refused' && p.derogable && (
          <Button size="sm" variant="ghost" disabled={p.busy} data-testid="kanban-transition-derogate" onClick={p.onDerogate}>
            {DEROGATE_BUTTON}
          </Button>
        )}
        <Button size="sm" data-testid="kanban-transition-close" onClick={p.onClose}>
          {TRANSITION_CLOSE}
        </Button>
      </div>
    </div>
  );
}
