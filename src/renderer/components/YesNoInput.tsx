/** Oui ou non à dire clairement : deux choix, aucun fait d'avance. Une case non cochée ne dit pas si la personne a répondu. */
export function YesNoInput({ id, value, onChange }: { id: string; value: unknown; onChange: (value: boolean) => void }) {
  return (
    <div id={id} role="radiogroup" className="yesno-input" aria-required="true">
      {[true, false].map((answer) => (
        <label key={String(answer)} className="checkbox">
          <input type="radio" name={`${id}-answer`} checked={value === answer} onChange={() => onChange(answer)} />
          {answer ? 'Oui' : 'Non'}
        </label>
      ))}
    </div>
  );
}
