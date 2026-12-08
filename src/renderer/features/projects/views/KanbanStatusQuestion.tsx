/**
 * Bandeau de la première utilisation (tranche l3-6, D-293 Q28) : non bloquant, il demande au chef de projet si déplacer une carte doit
 * changer son statut et l'avancement du projet. « Plus tard » le masque jusqu'à la prochaine ouverture du projet (rien n'est écrit). Il
 * montre l'aperçu des cartes qui changeraient de colonne avec « Oui » : rien ne change en silence.
 */
import { useId } from 'react';
import { Button } from '../../../components/ui';
import './kanban-status.css';
import { ANSWER_LATER, ANSWER_NO, ANSWER_YES, QUESTION_HELP, QUESTION_TEXT, QUESTION_TITLE, previewYes } from './kanban-status-messages';

export interface KanbanStatusQuestionProps {
  /** Références des cartes qui rejoindraient la colonne de leur statut avec « Oui ». */
  preview: readonly string[];
  busy: boolean;
  error: string | null;
  onAnswer: (follows: boolean) => void;
  onLater: () => void;
}

export function KanbanStatusQuestion({ preview, busy, error, onAnswer, onLater }: KanbanStatusQuestionProps) {
  const titleId = useId();
  return (
    <section className="kanban-status-question" role="region" aria-labelledby={titleId} data-testid="kanban-status-question">
      <h3 id={titleId} className="kanban-status-title">
        {QUESTION_TITLE}
      </h3>
      <p className="kanban-status-ask">{QUESTION_TEXT}</p>
      <p className="small muted">{QUESTION_HELP}</p>
      <p className="small" data-testid="kanban-status-preview">
        {previewYes(preview)}
      </p>
      {error && (
        <p className="small kanban-status-error" role="alert">
          {error}
        </p>
      )}
      <div className="kanban-status-actions">
        <Button size="sm" variant="primary" disabled={busy} data-testid="kanban-status-yes" onClick={() => onAnswer(true)}>
          {ANSWER_YES}
        </Button>
        <Button size="sm" disabled={busy} data-testid="kanban-status-no" onClick={() => onAnswer(false)}>
          {ANSWER_NO}
        </Button>
        <Button size="sm" variant="ghost" disabled={busy} data-testid="kanban-status-later" onClick={onLater}>
          {ANSWER_LATER}
        </Button>
      </div>
    </section>
  );
}
