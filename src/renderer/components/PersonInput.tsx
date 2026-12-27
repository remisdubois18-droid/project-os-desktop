/**
 * Choix d'une personne (tranche PIL-P, REV-PI-3 ; fiches de personnes uniques, D-319) : **aucune saisie libre**. La personne se choisit
 * dans la liste des personnes proposées ; « Ajouter une personne… » ouvre une saisie qui inscrit une nouvelle fiche (par l'inscripteur
 * posé par le module des personnes, `registerPersonAdder`) puis la choisit. Avant l'ajout, l'écran signale un nom qui ne diffère d'une
 * personne de la liste que par la casse, les accents, la ponctuation, les espaces ou une initiale (« Vouliez-vous dire »), ou qui est une
 * autre écriture confirmée d'une personne : il propose alors cette personne.
 * Une valeur enregistrée qui n'est pas dans la liste (donnée ancienne) reste montrée, marquée « hors liste ».
 * Sans liste (hors contexte : Studio, essais de méthode), c'est une saisie de texte ordinaire : aucune personne réelle n'y est proposée.
 */
import { useId, useState, type InputHTMLAttributes, type KeyboardEvent } from 'react';
import { aliasChoice, addPerson, closeChoice, type PersonChoice } from './people-context';
import { PROFILE_CHECK, PROFILE_SUFFIX } from './profile-text';
import './field-input.css';

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'list' | 'type'>;

/** Valeur de l'option « Ajouter une personne… » (jamais un nom : une personne ne peut pas s'appeler ainsi, signes de contrôle). */
export const PERSON_ADD = '\u0000add';
export const PERSON_ADD_LABEL = 'Ajouter une personne…';

