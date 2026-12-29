/**
 * Une règle de la méthode en phrase (SM-22, §18) : SI [question] [est / au moins / est inférieur à…] [valeur] ALORS [élément] [devient obligatoire…].
 * Sans syntaxe : des listes à choisir, « et » ou « ou » seulement après « Ajouter une condition ». Un point lu par une condition ne
 * se propose jamais comme élément visé (ARB-I-07) ; un refus est écrit à l'écran, rien n'est enregistré. Aucune clé technique.
 */
import { useState } from 'react';
import type { MethodDefinition } from '../../../core/contracts/method';
import type { ConditionalRule, ObligationEffect, ObligationEffectKind } from '../../../core/contracts/method-v2';
import {
  effectLabel,
  POINT_STATE_LABELS,
  comparisonChoices,
  comparisonLabel,
  firstValue,
  fromFlat,
  numberRefusal,
  needsValue,
  newFlatCondition,
  pointStateChoices,
  questionChoices,
  readablePointChoices,
  ruleNotes,
  ruleProblems,
  ruleSentence,
  targetChoices,
  toFlat,
  updateRule,
  type FlatCondition,
  type FlatRule,
  type TargetChoice,
} from '../../../core/studio/rule-editing';
import { Button } from '../../components/ui';

export interface RuleSentenceProps {
  def: MethodDefinition;
  rule: ConditionalRule;
  onChange: (def: MethodDefinition) => void;
  onDuplicate: () => void;
  onRemove: () => void;
}

const targetValue = (t: { kind: string; id: string }): string => `${t.kind}:${t.id}`;

