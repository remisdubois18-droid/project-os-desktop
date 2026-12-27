/** Champ « Plusieurs éléments » (D-732) : les éléments désignés, chacun avec « Retirer », puis la liste de ceux qu'on peut ajouter. */
import { useLayoutEffect, useRef } from 'react';
import { REFERENCES_MAX } from '../../core/domain/link-fields';
import { PickToAdd, type PickChoice } from './PickToAdd';

export interface ReferencesInputProps {
  id: string;
  label: string;
  labelledBy: string | undefined;
  describedBy: string | undefined;
  invalid: boolean | undefined;
  disabled: boolean | undefined;
  required: boolean;
  value: readonly string[];
  onChange: (ids: string[]) => void;
  choices: readonly PickChoice[];
}

export function ReferencesInput({ id, label, labelledBy, describedBy, invalid, disabled, required, value, onChange, choices }: ReferencesInputProps) {
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef(value);
  useLayoutEffect(() => {
    latest.current = value;
  }, [value]);
  const send = (ids: string[]) => {
    latest.current = ids;
    onChange(ids);
  };
  const names = new Map(choices.map((c) => [c.id, c.label]));
  const free = choices.filter((c) => !value.includes(c.id));
  const open = !disabled && value.length < REFERENCES_MAX;
  return (
    <div ref={box} id={open ? undefined : id} tabIndex={open ? undefined : -1} className="people-input" role="group" aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : label} aria-describedby={describedBy} data-references-input="">
      {value.length > 0 && (
        <ul className="people-list">
          {value.map((v) => {
            const name = names.get(v) ?? 'Élément introuvable';
            return (
              <li key={v} className="linked-item">
                <span className={names.has(v) ? undefined : 'muted'}>{name}</span>
                {!disabled && (
                  <button type="button" className="link-button" aria-label={`Retirer ${name}`} onClick={() => {
                    send(latest.current.filter((x) => x !== v));
                    // Le bouton disparaît avec la ligne : le curseur va au choix suivant, jamais dans le vide.
                    requestAnimationFrame(() => box.current?.querySelector<HTMLElement>('select')?.focus());
                  }}>
                    Retirer
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {disabled && value.length === 0 && <span className="muted">Aucun élément</span>}
      {open && (
        <PickToAdd
          id={id}
          label={`Ajouter un élément à « ${label} »`}
          empty={free.length > 0 ? 'Choisir un élément' : value.length > 0 ? 'Aucun autre élément' : 'Aucun élément à choisir'}
          choices={free}
          aria-describedby={describedBy}
          aria-invalid={invalid}
          aria-required={(required && value.length === 0) || undefined}
          onAdd={(added) => !latest.current.includes(added) && send([...latest.current, added])}
        />
      )}
    </div>
  );
}
