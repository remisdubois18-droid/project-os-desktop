/**
 * Édition d'une liste de champs (champs projet ou champs d'un type d'objet, UC-07) :
 * libellé, type, obligatoire, description, options ordonnées, bornes, type référencé,
 * valeur par défaut. Réordonnancement par boutons (utilisable au clavier).
 * ERG-01, STU-11 : chaque champ tient sur une ligne (libellé, type, obligatoire) et s'ouvre à la demande, un seul à la fois.
 * STU-03 : le refus de retirer un champ s'affiche sous sa ligne, et reçoit le focus.
 */
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { FieldValue } from '../../../core/contracts/entities';
import { FIELD_TYPES, type FieldDef, type FieldType, type ObjectTypeDef, type WorkflowStateDef } from '../../../core/contracts/method';
import { COMPUTABLE_TYPES } from '../../../core/domain/expressions';
import { initialFormula } from '../../../core/studio/expression-editing';
import { changeFieldType, move, newField, uniqueKey, withoutField } from '../../../core/studio/editing';
import { duplicateField } from '../../../core/studio/form-layout';
import { FieldInput } from '../../components/FieldInput';
import { focusWhenReady } from '../../components/focus-when-ready';
import { focusNeighbourRow } from '../../components/gesture-focus';
import { InlineNameInput, RENAME_HINT, useInlineName } from '../../components/inline-name';
import { useRowSort } from '../../components/sort/use-sort-drag';
import { Button } from '../../components/ui';
import { CriticalityEditor } from './CriticalityEditor';
import { DependentListEditor, FieldWhenEditors, PresentationEditor } from './FieldRulesEditor';
import { FormulaEditor } from './ExpressionEditor';
import { FIELD_TYPE_LABELS } from './labels';
import { fid } from './paths';
import { MOTS } from './mots-methodes';
import { isListField, startsToday, TODAY } from '../../../core/domain/fields';
import { isLinkField } from '../../../core/domain/link-fields';

function numberOrUndefined(text: string): number | undefined {
  if (text.trim() === '') return undefined;
  const n = Number(text.replace(',', '.'));
  return Number.isFinite(n) ? n : undefined;
}

