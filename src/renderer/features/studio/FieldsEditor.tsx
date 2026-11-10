/**
 * Édition d'une liste de champs (champs projet ou champs d'un type d'objet, UC-07) :
 * libellé, type, obligatoire, description, options ordonnées, bornes, type référencé,
 * valeur par défaut. Réordonnancement par boutons (utilisable au clavier).
 */
import { useState, type FormEvent } from 'react';
import type { FieldValue } from '../../../core/contracts/entities';
import { FIELD_TYPES, type FieldDef, type FieldType, type ObjectTypeDef } from '../../../core/contracts/method';
import { COMPUTABLE_TYPES } from '../../../core/domain/expressions';
import { initialFormula } from '../../../core/studio/expression-editing';
import { changeFieldType, move, newField, uniqueKey } from '../../../core/studio/editing';
import { FieldInput } from '../../components/FieldInput';
import { Button } from '../../components/ui';
import { CriticalityEditor } from './CriticalityEditor';
import { FormulaEditor } from './ExpressionEditor';
import { FIELD_TYPE_LABELS } from './labels';
import { fid } from './paths';
import { MOTS } from './mots-methodes';

function numberOrUndefined(text: string): number | undefined {
  if (text.trim() === '') return undefined;
  const n = Number(text.replace(',', '.'));
  return Number.isFinite(n) ? n : undefined;
}

function OptionsEditor({ field, onChange, idBase }: { field: FieldDef; onChange: (f: FieldDef) => void; idBase: (string | number)[] }) {
  const [label, setLabel] = useState('');
  const options = field.options ?? [];
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    onChange({ ...field, options: [...options, { key: uniqueKey(label, options.map((o) => o.key)), label: label.trim() }] });
    setLabel('');
  };
  return (
    <div className="studio-options" id={fid(...idBase, 'options')} role="group" aria-label={`Options du champ ${field.label}`}>
      <div className="studio-subtitle">Options (dans l’ordre d’affichage)</div>
      <ol className="studio-list">
        {options.map((o, i) => (
          <li key={o.key} className="studio-row">
            <input
              aria-label={`Libellé de l’option ${i + 1}`}
              value={o.label}
              maxLength={120}
              onChange={(e) => onChange({ ...field, options: options.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })}
            />
            <code className="studio-key" title={MOTS.shortName}>{o.key}</code>
            <Button size="sm" variant="ghost" aria-label={`Monter l’option ${o.label}`} disabled={i === 0} onClick={() => onChange({ ...field, options: move(options, i, -1) })}>
              ↑
            </Button>
            <Button size="sm" variant="ghost" aria-label={`Descendre l’option ${o.label}`} disabled={i === options.length - 1} onClick={() => onChange({ ...field, options: move(options, i, 1) })}>
              ↓
            </Button>
            <Button size="sm" variant="danger" aria-label={`Retirer l’option ${o.label}`} onClick={() => onChange({ ...field, options: options.filter((_, j) => j !== i) })}>
              Retirer
            </Button>
          </li>
        ))}
      </ol>
      <form className="studio-row" onSubmit={add}>
        <input aria-label={`Nouvelle option du champ ${field.label}`} placeholder="Nouvelle option" value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} />
        <Button size="sm" type="submit" disabled={!label.trim()}>
          Ajouter l’option
        </Button>
      </form>
    </div>
  );
}

