/**
 * Éditeur guidé des formules de champs calculés (UC-11) : arbre d'opérations choisies dans une liste
 * (aucune saisie de code), diagnostics immédiats situés sur chaque élément, aperçu du résultat sur des
 * valeurs d'exemple calculé par le moteur du noyau. Entièrement utilisable au clavier.
 */
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { FieldValue, FieldValues } from '../../../core/contracts/entities';
import type { Condition, Expression, FieldDef, Scalar } from '../../../core/contracts/method';
import {
  CALC_SLOTS,
  EXPRESSION_GROUPS,
  EXPRESSION_KIND_HELP,
  EXPRESSION_KIND_LABELS,
  VALUE_KIND_LABELS,
  checkExpression,
  defaultOperand,
  expectedKind,
  expressionKind,
  previewFormula,
  resultKind,
  skeleton,
  type ExpressionContext,
  type ExpressionIssue,
  type ExpressionKind,
  type ValueKind,
} from '../../../core/studio/expression-editing';
import { FieldInput } from '../../components/FieldInput';
import { Button } from '../../components/ui';
import { ConditionsEditor } from './ConditionsEditor';
import { Fold } from './Fold';
import { FormulaTextEditor } from './FormulaTextEditor';
import { formulaText } from '../../../core/studio/formula-text';
import { FIELD_TYPE_LABELS } from './labels';
import { plural } from '../../components/text';

/** Saisie numérique tolérante (virgule, saisie en cours) : la valeur n'est transmise que si elle est lisible. */
function NumberText({ id, label, value, onChange }: { id: string; label: string; value: number | null; onChange: (n: number) => void }) {
  const [text, setText] = useState(value === null ? '' : String(value));
  useEffect(() => {
    const n = Number(text.replace(',', '.'));
    if (value !== null && n !== value) setText(String(value));
  }, [value]);
  return (
    <input
      id={id}
      aria-label={label}
      inputMode="decimal"
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const n = Number(e.target.value.replace(',', '.'));
        if (e.target.value.trim() !== '' && Number.isFinite(n)) onChange(n);
      }}
    />
  );
}

function ConstantInput({ id, label, value, kind, onChange }: { id: string; label: string; value: Scalar; kind: ValueKind; onChange: (v: Scalar) => void }) {
  const effective: ValueKind = kind === 'any' ? (typeof value === 'number' ? 'number' : typeof value === 'boolean' ? 'boolean' : 'text') : kind;
  if (effective === 'number') return <NumberText id={id} label={label} value={typeof value === 'number' ? value : null} onChange={onChange} />;
  if (effective === 'boolean') {
    return (
      <select id={id} aria-label={label} value={value === false ? 'false' : 'true'} onChange={(e) => onChange(e.target.value === 'true')}>
        <option value="true">Oui</option>
        <option value="false">Non</option>
      </select>
    );
  }
  if (effective === 'date') return <input id={id} aria-label={label} type="date" value={typeof value === 'string' ? value : ''} onChange={(e) => onChange(e.target.value)} />;
  return <input id={id} aria-label={label} value={value === null ? '' : String(value)} maxLength={500} onChange={(e) => onChange(e.target.value)} />;
}

interface NodeProps {
  expr: Expression;
  onChange: (e: Expression) => void;
  ctx: ExpressionContext;
  /** Nom lisible de l'emplacement (« Formule », « Formule › valeur 2 »), utilisé dans les libellés. */
  name: string;
  /** Chemin relatif dans la formule (même notation que les diagnostics). */
  path: string;
  expected: ValueKind;
  issues: ExpressionIssue[];
  idBase: string;
}

function childPath(path: string, slot: string): string {
  return path ? `${path}.${slot}` : slot;
}

