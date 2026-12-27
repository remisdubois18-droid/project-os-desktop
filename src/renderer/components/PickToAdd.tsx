/**
 * Choisir un élément d'une liste pour l'ajouter à un champ (D-731, D-732). À la souris, le choix ajoute tout de suite. Au clavier, une
 * liste parcourue aux flèches passe par des choix non voulus : le choix montré n'entre qu'avec Entrée, « Ajouter », ou en quittant le champ.
 */
import { useRef, useState } from 'react';

export interface PickChoice {
  id: string;
  label: string;
}

export function PickToAdd({ id, label, empty, choices, disabled, onAdd, ...aria }: {
  id?: string | undefined;
  label: string;
  empty: string;
  choices: readonly PickChoice[];
  disabled?: boolean | undefined;
  onAdd: (id: string) => void;
  'aria-describedby'?: string | undefined;
  'aria-invalid'?: boolean | undefined;
  'aria-required'?: boolean | undefined;
}) {
  const [shown, setShown] = useState('');
  const byKeyboard = useRef(false);
  const add = (choice: string) => {
    setShown('');
    if (choice) onAdd(choice);
  };
  return (
    <span
      className="pick-to-add"
      onBlur={(e) => {
        // Une fenêtre qui passe derrière une autre n'est pas un champ quitté.
        if (shown && document.hasFocus() && !e.currentTarget.contains(e.relatedTarget as Node | null)) add(shown);
      }}
    >
      <select
        {...aria}
        id={id}
        aria-label={label}
        disabled={disabled}
        value={shown}
        onPointerDown={() => {
          byKeyboard.current = false;
        }}
        onKeyDown={(e) => {
          byKeyboard.current = e.key !== 'Enter';
          if (e.key !== 'Enter' || !shown) return;
          e.preventDefault();
          add(shown);
        }}
        onChange={(e) => (byKeyboard.current ? setShown(e.target.value) : add(e.target.value))}
      >
        <option value="">{empty}</option>
        {choices.map((c) => (
          <option key={c.id} value={c.id}>
            {c.label}
          </option>
        ))}
      </select>
      {shown && (
        <button type="button" className="btn btn-sm" onClick={() => add(shown)}>
          Ajouter
        </button>
      )}
    </span>
  );
}