function FieldCard({
  field,
  index,
  count,
  idBase,
  types,
  siblings,
  criticality,
  onChange,
  onMove,
  onRemove,
}: {
  /** SM-15 : seulement pour les champs du projet ; la case n'est offerte que sur une liste à choix unique. */
  criticality?: { active: boolean; onChange: (on: boolean) => void } | undefined;
  siblings: FieldDef[];
  field: FieldDef;
  index: number;
  count: number;
  idBase: (string | number)[];
  types: ObjectTypeDef[];
  onChange: (f: FieldDef) => void;
  onMove: (delta: number) => void;
  onRemove: () => void;
}) {
  const base = [...idBase, index];
  const id = (...s: (string | number)[]) => fid(...base, ...s);
  const set = <K extends keyof FieldDef>(key: K, value: FieldDef[K] | undefined) => {
    const next = { ...field };
    if (value === undefined || value === '') delete next[key];
    else next[key] = value;
    onChange(next);
  };
  return (
    <fieldset className="studio-card" id={fid(...base)}>
      <legend>Champ {field.label || '(sans libellé)'}</legend>
      <div className="studio-card-actions">
        <code className="studio-key" title={MOTS.shortNameStable}>{field.key}</code>
        <Button size="sm" variant="ghost" aria-label={`Monter le champ ${field.label}`} disabled={index === 0} onClick={() => onMove(-1)}>
          ↑
        </Button>
        <Button size="sm" variant="ghost" aria-label={`Descendre le champ ${field.label}`} disabled={index === count - 1} onClick={() => onMove(1)}>
          ↓
        </Button>
        <Button size="sm" variant="danger" aria-label={`Retirer le champ ${field.label}`} onClick={onRemove}>
          Retirer
        </Button>
      </div>
      <div className="studio-grid">
        <div className="studio-label">
          <label htmlFor={id('label')}>
            Libellé
          </label>
          <input id={id('label')} value={field.label} maxLength={120} onChange={(e) => onChange({ ...field, label: e.target.value })} />
        </div>
        <div className="studio-label">
          <label htmlFor={id('type')}>
            Type de champ
          </label>
          <select id={id('type')} value={field.type} onChange={(e) => onChange(changeFieldType(field, e.target.value as FieldType))}>
            {FIELD_TYPES.map((t) => (
              <option key={t} value={t}>
                {FIELD_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </div>
        {!field.formula && (
          <label className="checkbox studio-check">
            <input type="checkbox" id={id('required')} checked={field.required === true} onChange={(e) => set('required', e.target.checked || undefined)} />
            Obligatoire
          </label>
        )}
        {field.type === 'number' && !field.formula && (
          <>
            <div className="studio-label">
              <label htmlFor={id('min')}>
                Minimum
              </label>
              <input id={id('min')} type="number" step="any" value={field.min ?? ''} onChange={(e) => set('min', numberOrUndefined(e.target.value))} />
            </div>
            <div className="studio-label">
              <label htmlFor={id('max')}>
                Maximum
              </label>
              <input id={id('max')} type="number" step="any" value={field.max ?? ''} onChange={(e) => set('max', numberOrUndefined(e.target.value))} />
            </div>
          </>
        )}
        {field.type === 'reference' && (
          <div className="studio-label">
            <label htmlFor={id('refType')}>
              Type d’élément référencé
            </label>
            <select id={id('refType')} value={field.refType ?? ''} onChange={(e) => set('refType', e.target.value || undefined)}>
              <option value="">— choisir —</option>
              {types.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
        )}
        {field.type !== 'reference' && field.type !== 'multienum' && !field.formula && (
          <div className="studio-label">
            <label htmlFor={id('defaultValue')}>Valeur par défaut</label>
            <FieldInput
              def={{ ...field, key: `${field.key}_defaut`, required: false }}
              id={id('defaultValue')}
              value={field.defaultValue as FieldValue | undefined}
              onChange={(v) => set('defaultValue', v === null || v === '' || v === false ? undefined : v)}
            />
          </div>
        )}
      </div>
      {COMPUTABLE_TYPES.includes(field.type) && (
        <label className="checkbox">
          <input
            type="checkbox"
            id={id('computed')}
            checked={!!field.formula}
            onChange={(e) => {
              // Un champ calculé n'est ni saisi ni borné : obligatoire, défaut et bornes sont retirés.
              const { formula: _f, required: _r, defaultValue: _d, min: _min, max: _max, ...rest } = field;
              if (e.target.checked) onChange({ ...rest, formula: initialFormula({ self: field, fields: siblings }) });
              else onChange({ ...rest, ...(field.min !== undefined ? { min: field.min } : {}), ...(field.max !== undefined ? { max: field.max } : {}) });
            }}
          />
          Champ calculé (formule)
        </label>
      )}
      {field.formula && <FormulaEditor field={field} fields={siblings} idBase={id('formula')} onChange={(formula) => onChange({ ...field, formula })} />}
      <div className="studio-label">
        <label htmlFor={id('description')}>
          Aide à la saisie (facultatif)
        </label>
        <input id={id('description')} value={field.description ?? ''} maxLength={2000} onChange={(e) => set('description', e.target.value || undefined)} />
      </div>
      {(field.type === 'enum' || field.type === 'multienum') && <OptionsEditor field={field} onChange={onChange} idBase={base} />}
      {criticality && field.type === 'enum' && (
        <label className="checkbox">
          <input type="checkbox" id={id('criticality')} checked={criticality.active} onChange={(e) => criticality.onChange(e.target.checked)} />
          Criticité du projet
        </label>
      )}
      {criticality?.active && field.type === 'enum' && <CriticalityEditor field={field} onStop={() => criticality.onChange(false)} />}
    </fieldset>
  );
}

export function FieldsEditor({
  criticality,
  fields,
  idBase,
  types,
  onChange,
  onRemove,
  scopeLabel,
}: {
  /** SM-15 : criticité du projet, pour les champs du projet seulement (absente : aucune case, aucun bloc). `fieldKey` : la question désignée. */
  criticality?: { fieldKey: string | null; onChange: (fieldKey: string | null) => void };
  fields: FieldDef[];
  /** Chemin de la liste dans la définition (ex. ['objectTypes', 0, 'fields']). */
  idBase: (string | number)[];
  types: ObjectTypeDef[];
  onChange: (fields: FieldDef[]) => void;
  /** Retrait d'un champ (par défaut : simple filtrage). */
  onRemove?: (key: string) => void;
  scopeLabel: string;
}) {
  const [label, setLabel] = useState('');
  const [type, setType] = useState<FieldType>('text');
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    onChange([...fields, newField(fields, label, type)]);
    setLabel('');
    setType('text');
  };
  return (
    <div className="studio-fields" id={fid(...idBase)}>
      {fields.length === 0 && <p className="muted">Aucun champ pour l’instant.</p>}
      {fields.map((f, i) => (
        <FieldCard
          key={f.key}
          field={f}
          index={i}
          count={fields.length}
          idBase={idBase}
          types={types}
          siblings={fields}
          criticality={criticality ? { active: criticality.fieldKey === f.key, onChange: (on) => criticality.onChange(on ? f.key : null) } : undefined}
          onChange={(next) => onChange(fields.map((x, j) => (j === i ? next : x)))}
          onMove={(delta) => onChange(move(fields, i, delta))}
          onRemove={() => (onRemove ? onRemove(f.key) : onChange(fields.filter((_, j) => j !== i)))}
        />
      ))}
      <form className="studio-add" onSubmit={add} aria-label={`Ajouter un champ — ${scopeLabel}`}>
        <div className="studio-label">
          <label htmlFor={fid(...idBase, 'new-label')}>
            Libellé du nouveau champ
          </label>
          <input id={fid(...idBase, 'new-label')} value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} />
        </div>
        <div className="studio-label">
          <label htmlFor={fid(...idBase, 'new-type')}>
            Type du nouveau champ
          </label>
          <select id={fid(...idBase, 'new-type')} value={type} onChange={(e) => setType(e.target.value as FieldType)}>
            {FIELD_TYPES.map((t) => (
              <option key={t} value={t}>
                {FIELD_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" disabled={!label.trim()}>
          Ajouter le champ
        </Button>
      </form>
    </div>
  );
}
