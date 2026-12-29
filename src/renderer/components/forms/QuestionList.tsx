/**
 * Questions d'un sondage, d'un modèle de sondage ou d'un formulaire : réglage, ordre, ajout et retrait. L'ordre se change à la souris par la poignée
 * (D-972), au clavier par « Monter » et « Descendre ».
 */
import { useState, type ReactNode } from 'react';
import { move } from '../../../core/studio/editing';
import { newQuestion, replaceQuestion, SURVEY_MAX_QUESTIONS, type SurveyQuestion } from '../../../core/surveys';
import { Button } from '../ui';
import { QuestionRow } from './QuestionRow';
import './forms.css';

export function QuestionList({
  questions,
  onChange,
  fold = false,
  always = false,
  extra,
}: {
  questions: SurveyQuestion[];
  onChange: (questions: SurveyQuestion[]) => void;
  /** Questions repliées sur leur intitulé. */
  fold?: boolean;
  /** Sondage anonyme : toutes les questions sont posées à chacun. */
  always?: boolean;
  /** Réglages en plus, sous ceux d'une question. */
  extra?: (q: SurveyQuestion) => ReactNode;
}) {
  /** Question tenue par la souris, et celle sur laquelle elle se trouve. */
  const [held, setHeld] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const from = questions.findIndex((q) => q.field.key === held);
  const letGo = () => {
    setHeld(null);
    setOver(null);
  };
  return (
    <>
      <ol className="survey-edit-list">
        {questions.map((q, i) => (
          <li
            key={q.field.key}
            className={['survey-edit-question', i === from ? 'is-dragged' : over === q.field.key && from >= 0 ? (i > from ? 'is-target-after' : 'is-target-before') : ''].filter(Boolean).join(' ')}
            data-survey-edit={q.field.key}
            onDragOver={(e) => {
              if (from < 0) return;
              e.preventDefault();
              if (over !== q.field.key) setOver(q.field.key);
            }}
            onDrop={(e) => {
              if (from < 0) return;
              e.preventDefault();
              if (i !== from) onChange(move(questions, from, i - from));
              letGo();
            }}
          >
            <QuestionRow
              questions={questions}
              index={i}
              fold={fold}
              always={always}
              onChange={(next) => onChange(replaceQuestion(questions, i, next))}
              onMove={(delta) => onChange(move(questions, i, delta))}
              onRemove={() => onChange(questions.filter((_, k) => k !== i))}
              onGrab={() => setHeld(q.field.key)}
              onLetGo={letGo}
            >
              {extra?.(q)}
            </QuestionRow>
          </li>
        ))}
      </ol>
      <Button disabled={questions.length >= SURVEY_MAX_QUESTIONS} onClick={() => onChange([...questions, newQuestion(questions, `Question ${questions.length + 1}`, 'longtext')])}>
        Ajouter une question
      </Button>
    </>
  );
}
