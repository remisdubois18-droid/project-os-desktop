/** Liste à choix d'un automatisme : tant que rien n'est choisi, elle le dit. */
export function Pick({ label, value, options, onChange }: { label: string; value: string; options: readonly { key: string; label: string }[]; onChange(key: string): void }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      {!options.some((o) => o.key === value) && <option value={value}>Choisir…</option>}
      {options.map((o) => (
        <option key={o.key} value={o.key}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
