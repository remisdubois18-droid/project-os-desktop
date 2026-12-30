/** Saisie d'une valeur selon la définition de champ configurée dans la méthode (UC-07/UC-08). */
import type { FieldValue, FieldValues } from '../../core/contracts/entities';
import type { FieldDef } from '../../core/contracts/method';
import { farYears } from './dates';
import { Sign } from './icons';
import { withOfferedOptions } from '../../core/domain/field-rules';
import { displayValue, namesIn } from '../../core/domain/fields';
import { isFormattedNumber, numberBounds, unitOf } from '../../core/domain/number-format';
import './field-input.css';
import { usePeople } from './people-context';
import { PersonInput } from './PersonInput';
import { PeopleInput } from './PeopleInput';
import { FilesInput } from './FilesInput';
import { ReferencesInput } from './ReferencesInput';
import { fileLinks, linkedIds } from '../../core/domain/link-fields';

export interface ReferenceOption {
  id: string;
  label: string;
}

/**
 * Champ éditable. `FormField` (ou tout conteneur) fournit les identifiants réels de la description et de l'erreur
 * via `aria-describedby`, et le nom du groupe d'un champ multi-valeurs via `aria-labelledby` (UI-01) ; ils sont
 * propagés à l'élément de saisie (ou au groupe), jamais inventés.
 */
export function FieldInput({
  def: declared,
  id,
  value,
  onChange,
  siblings,
  referenceOptions,
  disabled,
  'aria-describedby': describedBy,
  'aria-labelledby': labelledBy,
  'aria-invalid': invalid,
}: {
  def: FieldDef;
  id: string;
  value: FieldValue | undefined;
  onChange: (value: FieldValue) => void;
  /** Valeurs du même formulaire : une liste dépendante (D-595) n'y propose que les choix qui conviennent. */
  siblings?: FieldValues | undefined;
  referenceOptions?: ReferenceOption[];
  disabled?: boolean;
  'aria-describedby'?: string | undefined;
  'aria-labelledby'?: string | undefined;
  'aria-invalid'?: boolean | undefined;
}) {
  // Personnes proposées (PIL-P, REV-PI-3) : seulement sous le contexte posé par le cadre de l'espace ; jamais au Studio.
  const people = usePeople();
  const def = withOfferedOptions(declared, { ...siblings, [declared.key]: value ?? null });
  const common = { id, name: def.key, disabled, 'aria-describedby': describedBy, 'aria-invalid': invalid, 'aria-required': def.required === true || undefined };
  if (def.formula) {
    const shown = displayValue(def, value ?? null);
    return (
      <output id={id} className="computed-value" aria-live="polite" aria-describedby={describedBy} aria-labelledby={labelledBy}>
        {shown || '—'}
        <span className="computed-tag">calculé</span>
      </output>
    );
  }
  switch (def.type) {
    case 'longtext':
      return <textarea {...common} rows={4} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />;
    case 'number': {
      const number = typeof value === 'number' ? value : null;
      if (def.format === 'rating') return <RatingInput {...common} label={def.label} labelledBy={labelledBy} max={numberBounds(def).max ?? 5} value={number} onChange={onChange} />;
      const unit = isFormattedNumber(def) ? unitOf(def) : '';
      const { min, max } = numberBounds(def);
      const input = (
        <input
          {...common}
          aria-describedby={[describedBy, unit && `${id}-unit`].filter(Boolean).join(' ') || undefined}
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step="any"
          value={value === null || value === undefined ? '' : String(value)}
          onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
        />
      );
      if (!unit) return input;
      return (
        <span className="input-with-unit">
          {input}
          <span id={`${id}-unit`} className="input-unit">
            {unit}
          </span>
          {def.format === 'progress' && <progress max={max ?? 100} value={number ?? 0} aria-hidden="true" />}
        </span>
      );
    }
    case 'boolean':
      return <input {...common} type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} />;
    case 'date': {
      const far = farYears(value);
      return (
        <>
          <input {...common} aria-describedby={[describedBy, far && `${id}-far`].filter(Boolean).join(' ') || undefined} type="date" value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value || null)} />
          {far > 0 && (
            <small id={`${id}-far`} className="date-far" role="status">
              Dans {far} ans : vérifiez l’année.
            </small>
          )}
        </>
      );
    }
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
        // Groupe nommé : `aria-labelledby` si le conteneur désigne son libellé, sinon le libellé du champ.
        <div
          className="checkbox-group"
          role="group"
          id={id}
          aria-labelledby={labelledBy}
          aria-label={labelledBy ? undefined : def.label}
          aria-describedby={describedBy}
          aria-invalid={invalid}
          aria-required={def.required === true || undefined}
        >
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
    case 'references':
      return <ReferencesInput id={id} label={def.label} labelledBy={labelledBy} describedBy={describedBy} invalid={invalid} disabled={disabled} required={def.required === true} value={linkedIds(value)} onChange={(ids) => onChange(ids.length ? ids : null)} choices={referenceOptions ?? []} />;
    case 'file':
      return <FilesInput id={id} label={def.label} labelledBy={labelledBy} describedBy={describedBy} invalid={invalid} disabled={disabled} required={def.required === true} value={fileLinks(value)} onChange={(links) => onChange(links.length ? links : null)} />;
    case 'url':
      return <input {...common} type="url" value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />;
    case 'person':
      // Valeur non textuelle (donnée ancienne ou importée) : montrée vide plutôt que d'interrompre l'écran.
      return <PersonInput {...common} value={typeof value === 'string' ? value : ''} onChange={(v) => onChange(v)} choices={people} />;
    case 'people':
      return <PeopleInput id={id} label={def.label} labelledBy={labelledBy} describedBy={describedBy} invalid={invalid} disabled={disabled} required={def.required === true} value={namesIn(value)} onChange={(names) => onChange(names.length ? names : null)} choices={people} />;
    case 'text':
    default:
      return <input {...common} type="text" inputMode={def.format === 'email' ? 'email' : def.format === 'phone' ? 'tel' : undefined} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />;
  }
}

/** Note en étoiles (D-595) : un choix unique, utilisable au clavier ; « Effacer » enlève la note, ce qui n'est pas la note 0. */
function RatingInput({
  id,
  name,
  label,
  labelledBy,
  max,
  value,
  onChange,
  disabled,
  ...aria
}: {
  id: string;
  name: string;
  label: string;
  labelledBy: string | undefined;
  max: number;
  value: number | null;
  onChange: (value: number | null) => void;
  disabled: boolean | undefined;
  'aria-describedby': string | undefined;
  'aria-invalid': boolean | undefined;
  'aria-required': boolean | undefined;
}) {
  return (
    <div {...aria} id={id} className="rating-input" role="radiogroup" aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : label}>
      {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
        <label key={n} className={value !== null && n <= value ? 'rating-star is-on' : 'rating-star'}>
          <input type="radio" name={`${id}-${name}`} disabled={disabled} checked={value === n} onChange={() => onChange(n)} aria-label={`${n} sur ${max}`} />
          <Sign kind={value !== null && n <= value ? 'starred' : 'star'} />
        </label>
      ))}
      <span className="small muted">{value === null ? 'Aucune note' : `${value} sur ${max}`}</span>
      {value !== null && !disabled && (
        <button type="button" className="link-button" aria-label={`Effacer la note${label ? ` de « ${label} »` : ''}`} onClick={(e) => {
          // Le bouton disparaît avec la note : le curseur revient sur la première étoile.
          e.currentTarget.parentElement?.querySelector<HTMLInputElement>('input')?.focus();
          onChange(null);
        }}>
          Effacer
        </button>
      )}
    </div>
  );
}