function OptionsEditor({ field, onChange, idBase }: { field: FieldDef; onChange: (f: FieldDef) => void; idBase: (string | number)[] }) {
  const [label, setLabel] = useState('');
  const options = field.options ?? [];
  const sort = useRowSort({ items: options, keyOf: (o) => o.key, labelOf: (o) => o.label, onOrder: (next) => onChange({ ...field, options: next }) });
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    onChange({ ...field, options: [...options, { key: uniqueKey(label, options.map((o) => o.key)), label: label.trim() }] });
    setLabel('');
  };
  return (
    <div className="studio-options" id={fid(...idBase, 'options')} role="group" aria-label={`Options du champ ${field.label}`}>
      <div className="studio-subtitle">Options (dans l’ordre d’affichage)</div>
      <ol className="studio-list" {...sort.listProps}>
        {options.map((o, i) => (
          <li key={o.key} className={o.retired ? 'studio-row studio-option-retired' : 'studio-row'} {...sort.rowProps(i)}>
            {sort.grip(i, `Ranger l’option « ${o.label} »`)}
            <input
              aria-label={`Libellé de l’option ${i + 1}`}
              value={o.label}
              maxLength={120}
              onChange={(e) => onChange({ ...field, options: options.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })}
            />
            <code className="studio-key" title={MOTS.shortName}>{o.key}</code>
            <Button size="sm" variant="ghost" aria-label={`Monter l’option ${o.label}`} atEdge={i === 0} onClick={() => onChange({ ...field, options: move(options, i, -1) })}>
              ↑
            </Button>
            <Button size="sm" variant="ghost" aria-label={`Descendre l’option ${o.label}`} atEdge={i === options.length - 1} onClick={() => onChange({ ...field, options: move(options, i, 1) })}>
              ↓
            </Button>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={o.retired === true}
                aria-label={`Ne plus proposer l’option ${o.label}`}
                onChange={(e) =>
                  onChange({
                    ...field,
                    options: options.map((x, j) => {
                      if (j !== i) return x;
                      const { retired: _r, ...rest } = x;
                      return e.target.checked ? { ...rest, retired: true } : rest;
                    }),
                  })
                }
              />
              Ne plus proposer
            </label>
            <Button size="sm" variant="danger" aria-label={`Retirer l’option ${o.label}`} onClick={() => onChange({ ...field, options: options.filter((_, j) => j !== i) })}>
              Retirer
            </Button>
          </li>
        ))}
      </ol>
      {sort.layer}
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
  states,
  criticality,
  onChange,
  onMove,
  onRemove,
  onDuplicate,
  open,
  onToggle,
  refusal,
  grip,
  row,
}: {
  /** Poignée pour ranger le champ à la souris (D-910), et ce que porte sa ligne pendant le geste. */
  grip?: ReactNode;
  row?: Record<string, unknown>;
  onDuplicate: () => void;
  /** Champ déplié : ses réglages sont affichés ; replié, il tient sur une ligne. */
  open: boolean;
  onToggle: () => void;
  /** Refus du dernier retrait demandé pour ce champ (STU-03) : affiché sous sa ligne, avec un lien vers la règle s'il y en a une. */
  refusal?: FieldRefusal | undefined;
  /** SM-15 : seulement pour les champs du projet ; la case n'est offerte que sur une liste à choix unique. */
  criticality?: { active: boolean; onChange: (on: boolean) => void } | undefined;
  siblings: FieldDef[];
  states: WorkflowStateDef[];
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
  const refusalRef = useRef<HTMLParagraphElement>(null);
  // STU-03 : le refus apparaît sous la ligne du champ, à l'écran, et reçoit le focus (il est lu aussitôt).
  useEffect(() => {
    if (!refusal) return;
    refusalRef.current?.focus();
    refusalRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [refusal]);
  const detailsId = id('details');
  const names = useInlineName();
  return (
    <fieldset className={open ? 'studio-card studio-field open' : 'studio-card studio-field'} id={fid(...base)} data-field-open={open ? 'true' : 'false'} {...row}>
      <legend>
        {names.editing ? <InlineNameInput value={field.label} label={`Nouveau nom du champ « ${field.label} »`} onRename={(label) => onChange({ ...field, label })} onDone={names.stop} /> : (
          <button type="button" className="composer-name" title={RENAME_HINT} {...names.openers('name')} onClick={(e) => e.detail < 2 && onToggle()}>
            Champ {field.label || '(sans libellé)'}
          </button>
        )}
      </legend>
      <div className="studio-card-actions">
        {grip}
        <span className="studio-field-summary muted small" data-field-summary>
          {FIELD_TYPE_LABELS[field.type]}
          {field.formula ? ' · calculé' : field.required ? ' · obligatoire' : field.requiredWhen ? ' · obligatoire sous condition' : ' · facultatif'}
          {field.visibleWhen ? ' · affiché sous condition' : ''}
          {criticality?.active ? ' · criticité du projet' : ''}
        </span>
        <Button size="sm" aria-expanded={open} aria-controls={open ? detailsId : undefined} aria-label={`${open ? 'Replier' : 'Modifier'} le champ ${field.label}`} onClick={onToggle}>
          {open ? 'Replier' : 'Modifier'}
        </Button>
        <Button size="sm" variant="ghost" aria-label={`Monter le champ ${field.label}`} atEdge={index === 0} onClick={() => onMove(-1)}>
          ↑
        </Button>
        <Button size="sm" variant="ghost" aria-label={`Descendre le champ ${field.label}`} atEdge={index === count - 1} onClick={() => onMove(1)}>
          ↓
        </Button>
        <Button size="sm" variant="ghost" aria-label={`Dupliquer le champ ${field.label}`} onClick={onDuplicate}>
          Dupliquer
        </Button>
        <Button size="sm" variant="danger" aria-label={`Retirer le champ ${field.label}`} data-remove="" onClick={(e) => { focusNeighbourRow(e.currentTarget, '[data-remove]', '.studio-field'); onRemove(); }}>
          Retirer
        </Button>
      </div>
      {refusal && (
        <p role="alert" className="banner banner-warning studio-field-refusal" tabIndex={-1} ref={refusalRef} data-field-refusal>
          {refusal.text}{' '}
          {refusal.onGo && (
            <button type="button" className="link-button" onClick={refusal.onGo}>
              Aller à la règle de la méthode
            </button>
          )}
        </p>
      )}
      {open && (
        <div id={detailsId} className="studio-field-details">
      <p className="muted small">
        {MOTS.shortNameStable} : <code className="studio-key">{field.key}</code>
      </p>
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
        {!field.formula && field.type !== 'file' && (
          <label className="checkbox studio-check">
            <input type="checkbox" id={id('required')} checked={field.required === true} onChange={(e) => {
              const { required: _r, requiredWhen: _w, ...rest } = field;
              onChange(e.target.checked ? { ...rest, required: true } : rest);
            }} />
            Obligatoire
          </label>
        )}
        <PresentationEditor field={field} idBase={base} onChange={onChange} />
        {field.type === 'number' && !field.formula && (
          <>
            {field.format !== 'rating' && <div className="studio-label">
              <label htmlFor={id('min')}>
                Minimum
              </label>
              <input id={id('min')} type="number" step="any" value={field.min ?? ''} onChange={(e) => set('min', numberOrUndefined(e.target.value))} />
            </div>}
            <div className="studio-label">
              <label htmlFor={id('max')}>
                {field.format === 'rating' ? 'Nombre d’étoiles' : 'Maximum'}
              </label>
              <input id={id('max')} type="number" step="any" value={field.max ?? ''} placeholder={field.format === 'rating' ? '5' : undefined} onChange={(e) => set('max', numberOrUndefined(e.target.value))} />
            </div>
          </>
        )}
        {field.type === 'file' && <p className="muted small">Un fichier se joint depuis la fiche, une fois l’élément créé : ce champ n’est jamais obligatoire. Pour l’exiger, demandez-le au changement de statut.</p>}
        {isLinkField(field) && (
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
        {!isLinkField(field) && !isListField(field) && !field.formula && !field.visibleWhen && !field.optionsFrom && (
          <div className="studio-label">
            <label htmlFor={id('defaultValue')}>Valeur par défaut</label>
            <FieldInput
              def={{ ...field, key: `${field.key}_defaut`, required: false }}
              id={id('defaultValue')}
              value={startsToday(field) ? null : (field.defaultValue as FieldValue | undefined)}
              disabled={startsToday(field)}
              onChange={(v) => set('defaultValue', v === null || v === '' || v === false ? undefined : v)}
            />
            {field.type === 'date' && (
              <label className="checkbox">
                <input type="checkbox" id={id('defaultToday')} checked={startsToday(field)} onChange={(e) => set('defaultValue', e.target.checked ? TODAY : undefined)} />
                Le jour de la création
              </label>
            )}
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
              const { formula: _f, required: _r, requiredWhen: _w, defaultValue: _d, min: _min, max: _max, ...rest } = field;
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
      {(field.type === 'enum' || field.type === 'multienum') && <DependentListEditor field={field} siblings={siblings} idBase={base} onChange={onChange} />}
      <FieldWhenEditors field={field} siblings={siblings} states={states} idBase={base} onChange={onChange} />
      {criticality && field.type === 'enum' && (
        <label className="checkbox">
          <input type="checkbox" id={id('criticality')} checked={criticality.active} onChange={(e) => criticality.onChange(e.target.checked)} />
          Criticité du projet
        </label>
      )}
      {criticality?.active && field.type === 'enum' && <CriticalityEditor field={field} onStop={() => criticality.onChange(false)} />}
        </div>
      )}
    </fieldset>
  );
}

/** Refus de retirer un champ : la clé du champ, la phrase, et le geste qui mène à la règle en cause. */
export interface FieldRefusal {
  key: string;
  text: string;
  onGo?: (() => void) | undefined;
}

export function FieldsEditor({
  criticality,
  fields,
  idBase,
  types,
  states = [],
  onChange,
  onRemove,
  onDuplicate,
  scopeLabel,
  refusal,
  reveal,
}: {
  /** Copie un champ là où il est, sections de la fiche comprises ; rend la clé de la copie. Absent : la liste seule. */
  onDuplicate?: (key: string) => string | undefined;
  /** Refus du dernier retrait (STU-03), montré sous le champ concerné. */
  refusal?: FieldRefusal | null | undefined;
  /** Champ à déplier (un problème ou un lien y mène) : son rang ; `n` distingue deux demandes de suite. */
  reveal?: { index: number; n: number } | null | undefined;
  /** SM-15 : criticité du projet, pour les champs du projet seulement (absente : aucune case, aucun bloc). `fieldKey` : la question désignée. */
  criticality?: { fieldKey: string | null; onChange: (fieldKey: string | null) => void };
  fields: FieldDef[];
  /** Chemin de la liste dans la définition (ex. ['objectTypes', 0, 'fields']). */
  idBase: (string | number)[];
  types: ObjectTypeDef[];
  /** Statuts du type (D-595) : une condition peut porter sur eux ; aucun pour la fiche du projet. */
  states?: WorkflowStateDef[];
  onChange: (fields: FieldDef[]) => void;
  /** Retrait d'un champ (par défaut : simple filtrage). */
  onRemove?: (key: string) => void;
  scopeLabel: string;
}) {
  const [label, setLabel] = useState('');
  const [type, setType] = useState<FieldType>('text');
  // Un seul champ déplié à la fois, désigné par sa clé (stable quand on le déplace).
  const [openKey, setOpenKey] = useState<string | null>(null);
  // Demande de dépliage venue de l'éditeur : appliquée une fois, pendant le rendu (le champ est là avant la mise au point).
  const [revealed, setRevealed] = useState(0);
  if (reveal && reveal.n !== revealed) {
    setRevealed(reveal.n);
    setOpenKey(fields[reveal.index]?.key ?? null);
  }
  const sort = useRowSort({ items: fields, keyOf: (f) => f.key, labelOf: (f) => f.label || '(sans libellé)', onOrder: (next) => onChange(next) });
  const duplicate = (key: string) => {
    const copy = onDuplicate ? null : duplicateField({ key: '', label: '', pluralLabel: '', refPrefix: '', traits: [], fields }, key);
    if (copy) onChange(copy.type.fields);
    setOpenKey(copy?.fieldKey ?? onDuplicate?.(key) ?? null);
  };
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    const created = newField(fields, label, type);
    onChange([...fields, created]);
    // Le champ neuf s'ouvre : on vient de l'ajouter pour le régler.
    setOpenKey(created.key);
    focusWhenReady(() => document.getElementById(fid(...idBase, fields.length, 'label')));
    setLabel('');
    setType('text');
  };
  return (
    <div className="studio-fields" id={fid(...idBase)} {...sort.listProps}>
      {sort.layer}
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
          states={states}
          open={openKey === f.key}
          onToggle={() => setOpenKey(openKey === f.key ? null : f.key)}
          refusal={refusal && refusal.key === f.key ? refusal : undefined}
          criticality={criticality ? { active: criticality.fieldKey === f.key, onChange: (on) => criticality.onChange(on ? f.key : null) } : undefined}
          onChange={(next) => onChange(fields.map((x, j) => (j === i ? next : x)))}
          grip={sort.grip(i, `Déplacer le champ « ${f.label} »`)}
          row={sort.rowProps(i)}
          onDuplicate={() => duplicate(f.key)}
          onMove={(delta) => onChange(move(fields, i, delta))}
          onRemove={() => (onRemove ? onRemove(f.key) : onChange(withoutField(fields, f.key)))}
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
