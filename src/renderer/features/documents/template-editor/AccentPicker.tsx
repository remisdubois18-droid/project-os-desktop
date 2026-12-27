/** Couleur principale d'un classeur ou d'une présentation : quelques couleurs, toutes lisibles en blanc sur fond de couleur. */
import { ACCENTS } from '../../../../core/documents/template-design';

export function AccentPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const known = ACCENTS.some((a) => a.value === value);
  return (
    <fieldset className="template-accents">
      <legend>Couleur</legend>
      {[...ACCENTS, ...(known ? [] : [{ value, label: 'Couleur actuelle' }])].map((a) => (
        <label key={a.value} title={a.label}>
          <input type="radio" name="template-accent" value={a.value} checked={a.value === value} onChange={() => onChange(a.value)} />
          <span aria-hidden="true" style={{ background: `#${a.value}` }} />
          <span className="sr-only">{a.label}</span>
        </label>
      ))}
    </fieldset>
  );
}
