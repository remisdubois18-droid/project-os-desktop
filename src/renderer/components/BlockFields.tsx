/** Listes de choix d'un bloc d'espace dans le Studio : un type, puis ses champs et ses statuts (D-799 à D-802). */
import type { Issue } from '../../core/contracts/errors';
import type { MethodDefinition } from '../../core/contracts/method';
import { blockChoices, type BlockField, type BlockValues } from '../../core/studio/block-fields';

export function BlockTypeChoice({ id, label, draft, value, optional, onChange }: { id: string; label: string; draft: MethodDefinition; value: string | undefined; optional?: boolean; onChange: (typeKey: string) => void }) {
  const known = draft.objectTypes.some((t) => t.key === value);
  return (
    <div className="studio-label">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
        {optional && <option value="">— aucun —</option>}
        {!known && value && <option value={value}>{value} (absent de la méthode)</option>}
        {draft.objectTypes.map((t) => (
          <option key={t.key} value={t.key}>
            {t.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function BlockFields({ id, draft, fields, targets, values, onChange }: { id: string; draft: MethodDefinition; fields: readonly BlockField[]; targets: BlockValues; values: BlockValues; onChange: (key: string, value: string | undefined) => void }) {
  const typeKey = values.typeKey ?? '';
  return (
    <>
      {fields.map((f) => {
        const choices = blockChoices(draft, typeKey, f, { ...targets, self: typeKey });
        const value = values[f.key];
        const known = choices.some((c) => c.key === value);
        return (
          <div className="studio-label" key={f.key}>
            <label htmlFor={`${id}-${f.key}`}>{f.label}</label>
            <select id={`${id}-${f.key}`} value={value ?? ''} onChange={(e) => onChange(f.key, e.target.value || undefined)}>
              {(f.optional || value === undefined) && <option value="">{f.optional ? '— aucun —' : 'À choisir'}</option>}
              {!known && value && <option value={value}>{value} (ne convient plus)</option>}
              {choices.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        );
      })}
    </>
  );
}

export function BlockIssues({ issues }: { issues: readonly Issue[] }) {
  if (issues.length === 0) return null;
  return (
    <ul className="small text-danger" role="alert">
      {issues.map((i, n) => (
        <li key={n}>{i.message}</li>
      ))}
    </ul>
  );
}
