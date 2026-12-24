/**
 * Plusieurs personnes (D-613) : les noms choisis, chacun avec son bouton « Retirer », puis le même choix que pour une seule personne
 * (`PersonInput`), qui propose la liste et l'inscription d'une nouvelle fiche. Sans liste (Studio), une saisie de texte et « Ajouter ».
 */
import { useRef, useState } from 'react';
import { PEOPLE_MAX } from '../../core/domain/fields';
import { sameName } from '../../core/domain/workcal-resolve';
import { Avatar } from './Avatar';
import type { PersonChoice } from './people-context';
import { PersonInput } from './PersonInput';

export interface PeopleInputProps {
  id: string;
  label: string;
  labelledBy: string | undefined;
  describedBy: string | undefined;
  invalid: boolean | undefined;
  disabled: boolean | undefined;
  required: boolean;
  value: readonly string[];
  onChange: (names: string[]) => void;
  choices: readonly PersonChoice[] | null;
}

export function PeopleInput({ id, label, labelledBy, describedBy, invalid, disabled, required, value, onChange, choices }: PeopleInputProps) {
  const box = useRef<HTMLDivElement>(null);
  const [typed, setTyped] = useState('');
  const has = (name: string) => value.some((v) => sameName(v, name));
  const add = (name: string) => {
    if (name.trim() && !has(name)) onChange([...value, name.trim()]);
    setTyped('');
  };
  const remove = (name: string) => {
    onChange(value.filter((v) => v !== name));
    // Le bouton disparaît avec le nom : le curseur va au choix suivant, jamais dans le vide.
    requestAnimationFrame(() => box.current?.querySelector<HTMLElement>('select, input')?.focus());
  };
  return (
    <div ref={box} className="people-input" role="group" aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : label} aria-describedby={describedBy} data-people-input="">
      {value.length > 0 && (
        <ul className="people-list">
          {value.map((name) => (
            <li key={name}>
              <Avatar name={name} />
              <span>{name}</span>
              {!disabled && (
                <button type="button" className="link-button" aria-label={`Retirer ${name}`} onClick={() => remove(name)}>
                  Retirer
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {disabled && value.length === 0 && <span className="muted">Personne</span>}
      {!disabled && value.length < PEOPLE_MAX && (
        <div className="people-add">
          <PersonInput
            id={id}
            aria-label={`Ajouter une personne à « ${label} »`}
            aria-invalid={invalid}
            aria-required={(required && value.length === 0) || undefined}
            value={typed}
            onChange={choices ? add : setTyped}
            choices={choices?.filter((c) => !has(c.name)) ?? null}
          />
          {!choices && (
            <button type="button" className="btn btn-sm" disabled={!typed.trim()} onClick={() => add(typed)}>
              Ajouter
            </button>
          )}
        </div>
      )}
    </div>
  );
}
