/** Saisie d'une valeur selon la définition de champ configurée dans la méthode (UC-07/UC-08). */
import type { FieldValue } from '../../core/contracts/entities';
import type { FieldDef } from '../../core/contracts/method';
import { displayValue } from '../../core/domain/fields';

export interface ReferenceOption {
  id: string;
  label: string;
}

export function FieldInput({
  def,
  id,
  value,
  onChange,
  referenceOptions,
  disabled,
}: {
  def: FieldDef;
  id: string;
  value: FieldValue | undefined;
  onChange: (value: FieldValue) => void;
  referenceOptions?: ReferenceOption[];
  disabled?: boolean;
}) {
  const common = { id, name: def.key, disabled, 'aria-describedby': def.description ? `${id}-desc` : undefined };
  if (def.formula) {
    const shown = displayValue(def, value ?? null);
    return (
      <output id={id} className="computed-value" aria-live="polite">
        {shown || '—'}
        <span className="computed-tag">calculé</span>
      </output>
    );
  }
  switch (def.type) {
    case 'longtext':
      return <textarea {...common} rows={4} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />;
    case 'number':
      return (
        <input
          {...common}
          type="number"
          inputMode="decimal"
          min={def.min}
          max={def.max}
          step="any"
          value={value === null || value === undefined ? '' : String(value)}
          onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
        />
      );
    case 'boolean':
      return <input {...common} type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} />;
    case 'date':
      return <input {...common} type="date" value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value || null)} />;
    case 'enum':
      return (
        <select {...common} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value || null)}>
          <option value="">—</option>
          {(def.options ?? []).map((o) => (
            <option key={o.key} value={o.key}>
              {o.label}
            </option>
          ))}
        </select>
      );
    case 'multienum': {
      const selected = Array.isArray(value) ? value : [];
      return (
        <div className="checkbox-group" role="group" aria-labelledby={`${id}-label`}>
          {(def.options ?? []).map((o) => (
            <label key={o.key} className="checkbox">
              <input
                type="checkbox"
                disabled={disabled}
                checked={selected.includes(o.key)}
                onChange={(e) => onChange(e.target.checked ? [...selected, o.key] : selected.filter((k) => k !== o.key))}
              />
              {o.label}
            </label>
          ))}
        </div>
      );
    }
    case 'reference':
      return (
        <select {...common} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value || null)}>
          <option value="">—</option>
          {(referenceOptions ?? []).map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      );
    case 'url':
      return <input {...common} type="url" value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />;
    case 'text':
    case 'person':
    default:
      return <input {...common} type="text" value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />;
  }
}