function ExpressionNode({ expr, onChange, ctx, name, path, expected, issues, idBase }: NodeProps) {
  const kind = expressionKind(expr);
  const id = (s: string) => `${idBase}-${(path || 'racine').replace(/[^a-zA-Z0-9]+/g, '-')}-${s}`;
  const here = issues.filter((i) => (i.path ?? '') === path);
  const choices = ctx.fields.filter((f) => f.key !== ctx.self.key);

  const child = (e: Expression, slot: string, childName: string, childExpected: ValueKind, set: (e: Expression) => void) => (
    <ExpressionNode
      expr={e}
      onChange={set}
      ctx={ctx}
      name={`${name} › ${childName}`}
      path={childPath(path, slot)}
      expected={childExpected}
      issues={issues}
      idBase={idBase}
    />
  );

  let body: ReactNode = null;
  if ('value' in expr) {
    body = <ConstantInput id={id('value')} label={`Valeur — ${name}`} value={expr.value} kind={expected} onChange={(value) => onChange({ value })} />;
  } else if (!('op' in expr)) {
    body = (
      <select id={id('field')} aria-label={`Champ — ${name}`} value={expr.field} onChange={(e) => onChange({ field: e.target.value })}>
        {expr.field !== 'title' && !choices.some((f) => f.key === expr.field) && <option value={expr.field}>{expr.field} (inconnu)</option>}
        <option value="title">Titre — texte</option>
        {choices.map((f) => (
          <option key={f.key} value={f.key}>
            {f.label} — {FIELD_TYPE_LABELS[f.type].toLowerCase()}
            {f.formula ? ' (calculé)' : ''}
          </option>
        ))}
      </select>
    );
  } else {
    switch (expr.op) {
      case 'add':
      case 'sub':
      case 'mul':
      case 'div':
      case 'min':
      case 'max':
      case 'count_filled':
      case 'concat':
      case 'coalesce': {
        const dates = (expr.op === 'min' || expr.op === 'max') && resultKind(expr, ctx.fields) === 'date';
        const argKind: ValueKind = expr.op === 'concat' || expr.op === 'count_filled' ? 'any' : expr.op === 'coalesce' ? expected : dates ? 'date' : 'number';
        body = (
          <>
            <ol className="studio-expr-args">
              {expr.args.map((a, i) => (
                <li key={i}>
                  {child(a, `args[${i}]`, `valeur ${i + 1}`, argKind, (next) => onChange({ ...expr, args: expr.args.map((x, j) => (j === i ? next : x)) }))}
                  {expr.args.length > 1 && (
                    <Button size="sm" variant="danger" aria-label={`Retirer la valeur ${i + 1} — ${name}`} onClick={() => onChange({ ...expr, args: expr.args.filter((_, j) => j !== i) })}>
                      Retirer la valeur {i + 1}
                    </Button>
                  )}
                </li>
              ))}
            </ol>
            <Button size="sm" aria-label={`Ajouter une valeur — ${name}`} onClick={() => onChange({ ...expr, args: [...expr.args, defaultOperand(argKind, ctx, expr.args.length)] })}>
              Ajouter une valeur
            </Button>
          </>
        );
        break;
      }
      case 'abs':
      case 'floor':
      case 'round_up':
      case 'pow':
      case 'year':
      case 'month':
      case 'left':
      case 'if_error':
      case 'workdays': {
        const slots = CALC_SLOTS[expr.op];
        const same = expr.op === 'if_error';
        const holidays = expr.op === 'workdays' && (expr.args[2] === undefined || 'value' in expr.args[2]) ? expr.args.slice(0, 2) : null;
        body = (
          <>
            {(holidays ?? expr.args).map((a, i) => {
              const slot = slots[i]!;
              const set = (next: Expression) => onChange({ ...expr, args: expr.args.map((x, j) => (j === i ? next : x)) });
              return <Fragment key={i}>{child(a, `args[${i}]`, slot.name, same ? expected : slot.kind, set)}</Fragment>;
            })}
            {holidays && (
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={expr.args[2] !== undefined && 'value' in expr.args[2] && expr.args[2].value === true}
                  onChange={(e) => onChange({ ...expr, args: e.target.checked ? [...holidays, { value: true }] : holidays })}
                />
                Compter aussi les jours fériés
              </label>
            )}
          </>
        );
        break;
      }
      case 'round':
        body = (
          <>
            {child(expr.arg, 'arg', 'valeur à arrondir', 'number', (arg) => onChange({ ...expr, arg }))}
            <label className="studio-inline-label" htmlFor={id('digits')}>
              Décimales
            </label>
            <select id={id('digits')} value={expr.digits ?? 0} onChange={(e) => onChange({ ...expr, digits: Number(e.target.value) })}>
              {[0, 1, 2, 3, 4, 5, 6].map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </>
        );
        break;
      case 'days_between':
        body = (
          <>
            {child(expr.from, 'from', 'date de départ', 'date', (from) => onChange({ ...expr, from }))}
            {child(expr.to, 'to', 'date d’arrivée', 'date', (to) => onChange({ ...expr, to }))}
          </>
        );
        break;
      case 'add_days':
        body = (
          <>
            {child(expr.date, 'date', 'date', 'date', (date) => onChange({ ...expr, date }))}
            {child(expr.days, 'days', 'nombre de jours', 'number', (days) => onChange({ ...expr, days }))}
          </>
        );
        break;
      case 'if': {
        const conds = expr.condition.op === 'all' && !expr.condition.message ? expr.condition.conditions : [expr.condition];
        body = (
          <>
            <ConditionsEditor
              conditions={conds}
              fields={choices}
              states={[]}
              idBase={[id('condition')]}
              onChange={(next) => {
                const list = next ?? [];
                const condition: Condition = list.length === 1 ? list[0]! : { op: 'all', conditions: list };
                onChange({ ...expr, condition });
              }}
            />
            {child(expr.then, 'then', 'valeur si la condition est remplie', expected, (then) => onChange({ ...expr, then }))}
            {child(expr.else, 'else', 'valeur sinon', expected, (otherwise) => onChange({ ...expr, else: otherwise }))}
          </>
        );
        break;
      }
      case 'lookup': {
        const enums = choices.filter((f) => f.type === 'enum');
        const target = ctx.fields.find((f) => f.key === expr.field);
        const valueKind: ValueKind = expected === 'number' ? 'number' : 'text';
        body = (
          <>
            <label className="studio-inline-label" htmlFor={id('lookup-field')}>
              Champ liste
            </label>
            <select
              id={id('lookup-field')}
              value={expr.field}
              onChange={(e) => {
                const f = ctx.fields.find((x) => x.key === e.target.value);
                const table: Record<string, Scalar> = {};
                for (const o of f?.options ?? []) table[o.key] = valueKind === 'number' ? 0 : o.label;
                onChange({ op: 'lookup', field: e.target.value, table });
              }}
            >
              <option value="">— choisir —</option>
              {enums.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
            </select>
            {target?.options && (
              <table className="table studio-table studio-lookup">
                <caption className="sr-only">Correspondances de {target.label}</caption>
                <thead>
                  <tr>
                    <th scope="col">Option</th>
                    <th scope="col">Valeur</th>
                  </tr>
                </thead>
                <tbody>
                  {target.options.map((o) => (
                    <tr key={o.key}>
                      <td>{o.label}</td>
                      <td>
                        <ConstantInput
                          id={id(`lookup-${o.key}`)}
                          label={`Valeur pour « ${o.label} » — ${name}`}
                          value={expr.table[o.key] ?? null}
                          kind={valueKind}
                          onChange={(v) => onChange({ ...expr, table: { ...expr.table, [o.key]: v } })}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <label className="checkbox">
              <input
                type="checkbox"
                checked={expr.default !== undefined}
                onChange={(e) => {
                  const { default: _d, ...rest } = expr;
                  onChange(e.target.checked ? { ...rest, default: valueKind === 'number' ? 0 : '' } : rest);
                }}
              />
              Valeur par défaut pour les autres cas
            </label>
            {expr.default !== undefined && (
              <ConstantInput id={id('lookup-default')} label={`Valeur par défaut — ${name}`} value={expr.default} kind={valueKind} onChange={(v) => onChange({ ...expr, default: v })} />
            )}
          </>
        );
        break;
      }
    }
  }

  return (
    <fieldset className={`studio-expr ${here.some((i) => i.severity === 'error') ? 'has-error' : ''}`} id={id('node')}>
      <legend>
        {name}
        {expected !== 'any' && <span className="muted small"> — attend {VALUE_KIND_LABELS[expected]}</span>}
      </legend>
      <div className="studio-row">
        <label className="studio-inline-label" htmlFor={id('kind')}>
          Opération
        </label>
        <select
          id={id('kind')}
          aria-label={`Opération — ${name}`}
          value={kind}
          onChange={(e) => onChange(skeleton(e.target.value as ExpressionKind, ctx, expr))}
          aria-describedby={id('help')}
        >
          {EXPRESSION_GROUPS.map((g) => (
            <optgroup key={g.label} label={g.label}>
              {g.kinds.map((k) => (
                <option key={k} value={k}>
                  {EXPRESSION_KIND_LABELS[k]}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
      <p className="muted small" id={id('help')}>
        {EXPRESSION_KIND_HELP[kind]}
      </p>
      <div className="studio-expr-body">{body}</div>
      {here.length > 0 && (
        <ul className="studio-expr-issues">
          {here.map((i, n) => (
            <li key={n} className={`studio-expr-${i.severity}`}>
              {i.severity === 'error' ? 'Erreur' : 'Attention'} : {i.message}
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}

/** Aperçu du résultat sur des valeurs d'exemple saisies à l'écran. */
function FormulaPreviewPanel({ formula, ctx, idBase }: { formula: Expression; ctx: ExpressionContext; idBase: string }) {
  const [sample, setSample] = useState<FieldValues>({});
  const [title, setTitle] = useState('Élément d’exemple');
  const preview = useMemo(() => previewFormula(formula, ctx, sample, title), [formula, ctx, sample, title]);
  const usesTitle = JSON.stringify(formula).includes('"field":"title"');
  return (
    <section className="studio-expr-preview" aria-label={`Aperçu de la formule de ${ctx.self.label}`}>
      <div className="studio-subtitle">Aperçu sur des valeurs d’exemple</div>
      {preview.inputs.length === 0 && !usesTitle && <p className="muted small">La formule n’utilise aucun champ : son résultat est constant.</p>}
      <div className="studio-grid">
        {usesTitle && (
          <div className="studio-label">
            <label htmlFor={`${idBase}-sample-title`}>Titre (exemple)</label>
            <input id={`${idBase}-sample-title`} value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
        )}
        {preview.inputs.map((f) => (
          <div key={f.key} className="studio-label">
            <label htmlFor={`${idBase}-sample-${f.key}`}>{f.label} (exemple)</label>
            <FieldInput
              def={f}
              id={`${idBase}-sample-${f.key}`}
              value={sample[f.key]}
              onChange={(v: FieldValue) => {
                const next = { ...sample };
                if (v === null || v === '') delete next[f.key];
                else next[f.key] = v;
                setSample(next);
              }}
            />
          </div>
        ))}
      </div>
      <p className="studio-expr-result" role="status" aria-live="polite">
        Résultat : <strong>{preview.display || '(vide)'}</strong>
        {preview.explanation && <span className="muted small"> — {preview.explanation}</span>}
      </p>
    </section>
  );
}

/** Formule d'un champ calculé : éditeur, diagnostics et aperçu. */
export function FormulaEditor({ field, fields, onChange, idBase }: { field: FieldDef; fields: FieldDef[]; onChange: (formula: Expression) => void; idBase: string }) {
  const ctx = useMemo<ExpressionContext>(() => ({ self: field, fields }), [field, fields]);
  const formula = field.formula!;
  const issues = useMemo(() => checkExpression(formula, ctx), [formula, ctx]);
  const errors = issues.filter((i) => i.severity === 'error');
  // Ce que le texte ne sait pas écrire se règle avec les listes : elles sont alors ouvertes d'office.
  const [lists, setLists] = useState(() => formulaText(formula, ctx) === null);
  return (
    <div className="studio-formula" id={idBase}>
      <p className="muted small">
        Le champ se recalcule à chaque enregistrement de l’élément ; il ne se saisit pas.
      </p>
      <FormulaTextEditor formula={formula} ctx={ctx} onChange={onChange} idBase={idBase} />
      <Fold title="Construire avec des listes" open={lists} onToggle={setLists}>
        <ExpressionNode expr={formula} onChange={onChange} ctx={ctx} name="Formule" path="" expected={expectedKind(field)} issues={issues} idBase={idBase} />
      </Fold>
      {!lists && issues.length > 0 && (
        <ul className="studio-expr-issues">
          {issues.map((i, n) => (
            <li key={n} className={`studio-expr-${i.severity}`}>
              {i.severity === 'error' ? 'Erreur' : 'Attention'} : {i.message}
            </li>
          ))}
        </ul>
      )}
      <div className={`studio-expr-summary ${errors.length ? 'has-error' : ''}`} role="status" aria-live="polite" aria-label={`Contrôle de la formule de ${field.label}`}>
        {errors.length === 0
          ? issues.length === 0
            ? 'Formule cohérente.'
            : `Formule utilisable, ${plural(issues.length, 'point d’attention', 'points d’attention')}.`
          : `${plural(errors.length, 'erreur', 'erreurs')} : le résultat serait vide ou incohérent.`}
      </div>
      <FormulaPreviewPanel formula={formula} ctx={ctx} idBase={idBase} />
    </div>
  );
}