export function RuleSentence({ def, rule, onChange, onDuplicate, onRemove }: RuleSentenceProps) {
  // Dernier refus de l'écran : il disparaît à l'action suivante.
  const [refusal, setRefusal] = useState<string | null>(null);
  // Texte tapé dans un champ nombre, gardé tant que la personne écrit : « 0,0 » ne doit pas se relire « 0 » avant « 0,05 ».
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const name = rule.label?.trim() || 'sans nom';
  const suffix = `de la règle de la méthode « ${name} »`;
  const sentence = ruleSentence(def, rule);
  const problems = ruleProblems(def, rule);
  const notes = ruleNotes(def, rule);

  const patch = (change: { label?: string; when?: ConditionalRule['when']; then?: ObligationEffect[] }) => {
    const r = updateRule(def, rule.id, change);
    if ('refused' in r) setRefusal(r.refused);
    else {
      setRefusal(null);
      onChange(r.def);
    }
  };
  const flat = toFlat(rule.when);
  const setFlat = (next: FlatRule) => patch({ when: fromFlat(next, def) });
  const setRow = (i: number, row: FlatCondition) => flat && setFlat({ ...flat, conditions: flat.conditions.map((c, k) => (k === i ? row : c)) });

  const questions = questionChoices(def);
  const points = readablePointChoices(def);
  const targets = targetChoices(def);
  const targetOf = (e: ObligationEffect): TargetChoice | undefined => targets.find((t) => t.kind === e.target.kind && t.id === e.target.id);
  // Un point lu par une condition n'est jamais proposé ; un point déjà visé ici reste affiché tel quel.
  const offered = (e: ObligationEffect): TargetChoice[] => targets.filter((t) => !t.readByCondition || (e.target.kind === 'point' && e.target.id === t.id));

  const setEffect = (j: number, next: ObligationEffect) => patch({ then: rule.then.map((e, k) => (k === j ? next : e)) });
  const chooseTarget = (j: number, value: string) => {
    const t = targets.find((x) => targetValue(x) === value);
    if (!t) return;
    const current = rule.then[j]!;
    const keep = t.effects.includes(current.do);
    setEffect(j, { do: keep ? current.do : t.effects[0]!, target: { kind: t.kind, id: t.id } } as ObligationEffect);
  };
  const addEffect = () => {
    const t = targets.find((x) => !x.readByCondition);
    if (t) patch({ then: [...rule.then, { do: t.effects[0]!, target: { kind: t.kind, id: t.id } } as ObligationEffect] });
  };

  const answerRow = (c: Extract<FlatCondition, { kind: 'answer' }>, i: number) => {
    const field = questions.find((f) => f.key === c.field);
    const options = field?.type === 'enum' ? (field.options ?? []) : field?.type === 'boolean' ? [{ key: 'true', label: 'Oui' }, { key: 'false', label: 'Non' }] : null;
    const offeredOps = comparisonChoices(field);
    // Une comparaison déjà enregistrée qui ne vaut plus pour ce type de question reste affichée ; `ruleProblems` le dit sous la règle.
    const ops = offeredOps.some((o) => o.value === c.op) ? offeredOps : [...offeredOps, { value: c.op, label: comparisonLabel(field, c.op) }];
    const valueLabel = `Valeur de la condition ${i + 1} ${suffix}`;
    const draftKey = `${i}:${c.field}`;
    // Texte du champ nombre (refus du noyau dit à côté) ; `null` pour une autre question.
    const numberText = field?.type === 'number' ? (drafts[draftKey] ?? c.value) : null;
    const setValue = (value: string) => setRow(i, { ...c, value });
    return (
      <>
        <select
          aria-label={`Comparaison de la condition ${i + 1} ${suffix}`}
          value={c.op}
          onChange={(e) => {
            const next = ops.find((o) => o.value === e.target.value);
            if (next) setRow(i, { ...c, op: next.value, value: !needsValue(next.value) ? '' : needsValue(c.op) ? c.value : firstValue(field) });
          }}
        >
          {ops.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        {!needsValue(c.op) ? null : options ? (
          <select aria-label={valueLabel} value={c.value} onChange={(e) => setValue(e.target.value)}>
            {!options.some((o) => o.key === c.value) && <option value={c.value}>{c.value === '' ? 'Choisir…' : `« ${c.value} » (n’existe plus)`}</option>}
            {options.map((o) => (
              <option key={o.key} value={o.key}>
                {o.label}
              </option>
            ))}
          </select>
        ) : field?.type === 'number' ? (
          <input
            aria-label={valueLabel}
            inputMode="decimal"
            value={numberText ?? ''}
            maxLength={40}
            onChange={(e) => {
              setDrafts({ ...drafts, [draftKey]: e.target.value });
              setValue(e.target.value);
            }}
            onBlur={() => {
              const { [draftKey]: _done, ...rest } = drafts;
              setDrafts(rest);
            }}
          />
        ) : field?.type === 'date' ? (
          <input aria-label={valueLabel} type="date" value={c.value} onChange={(e) => setValue(e.target.value)} />
        ) : (
          <input aria-label={valueLabel} value={c.value} maxLength={200} onChange={(e) => setValue(e.target.value)} />
        )}
        {needsValue(c.op) && numberText !== null && numberRefusal(numberText) && (
          <span className="muted small" data-number-refusal>
            {' '}
            {numberRefusal(numberText)}
          </span>
        )}
      </>
    );
  };

  return (
    <fieldset className="studio-card studio-rule" data-rule aria-label={`Règle de la méthode « ${name} »`}>
      <legend>{name}</legend>
      {refusal && (
        <p role="alert" className="banner banner-warning">
          {refusal}
        </p>
      )}
      <label className="studio-inline-label">
        Nom <input aria-label={`Nom ${suffix}`} value={rule.label ?? ''} maxLength={120} onChange={(e) => patch({ label: e.target.value })} />
      </label>

      {flat ? (
        <div className="studio-rule-when">
          {flat.conditions.map((c, i) => (
            <div key={i} className="studio-rule-row">
              <span className="studio-rule-word">{i === 0 ? 'Si' : flat.combinator === 'all' ? 'et' : 'ou'}</span>{' '}
              <select
                aria-label={`Question de la condition ${i + 1} ${suffix}`}
                value={c.kind === 'point' ? `p:${c.point}` : `q:${c.field}`}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v.startsWith('p:')) return setRow(i, { kind: 'point', point: v.slice(2), is: 'refused' });
                  const f = questions.find((x) => x.key === v.slice(2));
                  setRow(i, { kind: 'answer', field: v.slice(2), op: 'eq', value: firstValue(f) });
                }}
              >
                {/* « Titre », ou une question retirée : la liste montre ce que la règle lit, jamais la première question. */}
                {c.kind === 'answer' && !questions.some((f) => f.key === c.field) && <option value={`q:${c.field}`}>{c.field === 'title' ? 'Titre' : `« ${c.field} » (n’existe plus)`}</option>}
                {questions.map((f) => (
                  <option key={f.key} value={`q:${f.key}`}>
                    {f.label}
                  </option>
                ))}
                {points.map((p) => (
                  <option key={p.id} value={`p:${p.id}`}>
                    Décision : {p.label}
                  </option>
                ))}
              </select>{' '}
              {c.kind === 'point' ? (
                <select aria-label={`Décision de la condition ${i + 1} ${suffix}`} value={c.is} onChange={(e) => setRow(i, { ...c, is: e.target.value as FlatCondition & never })}>
                  {pointStateChoices().map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              ) : (
                answerRow(c, i)
              )}
              {flat.conditions.length > 1 && (
                <Button size="sm" aria-label={`Retirer la condition ${i + 1} ${suffix}`} onClick={() => { setDrafts({}); setFlat({ ...flat, conditions: flat.conditions.filter((_, k) => k !== i) }); }}>
                  Retirer la condition
                </Button>
              )}
            </div>
          ))}
          {flat.conditions.length > 1 && (
            <label className="studio-inline-label">
              Lier les conditions par{' '}
              <select aria-label={`Lier les conditions ${suffix}`} value={flat.combinator} onChange={(e) => setFlat({ ...flat, combinator: e.target.value === 'any' ? 'any' : 'all' })}>
                <option value="all">et</option>
                <option value="any">ou</option>
              </select>
            </label>
          )}
          <Button size="sm" aria-label={`Ajouter une condition ${suffix}`} onClick={() => { const next = newFlatCondition(def); if (next) setFlat({ ...flat, conditions: [...flat.conditions, next] }); }}>
            Ajouter une condition
          </Button>
        </div>
      ) : (
        <p className="muted small">Si {sentence.when}. Cette condition est avancée : elle se lit ici, mais ne se modifie pas.</p>
      )}

      <div className="studio-rule-then">
        {rule.then.map((e, j) => {
          const current = targetOf(e);
          return (
            <div key={j} className="studio-rule-row">
              <span className="studio-rule-word">{j === 0 ? 'alors' : 'et'}</span>{' '}
              <select aria-label={`Élément visé par l’effet ${j + 1} ${suffix}`} value={targetValue(e.target)} onChange={(ev) => chooseTarget(j, ev.target.value)}>
                {offered(e).map((t) => (
                  <option key={targetValue(t)} value={targetValue(t)}>
                    {t.label}
                  </option>
                ))}
              </select>{' '}
              <select
                aria-label={`Effet ${j + 1} ${suffix}`}
                value={e.do}
                onChange={(ev) => setEffect(j, { do: ev.target.value as ObligationEffectKind, target: e.target } as ObligationEffect)}
              >
                {(current?.effects ?? (['require', 'make_optional', 'include', 'exclude'] as ObligationEffectKind[])).map((k) => (
                  <option key={k} value={k}>
                    {effectLabel(k, e.target.kind)}
                  </option>
                ))}
              </select>
              <Button size="sm" aria-label={`Retirer l’effet ${j + 1} ${suffix}`} onClick={() => patch({ then: rule.then.filter((_, k) => k !== j) })}>
                Retirer l’effet
              </Button>
            </div>
          );
        })}
        <Button size="sm" aria-label={`Ajouter un effet ${suffix}`} onClick={addEffect}>
          Ajouter un effet
        </Button>
      </div>

      <p className="small" data-rule-in-clear>
        En clair : {sentence.inClear}
      </p>
      {notes.map((n) => (
        <p key={n} className="muted small">
          {n}
        </p>
      ))}
      {problems.map((p) => (
        <p key={p} className="small banner banner-warning">
          {p}
        </p>
      ))}
      <div className="studio-card-actions" role="group" aria-label={`Actions ${suffix}`}>
        <Button size="sm" aria-label={`Dupliquer la règle de la méthode « ${name} »`} onClick={onDuplicate}>
          Dupliquer
        </Button>
        <Button size="sm" aria-label={`Retirer la règle de la méthode « ${name} »`} onClick={onRemove}>
          Retirer
        </Button>
      </div>
    </fieldset>
  );
}

// Les libellés des décisions de point viennent du noyau : rien à redire ici.
void POINT_STATE_LABELS;
