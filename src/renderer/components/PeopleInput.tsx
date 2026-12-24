/**
 * Plusieurs personnes (D-613) : les noms choisis, chacun avec son bouton « Retirer », puis le même choix que pour une seule personne
 * (`PersonInput`), qui propose la liste et l'inscription d'une nouvelle fiche. Sans liste (Studio), une saisie de texte.
 * À la souris, le choix ajoute la personne. Au clavier, une liste parcourue aux flèches passe par des noms non voulus : le nom montré
 * n'entre qu'avec Entrée, « Ajouter », ou en quittant le champ.
 */
import { useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react';
import { PEOPLE_MAX } from '../../core/domain/fields';
import { sameName } from '../../core/domain/workcal-resolve';
import { Avatar } from './Avatar';
import type { PersonChoice } from './people-context';
import { PERSON_ADD, PersonInput } from './PersonInput';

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
  const byKeyboard = useRef(false);
  // L'inscription d'une fiche répond plus tard : elle s'ajoute à la liste du moment, jamais à celle d'avant.
  const latest = useRef(value);
  useLayoutEffect(() => {
    latest.current = value;
  }, [value]);
  const has = (name: string) => value.some((v) => sameName(v, name));
  const send = (names: string[]) => {
    latest.current = names;
    onChange(names);
  };
  const add = (name: string) => {
    setTyped('');
    if (name.trim() && !latest.current.some((v) => sameName(v, name))) send([...latest.current, name.trim()]);
  };
  const remove = (name: string) => {
    send(latest.current.filter((v) => v !== name));
    // Le bouton disparaît avec le nom : le curseur va au choix suivant, jamais dans le vide.
    requestAnimationFrame(() => box.current?.querySelector<HTMLElement>('select, input')?.focus());
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const field = e.target as HTMLElement;
    if (!field.matches('select, input')) return;
    byKeyboard.current = e.key !== 'Enter';
    if (e.key !== 'Enter' || e.defaultPrevented || !typed.trim()) return;
    e.preventDefault();
    add(typed);
  };
  const onBlur = (e: FocusEvent<HTMLDivElement>) => {
    if (typed.trim() && !e.currentTarget.contains(e.relatedTarget as Node | null)) add(typed);
  };
  const open = !disabled && value.length < PEOPLE_MAX;
  return (
    <div
      ref={box}
      id={open ? undefined : id}
      tabIndex={open ? undefined : -1}
      onKeyDown={onKeyDown}
      onPointerDown={() => {
        byKeyboard.current = false;
      }}
      onBlur={onBlur}
      className="people-input"
      role="group"
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : label}
      aria-describedby={describedBy}
      data-people-input=""
    >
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
      {open && (
        <div
          className="people-add"
          onChangeCapture={(e) => {
            // « Ajouter une personne… » atteint aux flèches : le nom survolé juste avant n'est pas retenu.
            if ((e.target as unknown as HTMLSelectElement).value === PERSON_ADD) setTyped('');
          }}
        >
          <PersonInput
            id={id}
            aria-label={`Ajouter une personne à « ${label} »`}
            aria-describedby={describedBy}
            aria-invalid={invalid}
            emptyLabel="Choisir une personne"
            aria-required={(required && value.length === 0) || undefined}
            value={typed}
            onChange={(name) => (choices && !byKeyboard.current ? add(name) : setTyped(name))}
            onAdded={add}
            choices={choices?.filter((c) => !has(c.name)) ?? null}
          />
          {(!choices || typed.trim() !== '') && (
            <button type="button" className="btn btn-sm" disabled={!typed.trim()} onClick={() => add(typed)}>
              Ajouter
            </button>
          )}
        </div>
      )}
    </div>
  );
}
