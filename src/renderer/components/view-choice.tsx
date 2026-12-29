/** Choix entre plusieurs affichages d'une même rubrique : un bouton par affichage, celui qui est montré enfoncé (`.view-choice`). */
export function ViewChoice({ label, options, value, onChange, className }: { label: string; options: readonly { key: string; label: string }[]; value: string; onChange(key: string): void; className?: string }) {
  return (
    <div className={`view-choice${className ? ` ${className}` : ''}`} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.key} type="button" className="btn btn-secondary btn-sm" aria-pressed={o.key === value} onClick={() => o.key !== value && onChange(o.key)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