export function PersonInput({
  id,
  value,
  onChange,
  choices,
  noAdd = false,
  emptyLabel = '—',
  onAdded,
  onTyping,
  startsAdding = false,
  noProfile = false,
  'aria-describedby': describedBy,
  ...rest
}: InputProps & {
  id: string;
  value: string;
  onChange: (value: string) => void;
  /** Personnes proposées ; `null` : aucune liste. */
  choices: readonly PersonChoice[] | null;
  /** Sans « Ajouter une personne… » : choix parmi les personnes proposées seulement (simulation, rien n'est inscrit). */
  noAdd?: boolean;
  /** Texte du choix vide. */
  emptyLabel?: string;
  /** Reçoit la personne inscrite à la place de `onChange` (liste de personnes : elle y entre aussitôt). */
  onAdded?: (name: string) => void;
  /** Nom en cours de saisie dans « Ajouter une personne… », pas encore inscrit ; `null` : aucune saisie. L'écran l'inscrit lui-même : les boutons d'ajout ne se montrent que pour un nom presque pareil. */
  onTyping?: (name: string | null) => void;
  /** S'ouvre sur la saisie d'un nom nouveau : personne à proposer. */
  startsAdding?: boolean;
  /** Seule une vraie personne convient ici : un profil à pourvoir n'est ni proposé ni inscrit. */
  noProfile?: boolean;
}) {
  const [adding, setTyped] = useState<string | null>(startsAdding ? '' : null);
  const [profile, setProfile] = useState(false);
  const setAdding = (name: string | null) => {
    setTyped(name);
    onTyping?.(name);
  };
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const nearId = `${id}-person-near`;
  const addId = `${useId()}-person-add`;
  if (!choices) {
    return (
      <>
        <input {...rest} id={id} type="text" autoComplete="off" aria-describedby={describedBy} value={value} onChange={(e) => onChange(e.target.value)} />
        <span className="person-near small" id={nearId} role="status" />
      </>
    );
  }
  const { disabled, required, className, onBlur, title } = rest;
  const current = value.trim();
  const listed = current === '' || choices.some((c) => c.name === current);
  const typed = adding ?? '';
  const near = adding !== null ? closeChoice(typed, choices) : null;
  const alias = adding !== null && !near ? aliasChoice(typed, choices) : null;
  const exact = adding !== null ? choices.find((c) => c.name === typed.trim()) ?? null : null;
  const described = [describedBy, adding !== null ? nearId : null].filter(Boolean).join(' ') || undefined;

  const choose = (name: string) => {
    setAdding(null);
    setError(null);
    onChange(name);
  };
  /** Personne trouvée ou inscrite depuis « Ajouter une personne… ». */
  const pick = (name: string) => {
    if (!onAdded) return choose(name);
    setAdding(null);
    setError(null);
    onAdded(name);
  };
  const confirmAdd = async () => {
    const name = typed.trim();
    if (!name) return;
    if (exact) return pick(exact.name);
    setBusy(true);
    setError(null);
    try {
      await addPerson(name, profile);
      pick(name);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const onAddKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!onTyping || exact) void confirmAdd();
      // L'écran inscrit lui-même le nom : Entrée vaut son bouton ; un nom presque pareil attend d'abord un choix.
      else if (!near && !alias) e.currentTarget.form?.requestSubmit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setAdding(null);
    }
  };

  return (
    <>
      <select
        id={id}
        className={className}
        title={title}
        disabled={disabled}
        required={required}
        aria-label={rest['aria-label']}
        aria-describedby={described}
        aria-invalid={rest['aria-invalid']}
        data-person-picker=""
        value={adding !== null ? PERSON_ADD : current}
        onBlur={onBlur as never}
        onChange={(e) => {
          if (e.target.value === PERSON_ADD) {
            setAdding('');
            setProfile(false);
            setError(null);
          } else choose(e.target.value);
        }}
      >
        <option value="">{emptyLabel}</option>
        {!listed && <option value={current}>{current} (hors liste)</option>}
        {choices.filter((c) => !noProfile || !c.profile).map((c) => (
          <option key={c.name} value={c.name} disabled={c.off !== undefined}>
            {c.self ? `Moi (${c.name})` : c.name}
            {c.profile && ` ${PROFILE_SUFFIX}`}
            {c.off !== undefined && ` (${c.off})`}
          </option>
        ))}
        {!noAdd && <option value={PERSON_ADD}>{PERSON_ADD_LABEL}</option>}
      </select>
      {adding !== null && (
        <span className="person-add" data-person-add="">
          <label htmlFor={addId} className="small">
            {profile ? 'Nom du profil' : 'Nom de la nouvelle personne'}
          </label>{' '}
          <input id={addId} type="text" autoComplete="off" maxLength={200} value={typed} disabled={busy} onChange={(e) => setAdding(e.target.value)} onKeyDown={onAddKey} autoFocus />{' '}
          {!onTyping && !noProfile && (
            <label className="check small person-add-profile">
              <input type="checkbox" checked={profile} disabled={busy} onChange={(e) => setProfile(e.target.checked)} /> {PROFILE_CHECK}
            </label>
          )}
          {(!onTyping || near || alias) && (
            <button type="button" className="btn btn-sm" disabled={busy || typed.trim() === ''} onClick={() => void confirmAdd()}>
              {exact ? `Choisir « ${exact.name} »` : 'Ajouter à la liste'}
            </button>
          )}{' '}
          {!onTyping && (
            <button type="button" className="btn btn-sm" disabled={busy} onClick={() => setAdding(null)}>
              Annuler
            </button>
          )}
          {error && (
            <span className="small error" role="alert">
              {' '}
              {error}
            </span>
          )}
        </span>
      )}
      <span className="person-near small" id={nearId} role="status" data-person-near={near?.name} data-person-alias={alias?.name}>
        {alias && (
          <>
            « {typed.trim()} » est une autre écriture de « {alias.name} » dans la liste des personnes.{' '}
            <button type="button" className="link-button" onClick={() => pick(alias.name)}>
              Choisir « {alias.name} »
            </button>
          </>
        )}
        {near && (
          <>
            Vouliez-vous dire « {near.name} » ?{' '}
            <button type="button" className="link-button" onClick={() => pick(near.name)}>
              Choisir « {near.name} »
            </button>
          </>
        )}
      </span>
    </>
  );
}
