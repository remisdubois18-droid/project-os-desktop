/**
 * Constructeur de conditions d'une transition (UC-10) : lignes champ / opérateur / valeur,
 * combinées par « et » ou « ou », message d'explication facultatif.
 */
import { useState } from 'react';
import type { CompareOp, Condition, Expression, FieldDef, Scalar, WorkflowStateDef } from '../../../core/contracts/method';
import {
  COMPARE_OPS,
  OPERATOR_LABELS,
  calcRow,
  defaultRowFor,
  describeConditions,
  fromBuilder,
  operatorsFor,
  toBuilder,
  type BuilderOperator,
  type BuilderRow,
  type ConditionBuilder,
} from '../../../core/studio/condition-builder';
import { calcCondition, calcRefusal } from '../../../core/studio/formula-text';
import { Button } from '../../components/ui';
import { CalcInput } from './CalcInput';
import { fid } from './paths';

/** Choix « Un calcul… » des deux listes : une clé de champ ne contient pas de signe égal. */
const CALC = '=calcul';

type FieldChoice = { key: string; label: string; def: FieldDef | 'title' | 'state' | undefined };

function parseScalar(text: string, def: FieldChoice['def']): Scalar {
  if (def !== 'title' && def !== 'state' && def?.type === 'number') {
    const n = Number(text.replace(',', '.'));
    return text.trim() === '' || !Number.isFinite(n) ? null : n;
  }
  return text;
}

/** Liste de valeurs libres : saisie locale, prise en compte à la sortie du champ. */
function ListInput({ id, label, values, onCommit }: { id: string; label: string; values: Scalar[]; onCommit: (text: string) => void }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <input
      id={id}
      aria-label={label}
      value={text ?? values.map(String).join(' ; ')}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        if (text !== null) onCommit(text);
        setText(null);
      }}
    />
  );
}

/** Statut ou choix cité par la condition et retiré de la méthode ; sans valeur : rien n'est encore choisi. */
const goneLabel = (value: Scalar): string => (value === null || value === '' ? 'Choisir…' : `« ${String(value)} » (n’existe plus)`);

function ValueInput({
  row,
  choice,
  states,
  id,
  label,
  onChange,
}: {
  row: BuilderRow;
  choice: FieldChoice | undefined;
  states: WorkflowStateDef[];
  id: string;
  label: string;
  onChange: (row: BuilderRow) => void;
}) {
  const def = choice?.def;
  const options: { key: string; label: string }[] | null =
    def === 'state' ? states.map((s) => ({ key: s.key, label: s.label })) : def && def !== 'title' && def.options ? def.options : null;
  if (row.op === 'filled' || row.op === 'empty') return null;
  if (row.op === 'in') {
    const values = row.values ?? [];
    if (options) {
      const gone = values.filter((v) => !options.some((o) => o.key === v));
      return (
        <div className="checkbox-group" role="group" aria-label={label} id={id}>
          {options.map((o) => (
            <label key={o.key} className="checkbox">
              <input
                type="checkbox"
                checked={values.includes(o.key)}
                onChange={(e) => onChange({ ...row, values: e.target.checked ? [...values, o.key] : values.filter((v) => v !== o.key) })}
              />
              {o.label}
            </label>
          ))}
          {/* Une valeur retirée de la méthode se voit et se décoche. */}
          {gone.map((v) => (
            <label key={`gone-${String(v)}`} className="checkbox">
              <input type="checkbox" checked onChange={() => onChange({ ...row, values: values.filter((x) => x !== v) })} />
              {goneLabel(v)}
            </label>
          ))}
        </div>
      );
    }
    return (
      <ListInput
        id={id}
        label={`${label} (séparées par « ; »)`}
        values={values}
        onCommit={(text) => onChange({ ...row, values: text.split(';').map((s) => parseScalar(s.trim(), def)).filter((v) => v !== null && v !== '') })}
      />
    );
  }
  if (options) {
    const value = String(row.value ?? '');
    return (
      <select id={id} aria-label={label} value={value} onChange={(e) => onChange({ ...row, value: e.target.value })}>
        {!options.some((o) => o.key === value) && <option value={value}>{goneLabel(value)}</option>}
        {options.map((o) => (
          <option key={o.key} value={o.key}>
            {o.label}
          </option>
        ))}
      </select>
    );
  }
  if (def && def !== 'title' && def !== 'state' && def.type === 'boolean') {
    return (
      <select id={id} aria-label={label} value={row.value === false ? 'false' : 'true'} onChange={(e) => onChange({ ...row, value: e.target.value === 'true' })}>
        <option value="true">Oui</option>
        <option value="false">Non</option>
      </select>
    );
  }
  const type = def && def !== 'title' && def !== 'state' ? (def.type === 'number' ? 'number' : def.type === 'date' ? 'date' : 'text') : 'text';
  return (
    <input
      id={id}
      aria-label={label}
      type={type}
      step={type === 'number' ? 'any' : undefined}
      value={row.value === null || row.value === undefined ? '' : String(row.value)}
      onChange={(e) => onChange({ ...row, value: parseScalar(e.target.value, def) })}
    />
  );
}

