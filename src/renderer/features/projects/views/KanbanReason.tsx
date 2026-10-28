/**
 * Fenêtre commune au commentaire obligatoire et à la justification d'une dérogation (D1A, UC-10, UC-11). Le texte saisi est
 * obligatoire : « Confirmer » reste désactivé tant qu'il est vide. La place (rang) du dépôt est retenue par l'appelant
 * pendant que la fenêtre est ouverte : la carte ne reprend pas son ancienne place.
 */
import { useState } from 'react';
import { Button, FormField, Modal } from '../../../components/ui';
import { DEROGATION_TRACE_NOTE, derogationTitle } from './kanban-messages';

export interface KanbanReasonProps {
  kind: 'comment' | 'derogation';
  cardRef: string;
  /** Libellé de l'étape proposée (titre de la fenêtre de commentaire). */
  stepLabel: string;
  /** Libellé de la colonne visée (titre de la justification). */
  target: string;
  /** Phrase de limite quand la colonne visée est déjà à sa limite : une seule fenêtre pour le geste (D2a). */
  limitNote?: string | undefined;
  onCancel: () => void;
  onConfirm: (text: string) => void;
}

export function KanbanReason({ kind, cardRef, stepLabel, target, limitNote, onCancel, onConfirm }: KanbanReasonProps) {
  const [text, setText] = useState('');
  const derogation = kind === 'derogation';
  return (
    <Modal
      title={derogation ? `${cardRef} — Déroger` : `${cardRef} — ${stepLabel}`}
      onClose={onCancel}
      footer={
        <>
          <Button onClick={onCancel}>Annuler</Button>
          <Button variant="primary" disabled={!text.trim()} onClick={() => onConfirm(text.trim())}>
            Confirmer
          </Button>
        </>
      }
    >
      <FormField label={derogation ? derogationTitle(target) : 'Commentaire obligatoire'} htmlFor="kanban-reason" required hint={derogation ? DEROGATION_TRACE_NOTE : undefined}>
        <textarea id="kanban-reason" rows={3} value={text} onChange={(e) => setText(e.target.value)} />
      </FormField>
      {limitNote && (
        <p className="kanban-reason-limit small" data-testid="kanban-reason-limit">
          {limitNote}
        </p>
      )}
    </Modal>
  );
}
