/** Quand poser une question (D-970) : toujours, ou selon la réponse à une question placée avant. */
import { useId } from 'react';
import { conditionChoices, conditionProblem, type SurveyQuestion } from '../../../core/surveys';

export function ConditionField({ questions, index, always: allAsked, onChange }: { questions: readonly SurveyQuestion[]; index: number; always: boolean; onChange: (q: SurveyQuestion) => void }) {
  const id = useId();
  const q = questions[index]!;
  const { askIf, ...always } = q;
  const parents = questions.slice(0, index).flatMap((x, i) => (conditionChoices(x) ? [{ key: x.field.key, label: `${i + 1}. ${x.field.label}` }] : []));
  if ((parents.length === 0 || allAsked) && !askIf) return null;
  const chosen = askIf && parents.some((p) => p.key === askIf.key) ? questions.find((x) => x.field.key === askIf.key) : undefined;
  const problem = askIf && allAsked ? 'un sondage anonyme pose toutes ses questions à chacun. Choisissez « Toujours ».' : conditionProblem(questions, index);
  return (
    <div className="survey-edit-when">
      <div className="form-field">
        <label htmlFor={`${id}-when`}>Poser cette question</label>
        <select id={`${id}-when`} value={askIf?.key ?? ''} aria-describedby={problem ? `${id}-problem` : undefined} onChange={(e) => onChange(e.target.value === '' ? always : { ...always, askIf: { key: e.target.value, in: [] } })}>
          <option value="">Toujours</option>
          {parents.map((p) => (
            <option key={p.key} value={p.key}>
              Selon la réponse à « {p.label} »
            </option>
          ))}
          {askIf && !chosen && <option value={askIf.key}>Selon une question retirée, placée après ou changée</option>}
        </select>
      </div>
      {askIf && chosen && (
        <fieldset className="survey-edit-options">
          <legend>{chosen.field.type === 'multienum' ? 'Si l’une de ces réponses est cochée' : 'Si la réponse est'}</legend>
          {conditionChoices(chosen)!.map((c) => (
            <label key={c.key} className="checkbox">
              <input type="checkbox" checked={askIf.in.includes(c.key)} onChange={(e) => onChange({ ...always, askIf: { key: askIf.key, in: e.target.checked ? [...askIf.in, c.key] : askIf.in.filter((k) => k !== c.key) } })} />
              {c.label}
            </label>
          ))}
        </fieldset>
      )}
      {problem && (
        <p className="survey-edit-problem" id={`${id}-problem`}>
          À revoir : {problem}
        </p>
      )}
    </div>
  );
}
