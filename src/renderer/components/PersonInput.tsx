/**
 * Saisie d'une personne (tranche PIL-P, REV-PI-3) : texte libre accompagné de la liste des personnes proposées
 * (`<datalist>` natif) et d'une aide « Vouliez-vous dire » quand la saisie ne diffère d'un nom proposé que par la casse,
 * les accents, la ponctuation ou les espaces. Sans liste (hors contexte), c'est une saisie de texte ordinaire.
 */
import type { InputHTMLAttributes } from 'react';
import { closeChoice, type PersonChoice } from './people-context';

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'list' | 'type'>;

export function PersonInput({
  id,
  value,
  onChange,
  choices,
  ...rest
}: InputProps & {
  id: string;
  value: string;
  onChange: (value: string) => void;
  /** Personnes proposées ; `null` : aucune liste. */
  choices: readonly PersonChoice[] | null;
}) {
  const listId = `${id}-people`;
  const near = choices ? closeChoice(value, choices) : null;
  return (
    <>
      <input {...rest} id={id} type="text" list={choices && choices.length > 0 ? listId : undefined} autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />
      {choices && choices.length > 0 && (
        <datalist id={listId}>
          {choices.map((c) => (
            <option key={c.accountId ?? c.name} value={c.name} />
          ))}
        </datalist>
      )}
      {near && !rest.disabled && (
        <div className="hint" role="status" data-person-near={near.name}>
          Vouliez-vous dire « {near.name} »{near.accountId ? ' (compte de l’équipe)' : ''} ?{' '}
          <button type="button" className="link-button" onClick={() => onChange(near.name)}>
            Utiliser « {near.name} »
          </button>
        </div>
      )}
    </>
  );
}
