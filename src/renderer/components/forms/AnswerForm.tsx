/**
 * Formulaire de réponse d'un questionnaire (chantier SONDAGES, D-258) : employé par l'urne, la recopie d'un bulletin et la saisie
 * nominative. Les champs sont ceux de `FieldInput` (réutilisé sans modification) ; deux saisies propres au sondage sont à côté :
 * l'échelle de note (boutons) et le « oui ou non » à trois états (une case à cocher ne sait pas dire « pas de réponse »).
 * Les parties viennent de `layoutSections`. Une question qui dépend d'une autre réponse n'apparaît que quand elle est posée (D-970) ; ce qui y
 * était écrit revient avec elle, et `checkAnswers` ne le garde pas tant qu'elle ne l'est pas. Aucune suggestion ni saisie automatique : `autocomplete="off"`
 * est posé sur le formulaire et sur chaque champ après le rendu ; aucune liste de valeurs déjà saisies n'existe.
 */
import { useEffect, useRef } from 'react';
import type { FieldValue } from '../../../core/contracts/entities';
import type { FormLayoutDef } from '../../../core/contracts/method';
import { isEmpty } from '../../../core/domain/fields';
import { layoutSections } from '../../../core/domain/method-model';
import { askedQuestions, questionFields, type SurveyQuestion } from '../../../core/surveys';
import { FieldInput } from '../FieldInput';

export type Answers = Record<string, FieldValue>;

/** Au moins une question a une réponse : il y a une saisie à perdre. */
export const hasAnswers = (values: Answers): boolean => Object.values(values).some((v) => !isEmpty(v));

function ScaleInput({ id, q, value, onChange, disabled }: { id: string; q: SurveyQuestion; value: FieldValue | undefined; onChange: (v: FieldValue) => void; disabled?: boolean | undefined }) {
  const min = q.field.min ?? 1;
  const max = q.field.max ?? 5;
  const steps = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  return (
    <div className="survey-scale" role="radiogroup" id={id} aria-labelledby={`${id}-label`} data-survey-scale={q.field.key}>
      {steps.map((n) => (
        <label key={n} className="survey-scale-step">
          <input type="radio" name={id} value={n} checked={value === n} disabled={disabled} onChange={() => onChange(n)} />
          <span>{n}</span>
        </label>
      ))}
      {value !== null && value !== undefined && !q.field.required && (
        <button type="button" className="btn btn-ghost btn-sm" disabled={disabled} onClick={() => onChange(null)}>
          Effacer
        </button>
      )}
    </div>
  );
}

function YesNoInput({ id, q, value, onChange, disabled }: { id: string; q: SurveyQuestion; value: FieldValue | undefined; onChange: (v: FieldValue) => void; disabled?: boolean | undefined }) {
  const options: { label: string; v: boolean | null }[] = [{ label: 'Oui', v: true }, { label: 'Non', v: false }];
  if (!q.field.required) options.push({ label: 'Sans réponse', v: null });
  return (
    <div className="survey-yesno" role="radiogroup" id={id} aria-labelledby={`${id}-label`}>
      {options.map((o) => (
        <label key={o.label} className="checkbox">
          <input type="radio" name={id} checked={(value ?? null) === o.v} disabled={disabled} onChange={() => onChange(o.v)} />
          {o.label}
        </label>
      ))}
    </div>
  );
}

export function AnswerForm({
  idPrefix,
  questions,
  layout,
  values,
  onChange,
  issues,
  disabled,
}: {
  idPrefix: string;
  questions: readonly SurveyQuestion[];
  layout: FormLayoutDef | null | undefined;
  values: Answers;
  onChange: (next: Answers) => void;
  /** Refus par question (`fields.<clé>` → phrase). */
  issues?: Readonly<Record<string, string>> | undefined;
  disabled?: boolean | undefined;
}) {
  const root = useRef<HTMLDivElement>(null);
  // Aucune saisie automatique ni suggestion du navigateur, sur chaque champ (les champs viennent d'un composant commun, non modifié).
  useEffect(() => {
    root.current?.querySelectorAll('input, textarea, select').forEach((el) => el.setAttribute('autocomplete', 'off'));
  });
  const byKey = new Map(questions.map((q) => [q.field.key, q]));
  const asked = new Set(askedQuestions(questions, values).map((q) => q.field.key));
  const sections = layoutSections(questionFields(questions), layout ?? undefined)
    .map((s) => ({ ...s, fields: s.fields.filter((f) => asked.has(f.key)) }))
    .filter((s) => s.fields.length > 0);
  const set = (key: string, v: FieldValue) => {
    const next = { ...values };
    if (v === null || v === '' || (Array.isArray(v) && v.length === 0)) delete next[key];
    else next[key] = v;
    onChange(next);
  };
  return (
    <div ref={root} className="survey-form" data-survey="formulaire">
      {sections.map((section) => (
        <fieldset key={section.key} className="survey-section">
          {section.label && <legend>{section.label}</legend>}
          {section.description && <p className="small muted">{section.description}</p>}
          {section.fields.map((f) => {
            const q = byKey.get(f.key)!;
            const id = `${idPrefix}-${f.key}`;
            const error = issues?.[`fields.${f.key}`];
            const described = [f.description ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ') || undefined;
            return (
              <div key={f.key} className={`form-field survey-question ${error ? 'has-error' : ''}`} data-survey-question={f.key}>
                <label htmlFor={id} id={`${id}-label`}>
                  {f.label}
                  {f.required && <span className="required" aria-hidden="true"> *</span>}
                  {f.required && <span className="sr-only"> (obligatoire)</span>}
                </label>
                {f.description && (
                  <div className="hint" id={`${id}-hint`}>
                    {f.description}
                  </div>
                )}
                {q.display === 'scale' ? (
                  <ScaleInput id={id} q={q} value={values[f.key]} onChange={(v) => set(f.key, v)} disabled={disabled} />
                ) : f.type === 'boolean' ? (
                  <YesNoInput id={id} q={q} value={values[f.key]} onChange={(v) => set(f.key, v)} disabled={disabled} />
                ) : (
                  <FieldInput def={f} id={id} value={values[f.key]} onChange={(v) => set(f.key, v)} disabled={disabled} aria-describedby={described} aria-labelledby={`${id}-label`} aria-invalid={error ? true : undefined} />
                )}
                {(f.type === 'text' || f.type === 'longtext') && f.max !== undefined && <div className="hint">{f.max} caractères au plus.</div>}
                {error && (
                  <div className="field-error" role="alert" id={`${id}-error`}>
                    {error}
                  </div>
                )}
              </div>
            );
          })}
        </fieldset>
      ))}
    </div>
  );
}

/** Refus du serveur rangés par question (`details` d'une erreur de validation : liste de `{ path, message }`). */
export function issuesByPath(details: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!Array.isArray(details)) return out;
  for (const d of details) {
    if (d && typeof d === 'object' && typeof (d as { path?: unknown }).path === 'string' && typeof (d as { message?: unknown }).message === 'string') {
      out[(d as { path: string }).path] ??= (d as { message: string }).message;
    }
  }
  return out;
}
