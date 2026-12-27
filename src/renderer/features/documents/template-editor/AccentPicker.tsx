/** Couleur d'un classeur, d'une présentation ou de la charte : quelques couleurs, toutes lisibles en blanc sur fond de couleur, ou une autre. */
import { ACCENTS } from '../../../../core/documents/template-design';

export function AccentPicker({ value, onChange, legend = 'Couleur', name = 'template-accent', other }: { value: string; onChange: (value: string) => void; legend?: string; name?: string; /** Nom du choix d'une couleur libre ; absent : pas proposé. */ other?: string }) {
  const known = ACCENTS.some((a) => a.value === value);
  return (
    <fieldset className="template-accents">
      <legend>{legend}</legend>
      {[...ACCENTS, ...(known ? [] : [{ value, label: 'Couleur actuelle' }])].map((a) => (
        <label key={a.value} title={a.label}>
          <input type="radio" name={name} value={a.value} checked={a.value === value} onChange={() => onChange(a.value)} />
          <span aria-hidden="true" style={{ background: `#${a.value}` }} />
          <span className="sr-only">{a.label}</span>
        </label>
      ))}
      {other && <input type="color" className="template-accent-other" aria-label={other} title={other} value={`#${value.toLowerCase()}`} onChange={(e) => onChange(e.target.value.slice(1).toUpperCase())} />}
    </fieldset>
  );
}
