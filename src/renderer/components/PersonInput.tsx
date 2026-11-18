/**
 * Saisie d'une personne (tranche PIL-P, REV-PI-3) : texte libre accompagné de la liste des personnes proposées
 * (`<datalist>` natif) et d'une aide « Vouliez-vous dire » quand la saisie ne diffère d'un nom proposé que par la casse,
 * les accents, la ponctuation ou les espaces. Sans liste (hors contexte), c'est une saisie de texte ordinaire.
 */
import type { InputHTMLAttributes } from 'react';
import { aliasChoice, closeChoice, type PersonChoice } from './people-context';

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'list' | 'type'>;

export function PersonInput({
  id,
  value,
  onChange,
  choices,
  'aria-describedby': describedBy,
  ...rest
}: InputProps & {
  id: string;
  value: string;
  onChange: (value: string) => void;
  /** Personnes proposées ; `null` : aucune liste. */
  choices: readonly PersonChoice[] | null;
}) {
  const listId = `${id}-people`;
  const nearId = `${id}-person-near`;
  const near = choices && !rest.disabled ? closeChoice(value, choices) : null;
  // RES-PERS : la saisie est une autre écriture reconnue d'une personne de la liste (fusion confirmée) ; elle reste permise, l'écran le dit.
  const alias = choices && !rest.disabled && !near ? aliasChoice(value, choices) : null;
  // Zone d'annonce toujours présente (un lecteur d'écran annonce un changement de contenu, pas une zone qui apparaît) ;
  // reliée à la saisie seulement quand elle propose un nom.
  const described = [describedBy, near || alias ? nearId : null].filter(Boolean).join(' ') || undefined;
  return (
    <>
      <input
        {...rest}
        id={id}
        type="text"
        list={choices && choices.length > 0 ? listId : undefined}
        autoComplete="off"
        aria-describedby={described}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {choices && choices.length > 0 && (
        <datalist id={listId}>
          {choices.map((c) => (
            <option key={c.accountId ?? c.name} value={c.name} />
          ))}
        </datalist>
      )}
      <span className="person-near small" id={nearId} role="status" data-person-near={near?.name} data-person-alias={alias?.name}>
        {alias && (
          <>
            « {value.trim()} » est une autre écriture de « {alias.name} » dans la liste des personnes : elle est comptée avec cette personne.{' '}
            <button type="button" className="link-button" onClick={() => onChange(alias.name)}>
              Utiliser « {alias.name} »
            </button>
          </>
        )}
        {near && (
          <>
            Vouliez-vous dire « {near.name} »{near.accountId ? ' (compte de l’équipe)' : ''} ?{' '}
            <button type="button" className="link-button" onClick={() => onChange(near.name)}>
              Utiliser « {near.name} »
            </button>
          </>
        )}
      </span>
    </>
  );
}
