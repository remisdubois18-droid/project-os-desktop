/** Suite d'un changement de statut dans la fiche : champs demandés (D-596), commentaire exigé ou motif d'exception, puis « Confirmer ». */
import { useState } from 'react';
import type { FieldValues, Item, TransitionOption } from '../../../core/contracts/entities';
import type { ObjectTypeDef, WorkflowDef } from '../../../core/contracts/method';
import type { ReferenceOption } from '../../components/FieldInput';
import { Button, FormField } from '../../components/ui';
import { commentLabel, DEROGATE_BUTTON, DEROGATION_HINT, derogationLabel, SUBMIT_COMMENT, SUBMIT_DEROGATION } from './status-texts';
import { TransitionAskFields, useTransitionAnswers } from './transition-ask';

export function ItemTransitionForm({
  workflow,
  type,
  item,
  option,
  derogation: asked,
  busy,
  referenceOptions,
  onSubmit,
  onCancel,
}: {
  workflow: WorkflowDef | undefined;
  type: ObjectTypeDef;
  item: Item;
  option: TransitionOption;
  derogation: boolean;
  busy: boolean;
  referenceOptions: (refType: string | undefined) => ReferenceOption[];
  onSubmit: (comment: string, fields: FieldValues | undefined, derogation: boolean) => void;
  onCancel: () => void;
}) {
  const [comment, setComment] = useState('');
  // Passage ouvert parce qu'une réponse peut remplir sa condition : l'exception reste possible sans cette réponse.
  const [derogation, setDerogation] = useState(asked);
  const answers = useTransitionAnswers(workflow, type, item, option);
  const needsText = option.commentRequired || derogation;
  return (
    <div className="comment-box">
      <TransitionAskFields type={type} answers={answers} idPrefix="transition-f" referenceOptions={referenceOptions} />
      {needsText && (
        <FormField label={derogation ? derogationLabel(option.label) : commentLabel(option.label)} htmlFor="transition-comment" required hint={derogation ? DEROGATION_HINT : undefined}>
          <textarea id="transition-comment" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} />
        </FormField>
      )}
      <Button size="sm" variant="primary" disabled={(needsText && !comment.trim()) || answers.incomplete || busy} onClick={() => onSubmit(comment.trim(), answers.fields, derogation)}>
        {derogation ? SUBMIT_DEROGATION : SUBMIT_COMMENT}
      </Button>
      {option.derogable && !derogation && (
        <Button size="sm" variant="ghost" onClick={() => setDerogation(true)}>
          {DEROGATE_BUTTON}
        </Button>
      )}
      <Button size="sm" variant="ghost" onClick={onCancel}>
        Annuler
      </Button>
    </div>
  );
}
