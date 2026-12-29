/** Réglage d'une question : intitulé, sorte de réponse, quand la poser, aide, bornes et choix. Commun aux sondages (D-258) et aux formulaires (D-702). */
import { useId, useState, type ReactNode } from 'react';
import { QUESTION_KINDS, QUESTION_KIND_LABELS, SURVEY_MAX_OPTIONS, changeQuestionKind, conditionProblem, generatedOptions, kindOf, type QuestionKind, type SurveyQuestion } from '../../../core/surveys';
import { Sign } from '../icons';
import { Button } from '../ui';
import { ConditionField } from './ConditionField';

export function QuestionRow({
  questions,
  index,
  onChange,
  onMove,
  onRemove,
  onGrab,
  onLetGo,
  fold = false,
  always = false,
  children,
}: {
  questions: readonly SurveyQuestion[];
  index: number;
  onChange: (q: SurveyQuestion) => void;
  onMove: (delta: number) => void;
  onRemove: () => void;
  /** La question est prise à la souris, puis lâchée. */
  onGrab: () => void;
  onLetGo: () => void;
  /** Question repliée sur son intitulé tant qu'on ne l'ouvre pas : un formulaire de départ en a une dizaine. */
  fold?: boolean;
  /** Aucune question ne peut dépendre d'une autre (sondage anonyme). */
  always?: boolean;
  /** Réglages en plus, sous ceux de la question. */
  children?: ReactNode;
}) {
  const id = useId();
  const q = questions[index]!;
  const count = questions.length;
  const [open, setOpen] = useState(!fold);
  const f = q.field;
  const kind = kindOf(q);
  const setField = (patch: Partial<SurveyQuestion['field']>) => onChange({ ...q, field: { ...f, ...patch } });
  const options = f.options ?? [];
  const number = (raw: string): number | undefined => (raw.trim() === '' || !Number.isFinite(Number(raw)) ? undefined : Number(raw));
  const bounds = (patch: { min?: number | undefined; max?: number | undefined }) => {
    const next = { ...f, ...patch };
    if (next.min === undefined) delete next.min;
    if (next.max === undefined) delete next.max;
    onChange({ ...q, field: next });
  };
  return (
    <>
      <div className="survey-edit-head">
        {count > 1 && (
          // La poignée seule se prend : le texte d'une case reste sélectionnable. Au clavier, « Monter » et « Descendre » font le même geste.
          <span
            className="survey-edit-grip"
            draggable
            aria-hidden="true"
            title="Glisser pour déplacer la question"
            onDragStart={(e) => {
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', f.label);
              const card = e.currentTarget.closest('li');
              if (card) e.dataTransfer.setDragImage(card, 12, 12);
              onGrab();
            }}
            onDragEnd={onLetGo}
          >
            <Sign kind="grip" />
          </span>
        )}
        {fold ? (
          <button type="button" className="disclosure survey-edit-fold" aria-expanded={open} aria-controls={`${id}-body`} onClick={() => setOpen((v) => !v)}>
            <Sign kind={open ? 'open' : 'closed'} /> {index + 1}. {f.label || 'Sans intitulé'}
            <span className="small muted">
              {QUESTION_KIND_LABELS[kind]}
              {f.required && ', obligatoire'}
              {q.askIf && (always || conditionProblem(questions, index) ? ', condition à revoir' : ', posée selon une autre réponse')}
            </span>
          </button>
        ) : (
          <strong>Question {index + 1}</strong>
        )}
        <span className="survey-edit-tools">
          <Button size="sm" variant="ghost" atEdge={index === 0} onClick={() => onMove(-1)} aria-label={`Monter la question ${index + 1}`}>
            Monter
          </Button>
          <Button size="sm" variant="ghost" atEdge={index === count - 1} onClick={() => onMove(1)} aria-label={`Descendre la question ${index + 1}`}>
            Descendre
          </Button>
          <Button size="sm" variant="ghost" disabled={count <= 1} onClick={onRemove} aria-label={`Retirer la question ${index + 1}`}>
            Retirer
          </Button>
        </span>
      </div>
      <div id={`${id}-body`} hidden={!open}>
        <div className="survey-edit-grid">
          <div className="form-field">
            <label htmlFor={`${id}-label`}>Intitulé de la question</label>
            <input id={`${id}-label`} type="text" maxLength={120} value={f.label} onChange={(e) => setField({ label: e.target.value })} />
          </div>
          <div className="form-field">
            <label htmlFor={`${id}-kind`}>Sorte de réponse</label>
            <select id={`${id}-kind`} value={kind} onChange={(e) => onChange(changeQuestionKind(q, e.target.value as QuestionKind))}>
              {QUESTION_KINDS.map((k) => (
                <option key={k} value={k}>
                  {QUESTION_KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="form-field">
          <label htmlFor={`${id}-help`}>Aide affichée sous la question (facultatif)</label>
          <input
            id={`${id}-help`}
            type="text"
            maxLength={2000}
            value={f.description ?? ''}
            onChange={(e) => {
              const next = { ...f };
              if (e.target.value === '') delete next.description;
              else next.description = e.target.value;
              onChange({ ...q, field: next });
            }}
          />
        </div>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={f.required === true}
            onChange={(e) => {
              const next = { ...f };
              if (e.target.checked) next.required = true;
              else delete next.required;
              onChange({ ...q, field: next });
            }}
          />
          {q.askIf ? 'Réponse obligatoire quand la question est posée' : 'Réponse obligatoire'}
        </label>
        <ConditionField questions={questions} index={index} always={always} onChange={onChange} />
        {(kind === 'scale' || kind === 'number') && (
          <div className="survey-edit-grid">
            <div className="form-field">
              <label htmlFor={`${id}-min`}>{kind === 'scale' ? 'Première note' : 'Minimum (facultatif)'}</label>
              <input id={`${id}-min`} type="number" value={f.min ?? ''} onChange={(e) => bounds({ min: number(e.target.value) })} />
            </div>
            <div className="form-field">
              <label htmlFor={`${id}-max`}>{kind === 'scale' ? 'Dernière note' : 'Maximum (facultatif)'}</label>
              <input id={`${id}-max`} type="number" value={f.max ?? ''} onChange={(e) => bounds({ max: number(e.target.value) })} />
            </div>
          </div>
        )}
        {(kind === 'text' || kind === 'longtext') && (
          <div className="form-field">
            <label htmlFor={`${id}-len`}>Longueur maximale, en caractères (facultatif)</label>
            <input id={`${id}-len`} type="number" min={1} value={f.max ?? ''} onChange={(e) => bounds({ max: number(e.target.value) })} />
          </div>
        )}
        {(kind === 'enum' || kind === 'multienum') && (
          <fieldset className="survey-edit-options">
            <legend>Options proposées (une date ou un créneau s’écrit ici, en clair)</legend>
            <ul>
              {options.map((o, i) => (
                <li key={o.key}>
                  <label className="sr-only" htmlFor={`${id}-opt-${o.key}`}>
                    Option {i + 1}
                  </label>
                  <input id={`${id}-opt-${o.key}`} type="text" maxLength={120} value={o.label} onChange={(e) => setField({ options: options.map((x) => (x.key === o.key ? { ...x, label: e.target.value } : x)) })} />
                  <Button size="sm" variant="ghost" disabled={options.length <= 2} onClick={() => setField({ options: options.filter((x) => x.key !== o.key) })} aria-label={`Retirer l’option ${i + 1}`}>
                    Retirer
                  </Button>
                </li>
              ))}
            </ul>
            <Button size="sm" disabled={options.length >= SURVEY_MAX_OPTIONS} onClick={() => setField({ options: [...options, ...generatedOptions([`Option ${options.length + 1}`], options.map((o) => o.key))] })}>
              Ajouter une option
            </Button>
          </fieldset>
        )}
        {children}
      </div>
    </>
  );
}