export function ConditionsEditor({
  conditions,
  fields,
  states,
  idBase,
  onChange,
  withState = true,
  withMessage = true,
  emptyText = 'Aucune condition : rien ne l’arrête.',
}: {
  conditions: Condition[] | undefined;
  /** Champs des types qui utilisent le workflow. */
  fields: FieldDef[];
  states: WorkflowStateDef[];
  idBase: (string | number)[];
  onChange: (conditions: Condition[] | undefined) => void;
  /** Faux : le statut n'est pas proposé (fiche du projet, type sans statuts). */
  withState?: boolean;
  /** Faux : pas de message d'explication, la condition ne refuse rien (affichage d'un champ, D-595). */
  withMessage?: boolean;
  /** Phrase affichée sans condition. */
  emptyText?: string;
}) {
  const builder = toBuilder(conditions);
  const stateLabels = Object.fromEntries(states.map((s) => [s.key, s.label]));
  const choices: FieldChoice[] = [
    { key: 'title', label: 'Titre', def: 'title' },
    ...(withState ? [{ key: 'state', label: 'Statut', def: 'state' } as const] : []),
    ...fields.map((f) => ({ key: f.key, label: f.label, def: f })),
  ];

  if (!builder) {
    return (
      <div className="studio-conditions" id={fid(...idBase)} role="group" aria-label="Conditions">
        <p>
          Conditions avancées : <em>{describeConditions(conditions, { fields, stateLabels })}</em>
        </p>
        <Button size="sm" onClick={() => onChange(undefined)}>
          Remplacer par le constructeur simple (efface ces conditions)
        </Button>
      </div>
    );
  }

  const update = (next: ConditionBuilder) => onChange(fromBuilder(next));
  const setRow = (i: number, row: BuilderRow) => update({ ...builder, rows: builder.rows.map((r, j) => (j === i ? row : r)) });
  const firstField = fields[0];

  return (
    <div className="studio-conditions" id={fid(...idBase)} role="group" aria-label="Conditions">
      <div className="studio-subtitle">Conditions</div>
      {builder.rows.length === 0 && emptyText && <p className="muted small">{emptyText}</p>}
      {builder.rows.length > 1 && (
        <div className="studio-label studio-inline">
          <label htmlFor={fid(...idBase, 'combinator')}>
            Combinaison
          </label>
          <select id={fid(...idBase, 'combinator')} value={builder.combinator} onChange={(e) => update({ ...builder, combinator: e.target.value as 'and' | 'or' })}>
            <option value="and">Toutes les conditions (et)</option>
            <option value="or">Au moins une condition (ou)</option>
          </select>
        </div>
      )}
      <ol className="studio-list">
        {builder.rows.map((row, i) => {
          const n = i + 1;
          const choice = choices.find((c) => c.key === row.field);
          const calc = row.calc;
          const ops = calc ? COMPARE_OPS : operatorsFor(choice?.def);
          const rowId = (s: string) => fid(...idBase, i, s);
          const setCalc = (a: Expression, b: Expression) => {
            const { left, right } = calcCondition(a, 'eq', b, fields);
            setRow(i, { ...row, calc: { left, right } });
          };
          const odd = calc ? calcRefusal(calcCondition(calc.left, row.op as CompareOp, calc.right, fields), fields) : null;
          return (
            <li key={i} className="studio-condition">
              {i > 0 && <span className="studio-combinator">{builder.combinator === 'and' ? 'et' : 'ou'}</span>}
              <select
                id={rowId('field')}
                aria-label={`Champ de la condition ${n}`}
                value={calc ? CALC : row.field}
                onChange={(e) => {
                  if (e.target.value === CALC) return setRow(i, calcRow(row, fields));
                  const c = choices.find((x) => x.key === e.target.value);
                  const def = c?.def === 'title' || c?.def === 'state' ? undefined : c?.def;
                  const op = operatorsFor(c?.def)[0] ?? 'filled';
                  setRow(i, { ...defaultRowFor(e.target.value, def, op, states.map((s) => s.key)), ...(row.message ? { message: row.message } : {}) });
                }}
              >
                {!choice && !calc && <option value={row.field}>{row.field} (inconnu)</option>}
                {choices.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
                {(calc || fields.some((f) => f.type === 'number' || f.type === 'date')) && <option value={CALC}>Un calcul…</option>}
              </select>
              {calc && <CalcInput id={rowId('left')} label={`Calcul de la condition ${n}`} value={calc.left} fields={fields} onChange={(left) => setCalc(left, calc.right)} />}
              <select
                id={rowId('op')}
                aria-label={`Opérateur de la condition ${n}`}
                value={row.op}
                onChange={(e) => {
                  const op = e.target.value as BuilderOperator;
                  if (calc) return setRow(i, { ...row, op });
                  const def = choice?.def === 'title' || choice?.def === 'state' ? undefined : choice?.def;
                  setRow(i, { ...defaultRowFor(row.field, def, op, states.map((s) => s.key)), ...(row.message ? { message: row.message } : {}) });
                }}
              >
                {(ops.includes(row.op) ? ops : [row.op, ...ops]).map((op) => (
                  <option key={op} value={op}>
                    {OPERATOR_LABELS[op]}
                  </option>
                ))}
              </select>
              {calc && <CalcInput id={rowId('right')} label={`Valeur ou calcul comparé de la condition ${n}`} value={calc.right} fields={fields} onChange={(right) => setCalc(calc.left, right)} />}
              {!calc && COMPARE_OPS.includes(row.op) && row.field !== 'state' && (
                <select
                  id={rowId('otherField')}
                  aria-label={`Comparer la condition ${n} à`}
                  value={row.otherField ?? ''}
                  onChange={(e) => {
                    if (e.target.value === CALC) return setRow(i, calcRow(row, fields));
                    const { otherField: _o, value: _v, ...rest } = row;
                    setRow(i, e.target.value ? { ...rest, otherField: e.target.value } : { ...rest, value: defaultRowFor(row.field, choice?.def === 'title' || choice?.def === 'state' ? undefined : choice?.def, row.op).value ?? null });
                  }}
                >
                  <option value="">une valeur</option>
                  {choices
                    .filter((c) => c.key !== 'state' && c.key !== row.field)
                    .map((c) => (
                      <option key={c.key} value={c.key}>
                        le champ {c.label}
                      </option>
                    ))}
                  {choice && choice.def !== 'title' && choice.def !== 'state' && (choice.def?.type === 'number' || choice.def?.type === 'date') && <option value={CALC}>un calcul…</option>}
                </select>
              )}
              {!calc && !row.otherField && (
                <ValueInput row={row} choice={choice} states={states} id={rowId('value')} label={`Valeur de la condition ${n}`} onChange={(r) => setRow(i, r)} />
              )}
              {odd && (
                <span role="status" className="formula-error">
                  {odd}
                </span>
              )}
              {withMessage && <input
                id={rowId('message')}
                aria-label={`Message si la condition ${n} n’est pas remplie (facultatif)`}
                placeholder="Message d’explication (facultatif)"
                value={row.message ?? ''}
                maxLength={500}
                onChange={(e) => {
                  const { message: _m, ...rest } = row;
                  setRow(i, e.target.value ? { ...rest, message: e.target.value } : rest);
                }}
              />}
              <Button size="sm" variant="danger" aria-label={`Retirer la condition ${n}`} onClick={() => update({ ...builder, rows: builder.rows.filter((_, j) => j !== i) })}>
                Retirer
              </Button>
            </li>
          );
        })}
      </ol>
      <Button
        size="sm"
        onClick={() =>
          update({
            ...builder,
            rows: [...builder.rows, defaultRowFor(firstField?.key ?? 'title', firstField, 'filled', states.map((s) => s.key))],
          })
        }
      >
        Ajouter une condition
      </Button>
      {builder.rows.length > 0 && <p className="muted small">Résumé : {describeConditions(conditions, { fields, stateLabels })}.</p>}
    </div>
  );
}
