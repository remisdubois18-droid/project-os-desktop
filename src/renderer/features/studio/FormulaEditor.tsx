/**
 * Éditeur guidé d'un champ calculé (UC-11) : l'expression se compose par listes déroulantes (opérations du
 * contrat, champs compatibles, constantes, correspondance d'options, « si… alors… sinon » avec le constructeur de
 * conditions), sans JSON ni code. Description en français, analyse (erreurs et alertes expliquées) et aperçu du
 * résultat sur des valeurs d'exemple, calculé par le moteur du noyau.
 */
import { useState, type ReactNode } from 'react';
import type { FieldValue, FieldValues } from '../../../core/contracts/entities';
import type { Condition, Expression, FieldDef, Scalar } from '../../../core/contracts/method';
import { displayValue } from '../../../core/domain/fields';
import { describeExpression } from '../../../core/studio/condition-builder';
import {
  addOperand,
  analyzeFormula,
  childSlots,
  EXPRESSION_KIND_LABELS,
  EXPRESSION_KINDS,
  fieldValueType,
  formulaInputs,
  getAt,
  isListKind,
  kindOf,
  makeEntered,
  newExpressionOfKind,
  operandFields,
  previewFormula,
  removeOperand,
  setAt,
  type BuildContext,
  type ExpressionPath,
  type ValueType,
} from '../../../core/studio/expression-builder';
import { FieldInput } from '../../components/FieldInput';
import { Badge, Button } from '../../components/ui';
import { ConditionsEditor } from './ConditionsEditor';
import { fid } from './paths';

type ConstantKind = 'number' | 'text' | 'date' | 'boolean' | 'empty';
const CONSTANT_LABELS: Record<ConstantKind, string> = { number: 'Nombre', text: 'Texte', date: 'Date', boolean: 'Oui / non', empty: 'Vide' };

function constantKind(v: Scalar): ConstantKind {
  if (v === null) return 'empty';
  if (typeof v === 'number') return 'number';
  if (typeof v === 'boolean') return 'boolean';
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? 'date' : 'text';
}

function parseNumber(text: string): number | null {
  if (text.trim() === '') return null;
  const n = Number(text.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/** Valeur saisie dans une table de correspondance : nombre si possible, sinon texte ; vide = pas de correspondance. */
function parseTableValue(text: string): Scalar | undefined {
  if (text.trim() === '') return undefined;
  const n = parseNumber(text);
  return n !== null ? n : text;
}

function ConstantInput({ value, id, where, onChange }: { value: Scalar; id: string; where: string; onChange: (v: Scalar) => void }) {
  const kind = constantKind(value);
  return (
    <>
      <select
        aria-label={`Type de constante — ${where}`}
        value={kind}
        onChange={(e) => {
          const k = e.target.value as ConstantKind;
          onChange(k === 'number' ? 0 : k === 'text' ? '' : k === 'boolean' ? true : k === 'date' ? '2026-01-01' : null);
        }}
      >
        {(Object.keys(CONSTANT_LABELS) as ConstantKind[]).map((k) => (
          <option key={k} value={k}>
            {CONSTANT_LABELS[k]}
          </option>
        ))}
      </select>
      {kind === 'number' && (
        <input id={id} aria-label={`Valeur — ${where}`} type="number" step="any" value={String(value)} onChange={(e) => onChange(parseNumber(e.target.value) ?? 0)} />
      )}
      {kind === 'text' && <input id={id} aria-label={`Valeur — ${where}`} value={String(value)} maxLength={500} onChange={(e) => onChange(e.target.value)} />}
      {kind === 'date' && <input id={id} aria-label={`Valeur — ${where}`} type="date" value={String(value)} onChange={(e) => onChange(e.target.value || null)} />}
      {kind === 'boolean' && (
        <select id={id} aria-label={`Valeur — ${where}`} value={value ? 'true' : 'false'} onChange={(e) => onChange(e.target.value === 'true')}>
          <option value="true">Oui</option>
          <option value="false">Non</option>
        </select>
      )}
    </>
  );
}

interface NodeProps {
  root: Expression;
  path: ExpressionPath;
  where: string;
  expected: ValueType;
  ctx: BuildContext;
  idBase: (string | number)[];
  onChange: (root: Expression) => void;
}

/** Nœud de l'expression : choix de l'opération puis de ses opérandes (récursif). */
function ExpressionNode({ root, path, where, expected, ctx, idBase, onChange }: NodeProps) {
  const expr = getAt(root, path)!;
  const kind = kindOf(expr);
  const set = (next: Expression) => onChange(setAt(root, path, next));
  const id = (...s: (string | number)[]) => fid(...idBase, ...path, ...s);
  const fieldsFor = (wanted?: ValueType[]) => operandFields(ctx, wanted);

  let body: ReactNode = null;
  if (kind === 'field') {
    const key = (expr as { field: string }).field;
    const wanted: ValueType[] | undefined = expected === 'any' || expected === 'text' ? undefined : [expected];
    const choices = fieldsFor(wanted);
    body = (
      <select id={id('field')} aria-label={`Champ — ${where}`} value={key} onChange={(e) => set({ field: e.target.value })}>
        {key !== 'title' && !choices.some((f) => f.key === key) && <option value={key}>{ctx.fields.find((f) => f.key === key)?.label ?? key} (incompatible ou inconnu)</option>}
        <option value="title">Titre</option>
        {choices.map((f) => (
          <option key={f.key} value={f.key}>
            {f.label}
          </option>
        ))}
      </select>
    );
  } else if (kind === 'value') {
    body = <ConstantInput value={(expr as { value: Scalar }).value} id={id('value')} where={where} onChange={(v) => set({ value: v })} />;
  } else if (kind === 'lookup') {
    const x = expr as Extract<Expression, { op: 'lookup' }>;
    const enums = fieldsFor().filter((f) => f.type === 'enum');
    const target = ctx.fields.find((f) => f.key === x.field);
    body = (
      <div className="studio-formula-lookup">
        <select
          id={id('lookupField')}
          aria-label={`Champ à options — ${where}`}
          value={x.field}
          onChange={(e) => set({ op: 'lookup', field: e.target.value, table: {}, ...(x.default !== undefined ? { default: x.default } : {}) })}
        >
          {!enums.some((f) => f.key === x.field) && <option value={x.field}>{x.field ? `${x.field} (incompatible ou inconnu)` : '— choisir —'}</option>}
          {enums.map((f) => (
            <option key={f.key} value={f.key}>
              {f.label}
            </option>
          ))}
        </select>
        {target?.options && (
          <table className="studio-table studio-formula-table">
            <caption className="small">Table de correspondance (vide : pas de correspondance)</caption>
            <thead>
              <tr>
                <th scope="col">Option de « {target.label} »</th>
                <th scope="col">Valeur</th>
              </tr>
            </thead>
            <tbody>
              {target.options.map((o) => (
                <tr key={o.key}>
                  <th scope="row">{o.label}</th>
                  <td>
                    <input
                      aria-label={`Valeur pour « ${o.label} » — ${where}`}
                      value={x.table[o.key] === undefined || x.table[o.key] === null ? '' : String(x.table[o.key])}
                      onChange={(e) => {
                        const table = { ...x.table };
                        const v = parseTableValue(e.target.value);
                        if (v === undefined) delete table[o.key];
                        else table[o.key] = v;
                        set({ ...x, table });
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <label className="studio-label studio-inline">
          <span>Valeur par défaut (option sans correspondance)</span>
          <input
            aria-label={`Valeur par défaut — ${where}`}
            value={x.default === undefined || x.default === null ? '' : String(x.default)}
            onChange={(e) => {
              const v = parseTableValue(e.target.value);
              const { default: _d, ...rest } = x;
              set(v === undefined ? rest : { ...rest, default: v });
            }}
          />
        </label>
      </div>
    );
  }

  const slots = childSlots(expr);
  const childExpected = (slot: ExpressionPath): ValueType => {
    if (kind === 'days_between' || (kind === 'add_days' && slot[0] === 'date')) return 'date';
    if (kind === 'add_days' || kind === 'round' || ['add', 'sub', 'mul', 'div', 'min', 'max'].includes(kind)) return 'number';
    if (kind === 'concat') return 'any';
    return expected;
  };

  return (
    <div className="studio-formula-node" role="group" aria-label={where} id={id()}>
      <div className="studio-row studio-formula-head">
        <select
          id={id('kind')}
          aria-label={`Opération — ${where}`}
          value={kind}
          onChange={(e) => set(newExpressionOfKind(e.target.value as typeof kind, ctx, expected, expr))}
        >
          {EXPRESSION_KINDS.map((k) => (
            <option key={k} value={k}>
              {EXPRESSION_KIND_LABELS[k]}
            </option>
          ))}
        </select>
        {body}
        {kind === 'round' && (
          <input
            aria-label={`Décimales — ${where}`}
            type="number"
            min={0}
            max={6}
            step={1}
            value={(expr as { digits?: number }).digits ?? 0}
            onChange={(e) => {
              const n = Math.max(0, Math.min(6, Math.trunc(parseNumber(e.target.value) ?? 0)));
              const { digits: _d, ...rest } = expr as Extract<Expression, { op: 'round' }>;
              set(n === 0 ? rest : { ...rest, digits: n });
            }}
          />
        )}
      </div>
      {kind === 'if' && (
        <ConditionsEditor
          conditions={[(expr as { condition: Condition }).condition]}
          fields={fieldsFor()}
          states={[]}
          idBase={[...idBase, ...path, 'condition']}
          onChange={(next) => {
            const list = next ?? [];
            const condition: Condition = list.length === 0 ? { op: 'filled', field: 'title' } : list.length === 1 ? list[0]! : { op: 'all', conditions: list };
            set({ ...(expr as Extract<Expression, { op: 'if' }>), condition });
          }}
        />
      )}
      {slots.length > 0 && (
        <ol className="studio-formula-children">
          {slots.map((slot) => (
            <li key={slot.path.join('.')}>
              <div className="studio-row">
                <span className="studio-formula-slot">{slot.label}</span>
                {isListKind(kind) && (expr as { args: Expression[] }).args.length > 1 && (
                  <Button size="sm" variant="ghost" aria-label={`Retirer ${slot.label.toLowerCase()} — ${where}`} onClick={() => set(removeOperand(expr, slot.path[1] as number))}>
                    Retirer
                  </Button>
                )}
              </div>
              <ExpressionNode
                root={root}
                path={[...path, ...slot.path]}
                where={`${where} › ${slot.label}`}
                expected={childExpected(slot.path)}
                ctx={ctx}
                idBase={idBase}
                onChange={onChange}
              />
            </li>
          ))}
        </ol>
      )}
      {isListKind(kind) && (
        <Button size="sm" onClick={() => set(addOperand(expr, ctx))}>
          Ajouter un opérande{where === 'Formule' ? '' : ` (${where})`}
        </Button>
      )}
    </div>
  );
}

/** Aperçu sur des valeurs d'exemple saisies (rien n'est enregistré). */
function FormulaPreview({ field, fields }: { field: FieldDef; fields: FieldDef[] }) {
  const [sample, setSample] = useState<FieldValues>({});
  const [title, setTitle] = useState('');
  const inputs = formulaInputs(fields, field.key);
  const result = previewFormula(fields, field.key, sample, title);
  const shown = result.value === null ? '' : displayValue(field, result.value);
  return (
    <section className="studio-sandbox studio-formula-preview" aria-label={`Aperçu du calcul de ${field.label}`}>
      <div className="studio-subtitle">Aperçu sur des valeurs d’exemple</div>
      {inputs.length === 0 && <p className="muted small">La formule n’utilise aucun champ : son résultat est constant.</p>}
      <div className="studio-grid">
        {inputs.map((k) => {
          if (k === 'title') {
            return (
              <div key={k} className="studio-label">
                <label htmlFor={`studio-formula-sample-${field.key}-title`}>Titre (exemple)</label>
                <input id={`studio-formula-sample-${field.key}-title`} value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
            );
          }
          const def = fields.find((f) => f.key === k);
          if (!def) return null;
          const sid = `studio-formula-sample-${field.key}-${k}`;
          return (
            <div key={k} className="studio-label">
              <label htmlFor={sid}>{def.label} (exemple)</label>
              <FieldInput
                def={{ ...def, required: false }}
                id={sid}
                value={sample[k]}
                onChange={(v: FieldValue) => {
                  const next = { ...sample };
                  if (v === null || v === '') delete next[k];
                  else next[k] = v;
                  setSample(next);
                }}
              />
            </div>
          );
        })}
      </div>
      <p className="studio-formula-result" role="status" aria-live="polite">
        Résultat : <strong>{shown || 'vide'}</strong>
        {result.note && <span className="muted"> — {result.note}</span>}
      </p>
    </section>
  );
}

export function FormulaEditor({
  field,
  fields,
  idBase,
  onChange,
}: {
  field: FieldDef;
  /** Champs du type (le champ édité compris, dans son état courant). */
  fields: FieldDef[];
  /** Chemin du champ dans la définition (ex. ['objectTypes', 0, 'fields', 3]). */
  idBase: (string | number)[];
  onChange: (field: FieldDef) => void;
}) {
  const formula = field.formula!;
  const ctx: BuildContext = { fields, selfKey: field.key };
  const issues = analyzeFormula(field, fields);
  const expected = fieldValueType(field.type);
  const whereOf = (path: ExpressionPath): string => {
    let label = 'Formule';
    for (let n = 0; n < path.length; ) {
      const parent = getAt(formula, path.slice(0, n))!;
      const slot = childSlots(parent).find((s) => s.path.every((step, i) => path[n + i] === step));
      if (!slot) break;
      label += ` › ${slot.label}`;
      n += slot.path.length;
    }
    return label;
  };
  return (
    <div className="studio-formula" id={fid(...idBase, 'formula')} role="group" aria-label={`Formule du champ ${field.label}`}>
      <div className="studio-subtitle">Champ calculé : valeur recalculée à chaque enregistrement, non saisissable</div>
      <p className="studio-formula-summary small">
        Calcul : <em>{describeExpression(formula, { fields })}</em>
      </p>
      <ExpressionNode root={formula} path={[]} where="Formule" expected={expected} ctx={ctx} idBase={[...idBase, 'formula']} onChange={(next) => onChange({ ...field, formula: next })} />
      {issues.length > 0 ? (
        <ul className="studio-findings studio-formula-issues" aria-label={`Contrôle de la formule ${field.label}`}>
          {issues.map((i, n) => (
            <li key={n} className={`studio-finding studio-finding-${i.severity === 'error' ? 'warning' : 'info'}`}>
              <Badge tone={i.severity === 'error' ? 'danger' : 'warning'}>{i.severity === 'error' ? 'Erreur' : 'Alerte'}</Badge> {i.message}
              {i.path.length > 0 && <span className="muted small"> ({whereOf(i.path)})</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="studio-ok small">Formule cohérente avec le type du champ.</p>
      )}
      <FormulaPreview field={field} fields={fields} />
      <Button size="sm" variant="danger" onClick={() => onChange(makeEntered(field))}>
        Rendre ce champ saisissable (retirer la formule)
      </Button>
    </div>
  );
}
